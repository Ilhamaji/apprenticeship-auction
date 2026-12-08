# SRS / SLS — MOD-03: Manajemen Sesi Lelang, Aanwijzing & Uang Jaminan (Deposit)

- **Kode Modul:** `MOD-03`
- **Nama Modul:** Auction Session Scheduling, Public Catalog, Physical Inspection (*Aanwijzing*) & Earnest Money Deposit
- **Aktor Terlibat:** `AUCTION_ADMIN`, `FINANCE_OFFICER`, `DEPT_USER` (PIC Lokasi), `BIDDER_INDIVIDUAL`, `BIDDER_CORPORATE`

---

## 1. Tujuan & Ruang Lingkup Modul
Mengatur siklus pra-penawaran: publikasi jadwal sesi lelang dan katalog lot, pendaftaran kunjungan cek fisik barang (*aanwijzing*) di gudang/lokasi departemen, serta penyetoran dan penguncian Uang Jaminan Lelang (*Deposit*) sebagai syarat sah sebelum calon pelelang diizinkan memasang harga di `MOD-04`.

---

## 2. Spesifikasi Fungsional (Functional Requirements)

### FR-03.01 — Pembuatan & Penjadwalan Sesi Lelang oleh Admin
- `AUCTION_ADMIN` membuat Sesi/Batch Lelang (misal: *"Lelang Kuartal IV — Kendaraan Operasional & Scrap Logam Pabrik Cikarang"*) dengan parameter waktu berbasis Server Time:
  1. `publish_at` — Waktu katalog mulai tayang ke calon pelelang.
  2. `aanwijzing_start_at` s/d `aanwijzing_end_at` — Jadwal peninjauan fisik aset/barang rosok di lokasi.
  3. `deposit_deadline_at` — Batas akhir penyetoran & verifikasi uang jaminan.
  4. `bidding_open_at` s/d `bidding_close_at` — Jendela waktu pemasukan penawaran harga (*Blind Bidding Window*).
- Admin menetapkan konfigurasi aturan penawaran sesi:
  - **Kebijakan Revisi Bid Pribadi:** `SINGLE_FINAL_BID` (1x pasang terkunci) atau `ALLOW_BLIND_SELF_INCREASE` (boleh menaikkan bid pribadi sebelum tutup, tetap tanpa melihat bid orang lain).

### FR-03.02 — Katalog Lelang & Pendaftaran Cek Fisik (*Aanwijzing*)
- Calon pelelang dapat memfilter katalog berdasarkan:
  - Tipe Objek (`Asset Manajemen` vs `Barang Rosok`), Sub-Kategori (Kendaraan, IT, Mesin, Besi, Tembaga, Kardus, B3, dll.), Lokasi, dan Satuan (`Per Unit/Lot` vs `Per Kg/Ton`).
- Calon pelelang yang ingin melihat fisik barang di gudang dapat menekan **"Daftar Kunjungan Aanwijzing"** -> Sistem menerbitkan QR Pass Kunjungan untuk ditunjukkan ke sekuriti & PIC `DEPT_USER` di lokasi, serta mengharuskan klik persetujuan klausul *"Kondisi Barang Dijual Apa Adanya (As-Is Where-Is)"*.

### FR-03.03 — Pendaftaran Lot & Pengelolaan Uang Jaminan (Deposit)
- Untuk setiap Lot yang diminati, Bidder mendaftar partisipasi dan menyetor Uang Jaminan (`deposit_amount` sesuai ketetapan Lot):
  - Mendukung Pembayaran Virtual Account (otomatis terverifikasi via webhook gateway) atau Transfer Manual dengan unggah bukti bayar (diverifikasi `FINANCE_OFFICER`).
- Status kepesertaan Lot (`lot_registrations.status`):
  - `WAITING_DEPOSIT` -> `DEPOSIT_VERIFIED_ELIGIBLE` (baru diizinkan submit bid pada `MOD-04`).
- **Kerahasiaan Jumlah & Identitas Pesaing:** Halaman publik Lot **tidak menampilkan** daftar nama peserta yang telah menyetor deposit agar para pengepul/pelelang tidak bisa saling mengidentifikasi dan bernegosiasi di luar sistem (*anti-cartel measure*).

---

## 3. Spesifikasi Tingkat Sistem (SLS — Data, State & API)

### 3.1 State Machine Sesi Lelang
`DRAFT` -> `PUBLISHED` -> `AANWIJZING_ACTIVE` -> `BIDDING_OPEN` -> `BIDDING_CLOSED` *(Menunggu Pembukaan Bid oleh Admin)* -> `BIDS_OPENED_EVALUATION` -> `AWARDED` / `COMPLETED` (atau `CANCELLED` / `RE_AUCTION`).

### 3.2 Entitas Data Inti
- `auction_sessions` (`id`, `session_code`, `title`, `description`, `terms_and_conditions`, `publish_at`, `aanwijzing_start_at`, `aanwijzing_end_at`, `deposit_deadline_at`, `bidding_open_at`, `bidding_close_at`, `bid_revision_policy`, `status`, `created_by`)
- `aanwijzing_bookings` (`id`, `session_id`, `lot_id`, `bidder_user_id`, `visit_date`, `visitor_name`, `visitor_nik`, `qr_pass_token`, `attended_at`)
- `lot_registrations` (`id`, `lot_id`, `bidder_user_id`, `va_number`, `deposit_required`, `deposit_paid`, `payment_proof_url`, `verified_by_finance`, `verified_at`, `eligibility_status` [`PENDING` | `ELIGIBLE` | `REFUND_QUEUED` | `REFUNDED` | `FORFEITED` | `APPLIED_TO_INVOICE`])

### 3.3 Kontrak Endpoint Utama
- `GET /api/v1/catalog/sessions` & `GET /api/v1/catalog/lots/{lotId}` — Katalog publik (tanpa data harga tertinggi / daftar peserta).
- `POST /api/v1/bidder/lots/{lotId}/register` — Daftar partisipasi lot & generate tagihan uang jaminan.
- `POST /api/v1/bidder/lots/{lotId}/deposit-proof` — Unggah bukti setor deposit (jika transfer manual).
- `PATCH /api/v1/finance/deposits/{registrationId}/verify` — Verifikasi uang jaminan oleh Finance.
- `POST /api/v1/bidder/lots/{lotId}/aanwijzing` — Booking jadwal tinjau fisik barang.

### 3.4 Kriteria Penerimaan (Acceptance Criteria)
1. Transisi status sesi ke `BIDDING_OPEN` dan `BIDDING_CLOSED` dieksekusi tepat waktu berdasarkan jam server tanpa ketergantungan klik manual.
2. Endpoint katalog publik tidak mengekspos `participant_count` maupun daftar peserta lot kepada role `BIDDER`.
