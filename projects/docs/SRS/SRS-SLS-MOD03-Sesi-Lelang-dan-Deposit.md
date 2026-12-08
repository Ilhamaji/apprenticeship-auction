# SRS / SLS — MOD-03: Katalog Multi-Entity, Booking Jadwal Survei GA & Uang Jaminan

- **Kode Modul:** `MOD-03`
- **Versi:** `2.0`
- **Aktor Terlibat:** `AUCTION_ADMIN`, `SCM_COORDINATOR`, `GA_OFFICER`, `FINANCE_OFFICER`, `BIDDER_INDIVIDUAL`, `BIDDER_CORPORATE`

---

## 1. Tujuan & Ruang Lingkup Modul
Mengelola katalog publik multi-entity (foto, video, spesifikasi teknis, lokasi gudang, kelayakan, harga pembuka, kelipatan bid), fitur **Booking Jadwal Survei Lokasi** bersama General Affairs (GA), dan pengelolaan uang jaminan (deposit) sebelum calon pembeli memasang penawaran terenkripsi.

---

## 2. Spesifikasi Fungsional

### FR-03.01 — Katalog Lelang Multi-Entity & Filter Lengkap
- Endpoint `GET /api/v1/catalog/lots` mendukung filter: `item_class` (`WRITE_OFF_DEADSTOCK`, `MANAGED_ASSET`, `SCRAP_ROSOK`), `sub_category_code`, `entity_id` (Kantor Pusat Solo / PT A / PT B / PT C), `auction_model` (`TERPUSAT` / `MANDIRI`), `status` (`BIDDING_OPEN` / `BIDDING_CLOSED`), dan `search`.
- Kartu katalog menampilkan detail foto/video, kelayakan aset, kalkulasi berat buku (jika `WDS-BOOK`), kelipatan bid, status CSR Sebagian, dan indikator `Auto-Extend`.

### FR-03.02 — Fitur Booking Jadwal Survei Lokasi (Koordinasi GA)
- Sebelum lelang dimulai atau selama jendela survei, calon pembeli terverifikasi (`BUYER`) dapat memesan jadwal kunjungan melihat produk contoh via `POST /api/v1/bidder/lots/:lotId/aanwijzing` dengan memilih `visit_date`, `visit_slot` (`09:00 - 11:00 WIB` / `13:00 - 15:00 WIB`), `visitor_name`, `visitor_phone`, dan `notes`.
- Sistem menerbitkan token QR Pass (`PASS-<LOT>-...`) berstatus `SCHEDULED`.
- Tim **General Affairs (`GA_OFFICER`)** memantau seluruh antrean kunjungan melalui `GET /api/v1/internal/surveys` dan memperbarui status kehadiran menjadi `CONFIRMED_GA`, `ATTENDED`, atau `CANCELLED` via `PATCH /api/v1/internal/surveys/:bookingId/status`.

### FR-03.03 — Registrasi Lot & Verifikasi Deposit (Finance)
- Buyer yang mengikuti lot menyetor jaminan (`POST /api/v1/bidder/lots/:lotId/register-deposit`) dengan validasi ketat tipe vendor (`BUYER`), status KYC (`VERIFIED`), dan lisensi Limbah B3 (khusus `SCR-B3`).
- `FINANCE_OFFICER` memvalidasi pembayaran via `PATCH /api/v1/finance/deposits/:regId/verify` menjadi `ELIGIBLE`.
- Selama lelang berlangsung, katalog tidak pernah menampilkan daftar kompetitor maupun jumlah peserta kepada bidder untuk mencegah kartel.
