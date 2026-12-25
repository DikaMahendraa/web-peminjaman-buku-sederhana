# Smart Library Information System (Web)

Versi web dari Smart Library (sebelumnya Java CLI), dibuat dengan Node.js, Express, dan MySQL.

**Alamat aplikasi:** http://IP_VPS
Mohon maaf sebelumnya karena untuk membutuhkan ip_vps itu berbayar jadi kami tidak bisa mengirimkan ip_vpsnya, terimakasih

Tugas Praktikum Cloud Computing, Tugas Kelompok Minggu 11: Deployment Aplikasi Web Sederhana di VPS.

## Pengumpulan
| Yang diminta | Letaknya |
|---|---|
| Source code | repo ini |
| File database | [database.sql](database.sql) |
| Screenshot aplikasi | [bagian Screenshot](#screenshot) |
| Dokumentasi deployment | [bagian Deployment](#deployment-di-vps-ubuntu-22042404) |
| Alamat IP VPS | di bagian atas halaman ini |

## Screenshot
### Login
<img width="1890" height="901" alt="image" src="https://github.com/user-attachments/assets/9d6c58c0-9d4c-40cf-8126-dfdc290322b1" />

### Data buku (Read)
<img width="1892" height="898" alt="image" src="https://github.com/user-attachments/assets/fd7f7d15-ef90-4a03-9a18-b5ab2a1447b2" />

### Tambah buku (Create)
<img width="1878" height="892" alt="image" src="https://github.com/user-attachments/assets/27b6ea49-8940-47bc-8e79-1b1f3dc573db" />

### Ubah buku (Update)
<img width="1877" height="883" alt="image" src="https://github.com/user-attachments/assets/c4022df4-8e51-4527-9565-a5ef57ee9872" />

### Hapus buku (Delete)
<img width="1887" height="883" alt="image" src="https://github.com/user-attachments/assets/1d73b2ce-3bf8-45ff-a84f-0b2f59e5398e" />

### Pinjam buku
<img width="1882" height="905" alt="image" src="https://github.com/user-attachments/assets/2fa5517f-ac1c-470a-8d1a-b701a378e9de" />
<img width="1892" height="893" alt="image" src="https://github.com/user-attachments/assets/28565e51-adfe-46f0-97b3-8ac6d9e41ce8" />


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

### 2. Ambil source code
Di VPS:
```bash
apt install -y git
git clone https://github.com/DikaMahendraa/web-peminjaman-buku-sederhana.git /var/www/smart-library-web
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

## Anggota
- I Gede Mahea Adinata (42530041)
- I Gede Dika Mahendra Putra (42530027)
- Abdullah Sami (42530018)
