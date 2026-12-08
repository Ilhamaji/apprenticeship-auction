# Standar Instruksi Frontend (`frontend.instruction.md`)

## 1. Prinsip Utama UI/UX Website Lelang
- **Pemisahan Portal/View Berdasarkan Role:**
  - **Portal Bidder (Calon Pelelang):** Katalog lelang aset & barang rosok, detail kondisi/grade/berat estimasi, form input penawaran (*sealed/blind bid*), status penawaran pribadi, serta pengelolaan uang jaminan (deposit).
  - **Portal Internal Department:** Pengajuan disposal aset/barang rosok, unggah foto & berita acara kondisi, pelacakan status persetujuan dan status lelang aset departemennya.
  - **Portal Admin / Panitia Lelang:** Manajemen sesi lelang, verifikasi KYC bidder, **Panel Pembukaan Bid Tertinggi (Admin Bid Opening Room)**, penetapan pemenang, dan laporan berita acara.
- **Keamanan Informasi Blind-Bid di Frontend (Mutlak):**
  - Komponen UI untuk Bidder maupun User Internal Departemen biasa **DILARANG** menampilkan nominal bid tertinggi saat ini, peringkat/ranking harga bidder, ataupun daftar nominal penawaran peserta lain.
  - Bidder hanya boleh melihat: Harga Pembuka/Limit (*Floor Price* jika kebijakan sesi mengizinkan), riwayat nominal bid milik dirinya sendiri, waktu hitung mundur (*countdown* berbasis waktu server), dan indikator status `"Penawaran Anda Tercatat"`.

## 2. Standar Teknis
- Desain responsif (Mobile-first untuk Bidder lapangan/vendor rosok, Data-dense Table untuk Internal & Admin).
- Validasi input nominal mata uang (IDR) dengan pemisah ribuan jelas dan konfirmasi ganda (*double-confirmation modal*) sebelum submit bid.
- Seluruh state waktu penutupan lelang wajib disinkronisasi dengan timestamp server (bukan jam perangkat lokal klien).
