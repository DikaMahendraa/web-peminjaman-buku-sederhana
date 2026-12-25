const esc = (v) => String(v ?? '').replace(/[&<>"']/g, (c) =>
  ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);

const rupiah = (n) => 'Rp ' + Number(n).toLocaleString('id-ID');
const tanggal = (d) => d ? new Date(d).toLocaleDateString('id-ID', { day: '2-digit', month: 'short', year: 'numeric' }) : '-';

const csrf = (s) => `<input type="hidden" name="_csrf" value="${s.csrf}">`;

// Warna sampul tetap sama untuk kategori yang sama.
const warna = (kategori) =>
  [...String(kategori).toLowerCase()].reduce((n, c) => n + c.charCodeAt(0), 0) % 6;

const judul = (b) => `<div class="book"><span class="cover c${warna(b.category)}" aria-hidden="true"></span><span><strong>${esc(b.title)}</strong><small>${esc(b.author)}</small></span></div>`;

const rating = (n) => `<span class="stars" style="--r:${Number(n) || 0}" aria-hidden="true"></span> ${esc(n)}`;

// Rak buku hiasan di halaman login dan daftar.
const rak = `<div class="shelf" aria-hidden="true">${[1, 4, 0, 2, 5, 3, 1, 0, 4, 2].map((c, i) => `<i class="c${c} h${i % 4}"></i>`).join('')}</div>`;

const authPage = (s, title, form) => layout(s, title, `
<div class="auth"><section class="welcome"><h2>Temukan buku, pinjam, lalu baca.</h2>
<p>Lama pinjam 7 hari. Terlambat dikenai denda Rp 2.000 per hari.</p>${rak}</section>
<section class="card">${form}</section></div>`);

function layout(session, title, body) {
  const user = session.user;
  const flash = session.flash;
  session.flash = null;
  const link = (href, text, titles) =>
    `<a href="${href}"${titles.includes(title) ? ' aria-current="page"' : ''}>${text}</a>`;
  const menu = !user ? '' : `<nav>
    ${link('/books', 'Data Buku', ['Data Buku', 'Tambah Buku', 'Edit Buku'])}
    ${user.role === 'CUSTOMER'
    ? link('/recommendations', 'Rekomendasi', ['Rekomendasi']) + link('/borrowings', 'Pinjaman Saya', ['Peminjaman'])
    : link('/borrowings', 'Data Peminjaman', ['Peminjaman'])}
    </nav>
    <form class="user" method="post" action="/logout">${csrf(session)}<span>${esc(user.nama)}</span><button class="ghost">Keluar</button></form>`;
  return `<!doctype html>
<html lang="id"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>${esc(title)} - Smart Library</title><link rel="preconnect" href="https://fonts.googleapis.com"><link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Figtree:wght@400;500;600;700&family=Literata:opsz,wght@7..72,600;7..72,700&display=swap">
<link rel="stylesheet" href="/style.css"></head>
<body><header><a class="brand" href="/"><span class="logo" aria-hidden="true"><i></i><i></i><i></i></span>Smart Library</a>${menu}</header>
<main>${flash ? `<p class="flash ${flash.type}">${esc(flash.text)}</p>` : ''}${body}</main></body></html>`;
}

const loginPage = (s) => authPage(s, 'Login', `
<h1>Login</h1>
<form method="post" action="/login">${csrf(s)}
<label>Username<input name="username" required maxlength="50"></label>
<label>Password<input type="password" name="password" required></label>
<button>Masuk</button></form>
<p>Belum punya akun? <a href="/register">Daftar</a></p>`);

const registerPage = (s) => authPage(s, 'Daftar', `
<h1>Daftar Akun</h1>
<form method="post" action="/register">${csrf(s)}
<label>Nama<input name="nama" required maxlength="100"></label>
<label>Username<input name="username" required maxlength="50"></label>
<label>Password (minimal 6 karakter)<input type="password" name="password" required minlength="6"></label>
<button>Daftar</button></form>
<p>Sudah punya akun? <a href="/login">Login</a></p>`);

function booksPage(s, books, q) {
  const admin = s.user.role === 'ADMIN';
  const rows = books.map((b, i) => `<tr><td class="num">${i + 1}</td><td class="main">${judul(b)}</td>
<td data-label="Kategori"><span class="tag c${warna(b.category)}">${esc(b.category)}</span></td>
<td data-label="Rating"><span>${rating(b.rating)}</span></td><td data-label="Stok"><span class="${b.stock > 0 ? '' : 'late'}">${b.stock}</span></td><td class="aksi"><div class="actions">${admin ? `
<a class="btn edit" href="/books/${b.id}/edit">Edit</a>
<form method="post" action="/books/${b.id}/delete" onsubmit="return confirm('Hapus buku ini?')">${csrf(s)}<button class="danger">Hapus</button></form>` : b.stock > 0 ? `
<form method="post" action="/books/${b.id}/borrow">${csrf(s)}<button>Pinjam</button></form>` : '<span class="badge late-bg">Stok habis</span>'}</div></td></tr>`).join('');
  return layout(s, 'Data Buku', `
<div class="head"><div><h1>Data Buku</h1><p>${q ? `${books.length} hasil untuk “${esc(q)}”` : `${books.length} judul di katalog`}</p></div>${admin ? '<a class="btn" href="/books/new">+ Tambah Buku</a>' : ''}</div>
<form class="search" method="get" action="/books" role="search"><input type="search" name="q" value="${esc(q)}" placeholder="Cari judul atau penulis" aria-label="Cari judul atau penulis"><button>Cari</button></form>
<div class="table"><table><thead><tr><th>No</th><th>Buku</th><th>Kategori</th><th>Rating</th><th>Stok</th><th>Aksi</th></tr></thead>
<tbody>${rows || `<tr><td class="empty" colspan="6">${q ? 'Buku tidak ditemukan. Coba kata kunci lain. <a href="/books">Lihat semua buku</a>' : 'Belum ada buku.'}</td></tr>`}</tbody></table></div>`);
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
<div class="actions"><button>Simpan</button><a class="btn edit" href="/books">Batal</a></div></form></section>`);
}

function recommendationsPage(s, top, popular) {
  return layout(s, 'Rekomendasi', `
<div class="head"><div><h1>Rekomendasi Buku</h1><p>Buku dengan rating tertinggi.</p></div></div>
${popular ? `<p class="popular">Paling banyak dipinjam: <strong>${esc(popular.title)}</strong> (${popular.total} kali)</p>` : ''}
<div class="table"><table><thead><tr><th>Buku</th><th>Rating</th><th>Stok</th></tr></thead>
<tbody>${top.map((b) => `<tr><td class="main">${judul(b)}</td><td data-label="Rating"><span>${rating(b.rating)}</span></td><td data-label="Stok">${b.stock}</td></tr>`).join('')}</tbody></table></div>`);
}

function borrowingsPage(s, rows) {
  const admin = s.user.role === 'ADMIN';
  const status = (r) => r.status === 'RETURNED' ? '<span class="badge done">Dikembalikan</span>'
    : r.fine > 0 ? '<span class="badge late-bg">Terlambat</span>' : '<span class="badge out">Dipinjam</span>';
  return layout(s, 'Peminjaman', `
<div class="head"><div><h1>${admin ? 'Data Peminjaman' : 'Pinjaman Saya'}</h1><p>Lama pinjam 7 hari, denda Rp 2.000 per hari terlambat.</p></div></div>
<div class="table"><table><thead><tr><th>ID</th><th>Judul</th>${admin ? '<th>Peminjam</th>' : ''}<th>Dipinjam</th><th>Jatuh Tempo</th><th>Dikembalikan</th><th>Status</th><th>Denda</th>${admin ? '' : '<th>Aksi</th>'}</tr></thead>
<tbody>${rows.map((r) => `<tr><td class="num">${r.borrowing_id}</td><td class="main"><strong>${esc(r.title)}</strong></td>${admin ? `<td data-label="Peminjam">${esc(r.nama)}</td>` : ''}
<td data-label="Dipinjam">${tanggal(r.borrow_date)}</td><td data-label="Jatuh Tempo">${tanggal(r.due_date)}</td><td data-label="Dikembalikan">${tanggal(r.return_date)}</td>
<td data-label="Status">${status(r)}</td><td data-label="Denda"><span class="${r.fine > 0 ? 'late' : ''}">${rupiah(r.fine)}</span></td>
${admin ? '' : `<td class="aksi">${r.status === 'BORROWED' ? `<form method="post" action="/borrowings/${r.borrowing_id}/return">${csrf(s)}<button>Kembalikan</button></form>` : ''}</td>`}</tr>`).join('') || `<tr><td class="empty" colspan="8">Belum ada peminjaman.${admin ? '' : ' <a href="/books">Pilih buku untuk dipinjam</a>'}</td></tr>`}</tbody></table></div>`);
}

const messagePage = (s, text) => layout(s, 'Info', `<section class="card narrow"><p>${esc(text)}</p><a class="btn" href="/">Kembali</a></section>`);

module.exports = { loginPage, registerPage, booksPage, bookForm, recommendationsPage, borrowingsPage, messagePage };
