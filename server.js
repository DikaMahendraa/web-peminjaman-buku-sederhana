const path = require('node:path');
const fs = require('node:fs');

const envFile = path.join(__dirname, '.env');
if (fs.existsSync(envFile)) process.loadEnvFile(envFile);

const express = require('express');
const db = require('./db');
const v = require('./views');
const { hashPassword, checkPassword, sessionMiddleware, startSession } = require('./auth');

const LAMA_PINJAM_HARI = 7;
const DENDA_PER_HARI = 2000;
// Denda dihitung per hari lewat jatuh tempo (berdasarkan tanggal).
const DENDA_SQL = `GREATEST(DATEDIFF(NOW(), due_date), 0) * ${DENDA_PER_HARI}`;

const app = express();
app.disable('x-powered-by');
app.use(express.static(path.join(__dirname, 'public')));
app.use(express.urlencoded({ extended: false }));
app.use(sessionMiddleware);
app.use((req, res, next) => {
  if (!req.session) startSession(req, res);
  if (req.method === 'POST' && req.body?._csrf !== req.session.csrf) {
    return res.status(403).send(v.messagePage(req.session, 'Sesi habis. Muat ulang halaman lalu coba lagi.'));
  }
  next();
});

const flash = (req, res, to, text, type = 'ok') => {
  req.session.flash = { text, type };
  res.redirect(to);
};
const requireLogin = (req, res, next) => (req.session.user ? next() : res.redirect('/login'));
const requireRole = (role) => [requireLogin, (req, res, next) =>
  (req.session.user.role === role ? next() : res.status(403).send(v.messagePage(req.session, 'Akses ditolak.')))];
const admin = requireRole('ADMIN');
const customer = requireRole('CUSTOMER');

app.get('/', (req, res) => res.redirect(req.session.user ? '/books' : '/login'));

// ---------- AUTH ----------
app.get('/login', (req, res) => res.send(v.loginPage(req.session)));
app.get('/register', (req, res) => res.send(v.registerPage(req.session)));

app.post('/register', async (req, res) => {
  const nama = String(req.body.nama || '').trim();
  const username = String(req.body.username || '').trim();
  const password = String(req.body.password || '');
  if (!nama || !username || password.length < 6 || nama.length > 100 || username.length > 50) {
    return flash(req, res, '/register', 'Data tidak valid. Password minimal 6 karakter.', 'error');
  }
  try {
    await db.execute('INSERT INTO users (nama, username, password, role) VALUES (?, ?, ?, ?)',
      [nama, username, hashPassword(password), 'CUSTOMER']);
  } catch (err) {
    if (err.code === 'ER_DUP_ENTRY') return flash(req, res, '/register', 'Username sudah dipakai.', 'error');
    throw err;
  }
  flash(req, res, '/login', 'Registrasi berhasil, silakan login.');
});

app.post('/login', async (req, res) => {
  const [rows] = await db.execute('SELECT * FROM users WHERE username = ?', [String(req.body.username || '').trim()]);
  const user = rows[0];
  if (!user || !checkPassword(String(req.body.password || ''), user.password)) {
    return flash(req, res, '/login', 'Username atau password salah.', 'error');
  }
  startSession(req, res, { id: user.id, nama: user.nama, role: user.role });
  res.redirect('/books');
});

app.post('/logout', (req, res) => {
  startSession(req, res);
  res.redirect('/login');
});

// ---------- BUKU (CRUD) ----------
function readBook(body) {
  const book = {
    title: String(body.title || '').trim(),
    author: String(body.author || '').trim(),
    category: String(body.category || '').trim(),
    rating: Number(body.rating),
    stock: Number(body.stock),
  };
  const ok = book.title && book.title.length <= 200 && book.author && book.author.length <= 100
    && book.category && book.category.length <= 50
    && body.rating !== '' && book.rating >= 0 && book.rating <= 5
    && body.stock !== '' && Number.isInteger(book.stock) && book.stock >= 0 && book.stock <= 100000;
  return ok ? [book.title, book.author, book.category, book.rating, book.stock] : null;
}

app.get('/books', requireLogin, async (req, res) => {
  const q = String(req.query.q || '').trim();
  const [books] = await db.execute(
    'SELECT * FROM books WHERE title LIKE ? OR author LIKE ? ORDER BY id', [`%${q}%`, `%${q}%`]);
  res.send(v.booksPage(req.session, books, q));
});

app.get('/books/new', admin, (req, res) => res.send(v.bookForm(req.session, {})));

app.post('/books', admin, async (req, res) => {
  const values = readBook(req.body);
  if (!values) return flash(req, res, '/books/new', 'Data buku tidak valid.', 'error');
  await db.execute('INSERT INTO books (title, author, category, rating, stock) VALUES (?, ?, ?, ?, ?)', values);
  flash(req, res, '/books', 'Buku berhasil ditambahkan.');
});

app.get('/books/:id/edit', admin, async (req, res) => {
  const [rows] = await db.execute('SELECT * FROM books WHERE id = ?', [req.params.id]);
  if (!rows[0]) return flash(req, res, '/books', 'Buku tidak ditemukan.', 'error');
  res.send(v.bookForm(req.session, rows[0]));
});

app.post('/books/:id', admin, async (req, res) => {
  const values = readBook(req.body);
  if (!values) return flash(req, res, '/books', 'Data buku tidak valid.', 'error');
  const [result] = await db.execute(
    'UPDATE books SET title = ?, author = ?, category = ?, rating = ?, stock = ? WHERE id = ?',
    [...values, req.params.id]);
  if (!result.affectedRows) return flash(req, res, '/books', 'Buku tidak ditemukan.', 'error');
  flash(req, res, '/books', 'Buku berhasil diubah.');
});

app.post('/books/:id/delete', admin, async (req, res) => {
  const [result] = await db.execute(
    `DELETE FROM books WHERE id = ? AND NOT EXISTS
     (SELECT 1 FROM borrowings WHERE book_id = ? AND status = 'BORROWED')`,
    [req.params.id, req.params.id]);
  if (!result.affectedRows) return flash(req, res, '/books', 'Gagal hapus: buku sedang dipinjam atau tidak ada.', 'error');
  flash(req, res, '/books', 'Buku berhasil dihapus.');
});

// ---------- PEMINJAMAN ----------
// Stok dan data pinjaman diubah dalam satu transaksi, jadi tidak bisa setengah jalan.
async function transaction(work) {
  const conn = await db.getConnection();
  try {
    await conn.beginTransaction();
    const result = await work(conn);
    await conn.commit();
    return result;
  } catch (err) {
    await conn.rollback();
    throw err;
  } finally {
    conn.release();
  }
}

app.post('/books/:id/borrow', customer, async (req, res) => {
  const ok = await transaction(async (conn) => {
    const [result] = await conn.execute('UPDATE books SET stock = stock - 1 WHERE id = ? AND stock > 0', [req.params.id]);
    if (!result.affectedRows) return false;
    await conn.execute(
      `INSERT INTO borrowings (user_id, book_id, borrow_date, due_date, status)
       VALUES (?, ?, NOW(), DATE_ADD(NOW(), INTERVAL ${LAMA_PINJAM_HARI} DAY), 'BORROWED')`,
      [req.session.user.id, req.params.id]);
    return true;
  });
  if (!ok) return flash(req, res, '/books', 'Buku tidak tersedia.', 'error');
  flash(req, res, '/borrowings', `Buku berhasil dipinjam. Batas pengembalian ${LAMA_PINJAM_HARI} hari.`);
});

app.post('/borrowings/:id/return', customer, async (req, res) => {
  const ok = await transaction(async (conn) => {
    // Hanya pinjaman milik sendiri yang belum dikembalikan.
    const [result] = await conn.execute(
      `UPDATE borrowings SET fine = ${DENDA_SQL}, return_date = NOW(), status = 'RETURNED'
       WHERE borrowing_id = ? AND user_id = ? AND status = 'BORROWED'`,
      [req.params.id, req.session.user.id]);
    if (!result.affectedRows) return false;
    await conn.execute(
      'UPDATE books SET stock = stock + 1 WHERE id = (SELECT book_id FROM borrowings WHERE borrowing_id = ?)',
      [req.params.id]);
    return true;
  });
  flash(req, res, '/borrowings', ok ? 'Buku berhasil dikembalikan.' : 'Pengembalian gagal.', ok ? 'ok' : 'error');
});

app.get('/borrowings', requireLogin, async (req, res) => {
  const { id, role } = req.session.user;
  const [rows] = await db.execute(
    `SELECT br.borrowing_id, br.borrow_date, br.due_date, br.return_date, br.status, u.nama, b.title,
       CASE WHEN br.status = 'BORROWED' THEN ${DENDA_SQL} ELSE br.fine END AS fine
     FROM borrowings br JOIN users u ON u.id = br.user_id JOIN books b ON b.id = br.book_id
     ${role === 'ADMIN' ? '' : 'WHERE br.user_id = ?'}
     ORDER BY br.borrowing_id DESC`,
    role === 'ADMIN' ? [] : [id]);
  res.send(v.borrowingsPage(req.session, rows));
});

app.get('/recommendations', customer, async (req, res) => {
  const [top] = await db.execute('SELECT * FROM books ORDER BY rating DESC LIMIT 5');
  const [popular] = await db.execute(
    `SELECT b.title, COUNT(*) AS total FROM borrowings br JOIN books b ON b.id = br.book_id
     GROUP BY b.id, b.title ORDER BY total DESC LIMIT 1`);
  res.send(v.recommendationsPage(req.session, top, popular[0]));
});

app.use((req, res) => res.status(404).send(v.messagePage(req.session, 'Halaman tidak ditemukan.')));
app.use((err, req, res, next) => {
  console.error(err);
  res.status(500).send('Terjadi kesalahan di server. Cek log: pm2 logs smart-library');
});

// Akun admin dibuat otomatis dari .env saat pertama kali jalan.
async function start() {
  const username = process.env.ADMIN_USERNAME || 'admin';
  const password = process.env.ADMIN_PASSWORD;
  if (!password) throw new Error('ADMIN_PASSWORD belum diisi di file .env');
  await db.execute(
    'INSERT IGNORE INTO users (nama, username, password, role) VALUES (?, ?, ?, ?)',
    ['Administrator', username, hashPassword(password), 'ADMIN']);
  const port = Number(process.env.PORT) || 3000;
  app.listen(port, '127.0.0.1', () => console.log(`Smart Library jalan di port ${port}`));
}

start().catch((err) => {
  console.error('Gagal start:', err.message);
  process.exit(1);
});
