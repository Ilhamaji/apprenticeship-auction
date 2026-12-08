# SRS / SLS — MOD-06: Audit Trail, Keamanan Anti-Kolusi & Pelaporan Manajemen

- **Kode Modul:** `MOD-06`
- **Nama Modul:** Immutable Audit Log, Anti-Collusion Monitoring & Executive Liquidation Reporting
- **Aktor Terlibat:** `AUCTION_ADMIN`, Manajemen / Internal Auditor, `DEPT_APPROVER` (Laporan Departemennya), `FINANCE_OFFICER`

---

## 1. Tujuan & Ruang Lingkup Modul
Menjamin transparansi dan kepatuhan tata kelola perusahaan (*Good Corporate Governance*) atas seluruh proses lelang aset dan barang rosok, dengan pengawasan khusus pada setiap akses ke data rahasia (**Harga Limit** dan **Pembukaan Bid Tertinggi oleh Admin**), serta menyediakan laporan realisasi finansial per departemen dan kategori barang.

---

## 2. Spesifikasi Fungsional (Functional Requirements)

### FR-06.01 — Immutable Audit Log Pembukaan Bid & Aksi Sensitif
Sistem wajib mencatat secara otomatis (*system-triggered, non-editable*) setiap peristiwa kritis berikut:
1. `ADMIN_BID_OPENING`: Siapa `AUCTION_ADMIN` yang membuka bid tertinggi suatu lot, kapan (timestamp milidetik), dari IP/perangkat mana, status sesi saat dibuka, dan metode verifikasi 2FA.
2. `UNAUTHORIZED_ACCESS_ATTEMPT`: Setiap upaya user (Bidder maupun User Internal) yang mencoba mengakses endpoint pembukaan bid Admin atau data bid milik orang lain.
3. `RESERVE_PRICE_CHANGE`: Riwayat penetapan atau perubahan Harga Limit internal sebelum lelang dimulai.
4. `SEALED_BID_SUBMISSION`: Bukti waktu masuk dan `bid_commitment_hash` setiap tawaran (tanpa menampilkan angka nominal dalam log umum selama sesi belum dibuka Admin).
5. `WINNER_OVERRIDE_OR_DEFAULT`: Pembatalan pemenang pertama atau penunjukan pemenang kedua beserta alasan wajib.

### FR-06.02 — Indikator Deteksi Anomali & Anti-Kolusi
- Setelah Admin membuka bid pada `MOD-04`, sistem menyajikan penanda analitik bagi Panitia/Auditor:
  - **Same IP / Device Fingerprint Alert:** Menandai apabila dua akun bidder berbeda mengirimkan penawaran dari alamat IP atau sidik jari perangkat yang identik pada lot yang sama.
  - **Exact Reserve Sniping Alert:** Menandai apabila terdapat bidder yang berulang kali menawar tepat `0% - 0.5%` di atas `reserve_price_secret` pada mode `HIDDEN_RESERVE_PRICE` (indikasi potensi kebocoran harga limit internal).

### FR-06.03 — Pelaporan & Dashboard Realisasi Lelang
1. **Laporan Realisasi Pelepasan Aset Tetap (Asset Management Report):**
   - Perbandingan Nilai Buku (`Book Value`) vs Harga Limit vs Harga Terjual Aktual (*Gain/Loss on Disposal*) per unit aset dan per departemen asal.
2. **Laporan Penjualan Barang Rosok (Scrap Realization Report):**
   - Tren harga jual per `KG` untuk setiap komoditas rosok (besi, tembaga, aluminium, kardus, aki/oli bekas), perbandingan estimasi berat awal vs berat timbangan aktual, dan total pendapatan rosok per bulan/kuartal.
3. **Laporan Departemen (`Department View`):**
   - `DEPT_APPROVER` dapat mengunduh rekap aset & barang rosok milik departemennya yang telah berhasil dilelang dan diserahterimakan (BAST).
4. **Ekspor Dokumen Resmi:**
   - Cetak PDF **Berita Acara Pembukaan Penawaran Lelang** (memuat daftar peringkat bid yang dibuka Admin, ditandatangani panitia) serta ekspor `XLSX`/`CSV` untuk rekonsiliasi akuntansi/ERP.

---

## 3. Spesifikasi Tingkat Sistem (SLS — Data, Retensi & Keamanan Log)

### 3.1 Entitas Data Inti
- `immutable_audit_logs` (`id`, `event_category`, `event_action`, `actor_user_id`, `actor_role`, `target_entity`, `target_id`, `metadata_json`, `ip_address`, `user_agent`, `prev_log_hash`, `current_log_hash`, `created_at`)
  - *Catatan Integritas:* Menggunakan konsep **Hash-Chaining** (`current_log_hash = SHA256(prev_log_hash + payload)`) sehingga manipulasi atau penghapusan baris langsung di database oleh DBA nakal pun dapat terdeteksi saat verifikasi audit!

### 3.2 Aturan Retensi & Kinerja
- Retensi log audit dan berita acara lelang minimal **5 tahun** sesuai standar audit keuangan dan perpajakan aset perusahaan.
- Pembuatan laporan ekspor besar dijalankan secara asinkron atau menggunakan *read-replica / materialized summary view* agar tidak membebani transaksi bidding aktif.
