# Spesifikasi Desain UI/UX & Pemisahan Portal
## Website Lelang Asset Manajemen & Barang Rosok

- **Kode Dokumen:** `UIUX-AUC-001`
- **Disusun Oleh:** `@sa-i` & `@dev-i`

---

## 1. Struktur Tiga Portal Antarmuka Terpadu

Antarmuka web dirancang responsif, bersih, dan otomatis menyesuaikan menu serta visibilitas informasi berdasarkan role pengguna yang sedang login:

### A. Portal Calon Pelelang (`BIDDER_INDIVIDUAL` & `BIDDER_CORPORATE`)
- **Katalog Lelang Terfilter:**
  - Filter cepat: `Semua`, `Asset Manajemen` (Kendaraan, IT, Mesin, Furnitur, Dead-Stock), dan `Barang Rosok` (Besi/Baja, Tembaga/Non-Ferrous, E-Waste, Kardus/Non-Logam, Limbah B3 Berizin, Borongan Gudang).
  - Setiap kartu Lot menampilkan badge kelas barang, satuan harga (`Per LOT/UNIT` atau `Per KG/TON`), estimasi berat/kuantitas, syarat lisensi B3 (jika ada), uang jaminan (deposit), dan hitung mundur waktu server.
- **Panel Lot & Form Pasang Harga Terkunci (*Sealed Bid Box*):**
  - Menampilkan alur bertahap: **(1) Booking Aanwijzing / Setor Deposit** -> **(2) Input Nominal Tawaran (dilengkapi kalkulator simulasi `Harga/KG x Estimasi Berat`)** -> **(3) Konfirmasi Ganda**.
  - **Tampilan Pasca-Pasang Harga (*Blind Mode Indicator*):**
    - Kotak berlatar hijau-keamanan bertuliskan: `"Penawaran Anda Terkunci (Sealed) — Nominal Bid Tertinggi Disembunyikan & Hanya Dapat Dibuka oleh Admin Lelang"` beserta nominal tawaran pribadi dan `SHA-256 Receipt Hash`.
    - Sama sekali **tidak ada** papan peringkat (*leaderboard*) atau indikator *leading/outbid*.

### B. Portal User Internal Department (`DEPT_USER`, `DEPT_APPROVER`, `ASSET_OFFICER`, `FINANCE_OFFICER`)
- **Form Pengajuan Disposal Aset / Barang Rosok (`DEPT_USER`):**
  - Pilihan dinamis `Asset Manajemen` vs `Barang Rosok` + 11 sub-kategori spesifik, input `Asset Tag`, nilai buku internal, status *Data-Wipe* khusus perangkat IT, syarat izin B3 khusus oli/aki bekas, dan estimasi berat.
- **Meja Persetujuan & Perakitan Lot (`DEPT_APPROVER` & `ASSET_OFFICER`):**
  - Approval Kepala Departemen -> Verifikasi Asset Management -> Pengemasan item ke Lot Lelang beserta penetapan `Harga Pembuka`, `Harga Limit Rahasia`, dan `Nominal Deposit`.
- **Meja Verifikasi Keuangan & Timbangan Rosok (`FINANCE_OFFICER` & `DEPT_USER`):**
  - Konfirmasi setoran deposit peserta, input tiket **Timbangan Jembatan Aktual** (`Gross Weight` - `Tare Weight` = `Net Weight KG`) untuk menghitung tagihan akhir barang rosok, konfirmasi pelunasan, refund deposit kalah, dan penerbitan **BAST**.
- **Pembatasan UI Internal:** Selama lelang aktif/belum diumumkan Admin, kolom nilai tawaran peserta berstatus `[TERSEGEL - OTORITAS ADMIN]`.

### C. Portal Admin / Panitia Lelang (`AUCTION_ADMIN`)
- **Manajemen KYC & Lisensi B3 Calon Pelelang:** Verifikasi akun bidder baru dan pengaktifan atribut `Lisensi Limbah B3`.
- **Kontrol Sesi & Status Lot:** Buka/tutup sesi lelang atau simulasi penutupan waktu lelang untuk keperluan UAT/operasional.
- **Ruang Pembukaan Bid Tertinggi (*Admin-Only Bid Opening Room*):**
  - Dilengkapi modal keamanan **Step-Up PIN Admin** + alasan/catatan Berita Acara.
  - Setelah dibuka, menampilkan kartu sorotan **PENAWAR TERTINGGI (#1)**, indikator kelulusan terhadap Harga Limit Rahasia (`LULUS LIMIT` / `DI BAWAH LIMIT`), tabel peringkat lengkap seluruh peserta, penanda *Tie-Break* (waktu presisi), serta tombol **Tetapkan Pemenang** atau **Lelang Ulang**.
- **Panel Immutable Audit Log & Laporan Realisasi:** Memantau rantai hash log pembukaan bid, percobaan akses terlarang, serta rekap nilai likuidasi per departemen.
