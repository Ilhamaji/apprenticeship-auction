# Indeks SRS / SLS (Software Requirements & System-Level Specification)
## Arsitektur Modular Website Lelang Asset Manajemen & Barang Rosok

- **Kode Dokumen:** `SRS-SLS-00`
- **Acuan PRD:** `projects/docs/PRD/PRD-Website-Lelang-Asset-Rosok.md`
- **Penyusun:** `@sa-i` (System Analyst Agent)

---

## 1. Daftar Modul & Dokumen Spesifikasi

| Kode | Nama Modul | Berkas Spesifikasi | Cakupan Utama |
| :--- | :--- | :--- | :--- |
| **MOD-01** | **User, KYC & Role Access Management** | `SRS-SLS-MOD01-User-dan-Akses.md` | Akun Internal Department, Admin Lelang, & Calon Pelelang (Individu/Vendor Rosok), verifikasi KYC & izin limbah B3, serta RBAC. |
| **MOD-02** | **Manajemen Asset Lelang & Barang Rosok** | `SRS-SLS-MOD02-Aset-dan-Barang-Rosok.md` | Taksonomi lengkap aset manajemen & barang rosok, form atribut dinamis per kategori, pengajuan disposal departemen, approval, & perakitan Lot. |
| **MOD-03** | **Sesi Lelang, Aanwijzing & Uang Jaminan** | `SRS-SLS-MOD03-Sesi-Lelang-dan-Deposit.md` | Penjadwalan sesi lelang, pendaftaran cek fisik (*aanwijzing*), pembayaran & verifikasi deposit per lot/sesi. |
| **MOD-04** | **Blind/Sealed Bidding & Admin Bid Opening** | `SRS-SLS-MOD04-Blind-Bidding-dan-Admin-Opening.md` | Mesin pasang harga tersembunyi (*blind highest-bid*), isolasi payload API, pembukaan bid khusus Admin, tie-breaker, & penetapan pemenang. |
| **MOD-05** | **Pelunasan, Timbangan Rosok & BAST** | `SRS-SLS-MOD05-Pelunasan-Timbangan-dan-BAST.md` | Invoice pemenang, rekonsiliasi timbangan jembatan aktual (`KG`/`TON`), surat izin angkut, BAST, refund deposit kalah, & *asset write-off*. |
| **MOD-06** | **Audit Trail, Keamanan & Pelaporan** | `SRS-SLS-MOD06-Audit-dan-Pelaporan.md` | Immutable audit log pembukaan bid Admin, monitoring anti-kolusi, & laporan realisasi lelang per departemen. |

---

## 2. Matriks Visibilitas Informasi Lintas Role (Global Security Matrix)

Matriks ini adalah aturan tingkat sistem (*System-Level Invariant*) yang wajib ditegakkan di Backend API dan Frontend UI:

| Elemen Data | Calon Pelelang (`BIDDER`) | User Internal Dept (`DEPT_USER`) | Petugas Aset (`ASSET_OFFICER`) | Admin Lelang (`AUCTION_ADMIN`) |
| :--- | :---: | :---: | :---: | :---: |
| Katalog Lot Publik & Foto Kondisi | Lihat | Lihat (Milik Dept / Publik) | Lihat & Kelola | Lihat & Kelola |
| Nilai Buku Aset (*Book Value* Internal) | **TERSEMBUNYI** | Lihat (Milik Dept) | Lihat & Edit | Lihat |
| Harga Limit / Reserve Internal (*Confidential*) | **TERSEMBUNYI** *(kecuali mode Open Floor)* | Lihat (Milik Dept) | Input & Lihat | Lihat & Kelola |
| Nominal Penawaran Pribadi (*My Own Bid*) | **Lihat (Milik Sendiri)** | N/A *(Dilarang Nge-bid)* | N/A *(Dilarang Nge-bid)* | Lihat Saat Buka Bid |
| **Nominal Bid Tertinggi (*Highest Bid*)** | **DILARANG / TERSEMBUNYI** | **DILARANG / TERSEMBUNYI** | **DILARANG / TERSEMBUNYI** | **EKSKLUSIF (Via Admin Bid Opening)** |
| **Daftar & Peringkat Bid Peserta Lain** | **DILARANG / TERSEMBUNYI** | **DILARANG / TERSEMBUNYI** | **DILARANG / TERSEMBUNYI** | **EKSKLUSIF (Via Admin Bid Opening)** |
| Hasil Akhir Pemenang Pasca-Pengumuman Resmi | Status Menang/Kalah Pribadi | Lihat Nilai Akhir Lot Dept-nya | Lihat Semua | Kelola & Umumkan |

---

## 3. Standar Layanan Tingkat Sistem (System-Level SLA & Security)
1. **API Response Latency:** `< 200 ms` (p95) untuk pembacaan katalog & submit penawaran terkunci.
2. **Enkripsi Data Bid:** Kolom nilai penawaran dienkripsi *at-rest* (`AES-256-GCM`) pada aplikasi sebelum disimpan ke database; kunci dekripsi hanya diakses oleh service otorisasi pembukaan bid Admin.
3. **Time Synchronization:** Seluruh validasi buka/tutup penawaran menggunakan waktu server UTC+7 yang tersinkronisasi NTP; request bid dengan `server_received_at > lot_close_at` otomatis ditolak (`HTTP 409 / AUCTION_CLOSED`).
