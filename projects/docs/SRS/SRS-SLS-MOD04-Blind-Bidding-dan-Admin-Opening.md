# SRS / SLS — MOD-04: Zero-Knowledge Live Bidding, Auto-Extend & Pembukaan Harga Bersama

- **Kode Modul:** `MOD-04`
- **Versi:** `2.0`
- **Prioritas Keamanan:** **KRITIS (Core Security Guarantee)**
- **Aktor Terlibat:** `BIDDER_INDIVIDUAL`, `BIDDER_CORPORATE`, `AUCTION_ADMIN`, serta Saksi Lintas Dept (`SCM`, `Finance`, `GA`)

---

## 1. Tujuan & Aturan Zero-Knowledge Mutlak
Memastikan sistem penawaran real-time berjalan adil tanpa kebocoran informasi harga:
1. **Zero-Knowledge Selama `BIDDING_OPEN` (Termasuk Admin System):** Selama lot berstatus `BIDDING_OPEN`, **tidak ada satu pihak pun — baik peserta, user internal, maupun Admin System / `AUCTION_ADMIN` — yang dapat mengetahui nominal penawaran tertinggi atau nominal peserta lain.** Endpoint `POST /api/v1/admin/lots/:id/open-bids` menolak `409 LOT_STILL_OPEN` jika lot masih aktif.
2. **Enkripsi AES-256-GCM + AAD:** Nilai bid dienkripsi sebelum menyentuh penyimpanan (`auction-store.json` / `sealed_bids`) dengan *Associated Authenticated Data* `lotId:bidderUserId`. Tidak ada kolom nominal plaintext di tabel `sealed_bids`.
3. **Audit Log Bebas Angka Nominal Saat Aktif:** Pengiriman bid hanya mencatat `bid_id`, `revision_no`, `receipt_hash`, `auto_extended`, dan `ip_address` — tidak pernah mencatat nominal angka agar pemeriksa log selama sesi berjalan tetap *blind*.

---

## 2. Alur Mekanisme Live Encrypted Bidding & Auto-Extend

### FR-04.01 — Validasi Harga Pembuka & Kelipatan Penawaran (`bid_increment`)
- Penawaran baru wajib memenuhi `amount >= floor_price` (jika `SHOW_FLOOR_PRICE`).
- Jika lot memiliki `bid_increment > 1`, sistem memeriksa `(amount - floor_price) % bid_increment === 0` dan (untuk revisi naik) `(amount - my_prev_amount) % bid_increment === 0`. Pelanggaran ditolak `HTTP 400 INVALID_BID_INCREMENT`.

### FR-04.02 — Fitur Auto-Extend Anti-Sniping
- Jika `auto_extend_enabled = true` dan penawaran sah masuk pada detik-detik terakhir (`0 < bidding_close_at - server_now <= auto_extend_window_sec`, default 120 detik):
  - Sistem otomatis memperpanjang `bidding_close_at` sebesar `auto_extend_duration_sec` (default +180 detik).
  - Menambah penghitung `auto_extend_count`, mencatat event `ANTI_SNIPING_AUTO_EXTEND` ke Immutable Audit Trail beserta `ip_address`, dan mengembalikan `auto_extended: true` + `new_bidding_close_at`.

### FR-04.03 — Protokol Pembukaan Harga Bersama
- Setelah `status === 'BIDDING_CLOSED'`, `AUCTION_ADMIN` membuka kotak penawaran via `POST /api/v1/admin/lots/:lotId/open-bids` dengan:
  1. Verifikasi **Step-Up PIN** Admin (`246810`).
  2. Pencatatan daftar **Saksi Pembukaan Bersama** (`witnesses`, misal SCM, Finance, GA).
  3. Penolakan keras (`403 ADMIN_ONLY_BID_OPENING` + `SECURITY_ALERT` ke Audit Log) jika diakses oleh role non-Admin.
- Sistem mendekripsi seluruh bid valid, mengurutkan `unit_bid_amount DESC` (tie-breaker `submitted_at ASC`), mendeteksi kesamaan IP anti-kolusi, dan menampilkan perbandingan terhadap HPS rahasia (`reserve_price_secret`).
- Keputusan pemenang (`AWARD_WINNER`) otomatis menerbitkan nomor **SPK** dan memasukkan deposit peserta kalah ke antrean `REFUND_QUEUED`.
