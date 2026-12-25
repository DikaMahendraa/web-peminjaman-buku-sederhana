CREATE DATABASE IF NOT EXISTS smart_library CHARACTER SET utf8mb4;
USE smart_library;

CREATE TABLE IF NOT EXISTS users (
  id INT AUTO_INCREMENT PRIMARY KEY,
  nama VARCHAR(100) NOT NULL,
  username VARCHAR(50) NOT NULL UNIQUE,
  password VARCHAR(200) NOT NULL,
  role ENUM('ADMIN','CUSTOMER') NOT NULL DEFAULT 'CUSTOMER'
);

CREATE TABLE IF NOT EXISTS books (
  id INT AUTO_INCREMENT PRIMARY KEY,
  title VARCHAR(200) NOT NULL,
  author VARCHAR(100) NOT NULL,
  category VARCHAR(50) NOT NULL,
  rating DECIMAL(2,1) NOT NULL DEFAULT 0,
  stock INT NOT NULL DEFAULT 0
);

CREATE TABLE IF NOT EXISTS borrowings (
  borrowing_id INT AUTO_INCREMENT PRIMARY KEY,
  user_id INT NOT NULL,
  book_id INT NOT NULL,
  borrow_date DATETIME NOT NULL,
  due_date DATETIME NOT NULL,
  return_date DATETIME NULL,
  status ENUM('BORROWED','RETURNED') NOT NULL DEFAULT 'BORROWED',
  fine INT NOT NULL DEFAULT 0,
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
  FOREIGN KEY (book_id) REFERENCES books(id) ON DELETE CASCADE
);

INSERT INTO books (title, author, category, rating, stock)
SELECT * FROM (
  SELECT 'Cloud Computing' AS title, 'Agus' AS author, 'Teknologi' AS category, 4.5 AS rating, 5 AS stock
  UNION ALL SELECT 'Jaringan Komputer', 'Budi', 'Teknologi', 4.2, 3
  UNION ALL SELECT 'Pemrograman Java', 'Sari', 'Pemrograman', 4.7, 4
) AS contoh
WHERE NOT EXISTS (SELECT 1 FROM books);
