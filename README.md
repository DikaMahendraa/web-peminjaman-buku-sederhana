# Smart Library Information System (Web)

Versi web dari Smart Library (sebelumnya Java CLI), dibuat dengan Node.js, Express, dan MySQL.

## Fitur
- Register, login, logout (password di-hash)
- Admin: tambah, lihat, ubah, hapus buku; lihat semua peminjaman
- User: katalog dan pencarian, pinjam, kembalikan, rekomendasi
- Jatuh tempo 7 hari, denda Rp 2.000 per hari terlambat

Arsitektur: Browser -> Nginx (port 80) -> Node.js (port 3000) -> MySQL, semua di 1 VPS.

## Deployment di VPS (Ubuntu 22.04/24.04)

Ganti `IP_VPS`, `ganti_password_db`, dan `ganti_password_admin` dengan punyamu.

### 1. Masuk ke VPS dan pasang paket
```bash
ssh root@IP_VPS
apt update
apt install -y nginx mysql-server unzip curl
curl -fsSL https://deb.nodesource.com/setup_22.x | bash -
apt install -y nodejs
npm install -g pm2
```

### 2. Upload source code
Jalankan dari laptop, di folder tempat file zip berada:
```bash
scp smart-library-web.zip root@IP_VPS:/root/
```
Lalu di VPS:
```bash
unzip smart-library-web.zip -d /var/www/
cd /var/www/smart-library-web
npm install --omit=dev
```

### 3. Siapkan database
```bash
mysql < database.sql
mysql -e "CREATE USER 'library'@'localhost' IDENTIFIED BY 'ganti_password_db';
GRANT SELECT, INSERT, UPDATE, DELETE ON smart_library.* TO 'library'@'localhost';"
```

### 4. Konfigurasi aplikasi
```bash
cp .env.example .env
nano .env        # isi DB_PASSWORD dan ADMIN_PASSWORD
```
Akun admin dibuat otomatis saat aplikasi pertama kali jalan. Mengubah
ADMIN_PASSWORD sesudahnya tidak mengganti password akun yang sudah ada.

### 5. Jalankan dengan PM2 (tetap hidup setelah restart)
```bash
pm2 start server.js --name smart-library
pm2 startup      # kalau muncul perintah, salin dan jalankan
pm2 save
systemctl enable nginx mysql
```

### 6. Atur Nginx
```bash
cp deploy/nginx.conf /etc/nginx/sites-available/smart-library
ln -s /etc/nginx/sites-available/smart-library /etc/nginx/sites-enabled/
rm /etc/nginx/sites-enabled/default
nginx -t && systemctl reload nginx
ufw allow OpenSSH && ufw allow 80/tcp && ufw --force enable
```
Kalau penyedia VPS punya firewall sendiri di panelnya, buka juga port 80.

Buka `http://IP_VPS` di browser.

### 7. Tes restart
```bash
reboot
```
Tunggu 1-2 menit, buka lagi `http://IP_VPS`. Data harus masih ada.

## Cek data di MySQL (untuk demo)
```bash
mysql smart_library -e "SELECT * FROM books; SELECT * FROM borrowings;"
```

## Kalau ada masalah
| Gejala | Cek |
|---|---|
| 502 Bad Gateway | `pm2 status`, `pm2 logs smart-library` |
| Gagal start / akses database ditolak | isi `.env` dan user MySQL di langkah 3 |
| Browser tidak bisa membuka IP | `ufw status` dan firewall di panel VPS |

## Checklist pengumpulan
- [ ] Source code
- [ ] `database.sql`
- [ ] Screenshot: login, data buku, tambah, edit, hapus, pinjam
- [ ] Dokumentasi deployment (README ini)
- [ ] Alamat IP VPS

## Anggota
- I Gede Mahea Adinata (42530041)
- I Gede Dika Mahendra Putra (42530027)
- Abdullah Sami (42530018)
