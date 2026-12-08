# SRS / SLS — MOD-06: Audit Trail IP Address, Anti-Kolusi & Monitoring Multi-Entity

- **Kode Modul:** `MOD-06`
- **Versi:** `2.0`
- **Aktor Terlibat:** `AUCTION_ADMIN`, `FINANCE_OFFICER`, `SCM_COORDINATOR`, `LOA_DIRECTOR`

---

## 1. Tujuan & Ruang Lingkup Modul
Menjamin transparansi dan tata kelola perusahaan yang baik (*Good Corporate Governance* / GCG) melalui pencatatan **Audit Trail + IP Address** berantai hash `SHA-256` yang tidak dapat dimodifikasi, deteksi anti-kolusi, serta dashboard pemantauan target *scrap/sales value* dan progres lelang **Multi-Entity** bagi Finance & Manajemen.

---

## 2. Spesifikasi Fungsional

### FR-06.01 — Immutable Audit Trail dengan Pelacakan IP Address
- Setiap aksi sistem mencatat: `event_category`, `event_action`, `actor_user_id`, `actor_role`, `target_entity`, `target_id`, `metadata_json`, **`ip_address`** (`X-Forwarded-For` atau `socket.remoteAddress`), `prev_log_hash`, `current_log_hash` (`SHA-256`), dan `created_at`.
- Mencakup seluruh peristiwa kritis: login, registrasi KYC, pengubahan skor/blacklist vendor, pembuatan lot & HPS, persetujuan berjenjang LOA DocApproval, booking survei GA, **pemasangan bid terenkripsi (tanpa plaintext nominal)**, pemicu **Auto-Extend**, **Pembukaan Harga Bersama**, percobaan akses ilegal (`SECURITY_ALERT`), penerbitan SPK/BAST/Surat Jalan, serta wanprestasi.
- Dapat diakses oleh `AUCTION_ADMIN`, `LOA_DIRECTOR`, `FINANCE_OFFICER`, dan `SCM_COORDINATOR` via `GET /api/v1/admin/audit-logs`, dilengkapi verifikasi integritas rantai hash otomatis.

### FR-06.02 — Deteksi Anti-Kolusi
- Saat `openHighestBidByAdmin` dijalankan, sistem membandingkan `client_ip` antar peserta berbeda pada lot yang sama dan mengeluarkan `anti_collusion_alerts` bila ditemukan IP identik.

### FR-06.03 — Dashboard Monitoring Multi-Entity Finance (`GET /api/v1/internal/reports/summary`)
- Menyediakan ringkasan `totals` (jumlah lot Write-Off Deadstock, Asset Manajemen, Rosok, realisasi bruto), rekap `by_department`, serta tabel **`by_entity`** (`SOLO-HQ`, `ENT-PTA`, `ENT-PTB`, `ENT-PTC`) yang menampilkan model lelang (`TERPUSAT`/`MANDIRI`), jumlah lot Open vs Selesai, **Target HPS Value**, **Realisasi Terjual**, dan status progres (`SELESAI` / `BERJALAN` / `BELUM_MULAI`).
