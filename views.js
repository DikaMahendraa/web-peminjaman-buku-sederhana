const esc = (v) => String(v ?? '').replace(/[&<>"']/g, (c) =>
  ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);

const rupiah = (n) => 'Rp ' + Number(n).toLocaleString('id-ID');
const tanggal = (d) => d ? new Date(d).toLocaleDateString('id-ID', { day: '2-digit', month: 'short', year: 'numeric' }) : '-';

const csrf = (s) => `<input type="hidden" name="_csrf" value="${s.csrf}">`;

function layout(session, title, body) {
  const user = session.user;
  const flash = session.flash;
  session.flash = null;
  const menu = !user ? '' : `
    <a href="/books">Data Buku</a>
    ${user.role === 'CUSTOMER' ? '<a href="/recommendations">Rekomendasi</a><a href="/borrowings">Pinjaman Saya</a>' : '<a href="/borrowings">Data Peminjaman</a>'}
    <form method="post" action="/logout">${csrf(session)}<button class="link">Keluar (${esc(user.nama)})</button></form>`;
  return `<!doctype html>
<html lang="id"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>${esc(title)} - Smart Library</title><link rel="stylesheet" href="/style.css"></head>
<body><header><strong>Smart Library</strong><nav>${menu}</nav></header>
<main>${flash ? `<p class="flash ${flash.type}">${esc(flash.text)}</p>` : ''}${body}</main></body></html>`;
}

const loginPage = (s) => layout(s, 'Login', `
<section class="card narrow"><h1>Login</h1>
<form method="post" action="/login">${csrf(s)}
<label>Username<input name="username" required maxlength="50"></label>
<label>Password<input type="password" name="password" required></label>
<button>Masuk</button></form>
<p>Belum punya akun? <a href="/register">Daftar</a></p></section>`);

const registerPage = (s) => layout(s, 'Daftar', `
<section class="card narrow"><h1>Daftar Akun</h1>
<form method="post" action="/register">${csrf(s)}
<label>Nama<input name="nama" required maxlength="100"></label>
<label>Username<input name="username" required maxlength="50"></label>
<label>Password (minimal 6 karakter)<input type="password" name="password" required minlength="6"></label>
<button>Daftar</button></form>
<p>Sudah punya akun? <a href="/login">Login</a></p></section>`);

function booksPage(s, books, q) {
  const admin = s.user.role === 'ADMIN';
  const rows = books.map((b, i) => `<tr><td>${i + 1}</td><td>${esc(b.title)}</td><td>${esc(b.author)}</td>
<td>${esc(b.category)}</td><td>${esc(b.rating)}</td><td>${b.stock}</td><td class="actions">${admin ? `
<a class="btn edit" href="/books/${b.id}/edit">Edit</a>
<form method="post" action="/books/${b.id}/delete" onsubmit="return confirm('Hapus buku ini?')">${csrf(s)}<button class="btn danger">Hapus</button></form>` : b.stock > 0 ? `
<form method="post" action="/books/${b.id}/borrow">${csrf(s)}<button class="btn">Pinjam</button></form>` : '<span>Stok habis</span>'}</td></tr>`).join('');
  return layout(s, 'Data Buku', `
<div class="head"><h1>Data Buku</h1>${admin ? '<a class="btn add" href="/books/new">+ Tambah</a>' : ''}</div>
<form class="search" method="get" action="/books"><input name="q" value="${esc(q)}" placeholder="Cari judul atau penulis"><button>Cari</button></form>
<div class="table"><table><tr><th>No</th><th>Judul</th><th>Penulis</th><th>Kategori</th><th>Rating</th><th>Stok</th><th>Aksi</th></tr>
${rows || '<tr><td colspan="7">Belum ada buku.</td></tr>'}</table></div>`);
}

function bookForm(s, book) {
  const edit = Boolean(book.id);
  return layout(s, edit ? 'Edit Buku' : 'Tambah Buku', `
<section class="card narrow"><h1>${edit ? 'Edit' : 'Tambah'} Buku</h1>
<form method="post" action="${edit ? `/books/${book.id}` : '/books'}">${csrf(s)}
<label>Judul<input name="title" required maxlength="200" value="${esc(book.title)}"></label>
<label>Penulis<input name="author" required maxlength="100" value="${esc(book.author)}"></label>
<label>Kategori<input name="category" required maxlength="50" value="${esc(book.category)}"></label>
<label>Rating (0-5)<input type="number" name="rating" min="0" max="5" step="0.1" required value="${esc(book.rating)}"></label>
<label>Stok<input type="number" name="stock" min="0" max="100000" step="1" required value="${esc(book.stock)}"></label>
<button>Simpan</button> <a href="/books">Batal</a></form></section>`);
}

function recommendationsPage(s, top, popular) {
  return layout(s, 'Rekomendasi', `
<h1>Rekomendasi Buku</h1>
${popular ? `<p class="card">Paling banyak dipinjam: <strong>${esc(popular.title)}</strong> (${popular.total} kali)</p>` : ''}
<div class="table"><table><tr><th>Judul</th><th>Penulis</th><th>Rating</th><th>Stok</th></tr>
${top.map((b) => `<tr><td>${esc(b.title)}</td><td>${esc(b.author)}</td><td>${esc(b.rating)}</td><td>${b.stock}</td></tr>`).join('')}</table></div>`);
}

function borrowingsPage(s, rows) {
  const admin = s.user.role === 'ADMIN';
  return layout(s, 'Peminjaman', `
<h1>${admin ? 'Data Peminjaman' : 'Pinjaman Saya'}</h1>
<div class="table"><table><tr><th>ID</th>${admin ? '<th>Peminjam</th>' : ''}<th>Judul</th><th>Dipinjam</th><th>Jatuh Tempo</th><th>Dikembalikan</th><th>Status</th><th>Denda</th>${admin ? '' : '<th>Aksi</th>'}</tr>
${rows.map((r) => `<tr><td>${r.borrowing_id}</td>${admin ? `<td>${esc(r.nama)}</td>` : ''}<td>${esc(r.title)}</td>
<td>${tanggal(r.borrow_date)}</td><td>${tanggal(r.due_date)}</td><td>${tanggal(r.return_date)}</td>
<td>${r.status === 'RETURNED' ? 'Dikembalikan' : r.fine > 0 ? '<b class="late">Terlambat</b>' : 'Dipinjam'}</td><td>${rupiah(r.fine)}</td>
${admin ? '' : `<td>${r.status === 'BORROWED' ? `<form method="post" action="/borrowings/${r.borrowing_id}/return">${csrf(s)}<button class="btn">Kembalikan</button></form>` : ''}</td>`}</tr>`).join('') || `<tr><td colspan="8">Belum ada peminjaman.</td></tr>`}</table></div>`);
}

const messagePage = (s, text) => layout(s, 'Info', `<p class="card">${esc(text)}</p><p><a href="/">Kembali</a></p>`);

module.exports = { loginPage, registerPage, booksPage, bookForm, recommendationsPage, borrowingsPage, messagePage };
