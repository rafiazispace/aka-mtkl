# [Judul Studi Kasus: Contoh - Analisis Perbandingan Efisiensi Algoritma Pencarian Biner Iteratif vs Rekursif]

Proyek ini dibuat untuk memenuhi Tugas Besar mata kuliah **Analisis Kompleksitas Algoritma (AKA)** Semester Ganjil 2026/2027. Aplikasi berbasis web ini dirancang untuk membandingkan efisiensi waktu eksekusi (*running time*) secara empiris antara pendekatan **Iteratif** dan **Rekursif** dalam menyelesaikan studi kasus permasalahan tertentu.

---

## 📖 Deskripsi Studi Kasus & Algoritma

### Studi Kasus Permasalahan
Mengurutkan data jumlah penduduk berdasarkan wilayah dari jumlah terkecil hingga terbesar atau sebaliknya, menggunakan algoritma Merge Sort dengan pendekatan iteratif (Bottom-Up) dan rekursif (Top-Down).

### Ringkasan Algoritma & Kompleksitas Waktu
1. **Pendekatan Iteratif (`Bottom-Up`)**
   - **Cara Kerja:** Menggunakan perulangan `while` untuk menggabungkan sub-array yang telah diurutkan secara berpasangan, dimulai dari sub-array terkecil (ukuran 1) hingga mencakup seluruh array.
   - **Kompleksitas Waktu Asimtotik:** 
     - *Best Case:* BigOmega
     - *Average Case:* BigTheta
     - *Worst Case:* BigO

2. **Pendekatan Rekursif (`Top-Down`)**
   - **Cara Kerja:** Menggunakan rekursi untuk memecah array menjadi dua bagian, mengurutkan masing-masing bagian, kemudian menggabungkannya kembali hingga seluruh array terurut.
   - **Kompleksitas Waktu Asimtotik:** 
     - *Best Case:* BigOmega
     - *Average Case:* BigTheta
     - *Worst Case:* BigO

---

## ✨ Fitur Utama Aplikasi

Sesuai dengan spesifikasi wajib Tugas Besar, aplikasi web ini memiliki fitur-fitur berikut:
1. **Antarmuka Utama Interaktif:** Menampilkan informasi studi kasus, ringkasan kompleksitas teoretis, dan panel kendali pengujian.
2. **Pemilihan Metode Algoritma:** Pengguna dapat menjalankan algoritma **Iteratif**, **Rekursif**, atau **Keduanya Sekaligus** untuk komparasi langsung.
3. **Konfigurasi Ukuran Input ($N$) & Skenario:** Mendukung input ukuran data dinamis (mulai dari $N = 1$ hingga $N = 10.000+$) serta pilihan skenario pengujian (*Best Case*, *Average Case*, dan *Worst Case*).
4. **Tabel Perbandingan *Running Time*:** Mencatat riwayat pengujian secara *real-time* lengkap dengan validasi kesamaan hasil keluaran (*output*) dan waktu eksekusi dalam satuan milidetik (`ms`).
5. **Visualisasi Grafik *Running Time*:** Grafik garis interaktif yang memetakan pertumbuhan waktu eksekusi terhadap ukuran masukan ($N$) untuk memudahkan analisis kurva kompleksitas.

---

## ✨ Aturan Desain

Dengan aturan:
1. **Menggunakan palet warna** = #E4EEEA, #A9CDB8, #3E8E7E. #123B36


## 🛠️ Teknologi yang Digunakan

Aplikasi ini dibangun menggunakan arsitektur **Frontend-only (Static Web)** tanpa *backend* maupun *database* eksternal, sehingga pengukuran waktu komputasi dengan `performance.now()` berjalan murni di sisi klien tanpa terpengaruh latensi jaringan:
- **HTML5** — Struktur antarmuka web.
- **CSS3 / [Tailwind CSS / Bootstrap]** — Tata letak dan desain responsif.
- **JavaScript (ES6+)** — Implementasi logika algoritma iteratif, rekursif, generator dataset uji, dan *high-resolution timer* (`performance.now()`).
- **[Chart.js](https://www.chartjs.org/)** — Library visualisasi grafik perbandingan *running time*.

---

## 📊 Panduan Pengujian

1. Pilih **Skenario Kasus** (*Best Case* / *Average Case* / *Worst Case*) yang ingin diuji.
2. Masukkan nilai **Ukuran Input ($N$)** pada kolom yang tersedia (misal: `10`, `100`, `500`, `1000`, `5000`, `10000`).
3. Pilih mode eksekusi (**Iteratif**, **Rekursif**, atau **Bandingkan Keduanya**) lalu klik tombol **Jalankan Pengujian**.
4. Amati hasil *running time* pada **Tabel Perbandingan** serta perubahan kurva pada **Grafik Visualisasi**.
5. Gunakan tombol **Reset Data** apabila ingin membersihkan riwayat pengujian sebelum memulai skenario baru.

---

## 📚 Referensi

- Cormen, T. H., Leiserson, C. E., Rivest, R. L., & Stein, C. (2022). *Introduction to Algorithms* (4th ed.). MIT Press.
- [Tambahkan referensi jurnal atau buku lain yang digunakan dalam laporan].