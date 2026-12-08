# SRS / SLS — MOD-01: Manajemen User, KYC & Hak Akses (RBAC)

- **Kode Modul:** `MOD-01`
- **Nama Modul:** User Management, Authentication, Bidder KYC & Role-Based Access Control
- **Aktor Terlibat:** User Internal Department, Petugas Aset, Finance, Admin Lelang, Calon Pelelang (Perorangan & Badan Usaha/Vendor Rosok)

---

## 1. Tujuan & Ruang Lingkup Modul
Mengelola siklus hidup identitas dan hak akses untuk dua domain pengguna yang terpisah secara tegas:
1. **User Internal Perusahaan** (terikat struktur departemen organisasi).
2. **User Calon Pelelang / Bidder Eksternal** (terikat verifikasi identitas/KYC, rekening bank pengembalian deposit, dan kualifikasi izin usaha/lingkungan untuk barang rosok tertentu).

---

## 2. Klasifikasi Role & Aturan Konflik Kepentingan

| Kode Role | Tipe User | Deskripsi & Wewenang Utama | Aturan Anti-Konflik (Guardrail) |
| :--- | :--- | :--- | :--- |
| `DEPT_USER` | Internal | Staf/PIC departemen pengaju aset/barang rosok untuk dilelang. | Akun internal **diblokir** dari fitur submit bid. |
| `DEPT_APPROVER` | Internal | Kepala Departemen yang menyetujui pelepasan aset/rosok departemennya. | Hanya dapat menyetujui pengajuan dalam `department_id` miliknya. |
| `ASSET_OFFICER` | Internal | Tim Asset Management / GA yang memvalidasi data fisik aset, status *data wipe*, dan merakit Lot. | Tidak memiliki akses ke panel pembukaan bid tertinggi. |
| `FINANCE_OFFICER` | Internal | Tim Keuangan yang memvalidasi uang jaminan, pelunasan, dan refund deposit. | Hanya melihat nominal tagihan pemenang setelah ditetapkan Admin. |
| `AUCTION_ADMIN` | Internal | Admin / Panitia Lelang. Mengelola jadwal, memverifikasi KYC bidder, & **membuka bid tertinggi**. | Wajib mengaktifkan **2FA / MFA** dan re-autentikasi saat membuka bid tertinggi. |
| `BIDDER_INDIVIDUAL` | Eksternal | Calon pelelang perorangan (umum). | Hanya boleh mengikuti lot bertanda `ELIGIBLE: INDIVIDUAL` (tidak boleh menawar limbah B3 berizin). |
| `BIDDER_CORPORATE` | Eksternal | Calon pelelang perusahaan / CV vendor pengepul barang rosok. | Dapat mengikuti lot unit, partai besar, maupun lot rosok B3 (jika dokumen izin B3 terverifikasi aktif). |

---

## 3. Spesifikasi Fungsional (Functional Requirements)

### FR-01.01 — Registrasi & Onboarding Calon Pelelang (Bidder)
- **Input Perorangan:** Nama Lengkap sesuai KTP, NIK (16 digit unik), Email, No. HP (WhatsApp OTP), Foto KTP, Foto Selfie + KTP, NPWP (opsional/wajib jika transaksi di atas ambang tertentu), Nama Bank & Nomor Rekening atas nama sendiri (untuk refund deposit).
- **Input Badan Usaha / Vendor Rosok:** Nama PT/CV, NIB / SIUP, NPWP Badan, Akta/Surat Kuasa Penanggung Jawab, KTP Penanggung Jawab, Rekening Bank Perusahaan, serta **Unggah Dokumen Izin Khusus (Opsional/Kondisional)** seperti *Izin Pengumpul/Pengolah Limbah B3* (dengan tanggal masa berlaku).
- **Proses:** Validasi keunikan email, HP, NIK/NPWP -> Verifikasi OTP -> Status akun menjadi `PENDING_KYC`.

### FR-01.02 — Verifikasi KYC & Klasifikasi Kelayakan Bidder oleh Admin
- Admin memeriksa kelengkapan dokumen calon pelelang.
- Admin dapat memberikan keputusan:
  - `VERIFIED_GENERAL`: Dapat menawar aset umum & barang rosok non-B3.
  - `VERIFIED_B3_LICENSED`: Dapat menawar seluruh lot termasuk barang rosok/limbah B3 berizin (otomatis nonaktif untuk B3 jika `b3_license_expiry_date < current_date`).
  - `REJECTED` (disertai catatan alasan perbaikan dokumen) atau `BLACKLISTED` (bagi peserta wanprestasi/pemenang kabur).

### FR-01.03 — Manajemen User Internal Department
- Pembuatan akun user internal oleh Super Admin / sinkronisasi SSO perusahaan (LDAP/OAuth2) dengan pemetaan wajib ke `department_id` (misal: `DEPT-IT`, `DEPT-PROD`, `DEPT-LOG`, `DEPT-GA`, `DEPT-FIN`).
- Isolasi data tingkat baris (*Row-Level Filtering*): `DEPT_USER` secara default hanya dapat mengelola dan memantau pengajuan disposal aset dari `department_id` tempat ia bernaung.

### FR-01.04 — Otentikasi, Keamanan Sesi & MFA Admin
- Password disimpan menggunakan hashing `Argon2id` atau `bcrypt` (cost >= 12).
- Role `AUCTION_ADMIN` wajib menggunakan **2FA (TOTP / OTP)** saat login dan wajib memasukkan ulang kredensial/OTP (*step-up authentication*) sebelum mengeksekusi aksi **Buka Bid Tertinggi**.

---

## 4. Spesifikasi Tingkat Sistem (SLS — Data, API & SLA)

### 4.1 Entitas Data Inti
- `departments` (`id`, `code`, `name`, `cost_center`, `is_active`)
- `users` (`id`, `email`, `phone`, `password_hash`, `user_type` [`INTERNAL` | `EXTERNAL`], `role`, `department_id`, `mfa_enabled`, `status`, `created_at`)
- `bidder_profiles` (`user_id`, `bidder_category` [`INDIVIDUAL` | `CORPORATE`], `nik_or_nib`, `npwp`, `company_name`, `bank_name`, `bank_account_no`, `bank_account_holder`, `kyc_status`, `has_b3_license`, `b3_license_no`, `b3_license_valid_until`, `verified_by`, `verified_at`)

### 4.2 Kontrak Endpoint Utama
- `POST /api/v1/auth/register-bidder` — Pendaftaran calon pelelang baru.
- `POST /api/v1/auth/login` & `POST /api/v1/auth/verify-mfa` — Login & penerbitan token sesi ber-klaim role.
- `GET /api/v1/admin/bidders/kyc-queue` — Daftar antrean verifikasi KYC (`AUCTION_ADMIN` only).
- `PATCH /api/v1/admin/bidders/{id}/kyc-decision` — Persetujuan/penolakan KYC & flag lisensi B3.
- `POST /api/v1/admin/internal-users` — Pembuatan/pemetaan user internal departemen.

### 4.3 Kriteria Penerimaan (Acceptance Criteria)
1. Bidder dengan status `PENDING_KYC` atau `BLACKLISTED` masih dapat melihat katalog publik umum (jika diizinkan), tetapi tombol **Daftar Lot / Pasang Harga** terkunci otomatis di UI dan ditolak `HTTP 403` di API.
2. Bidder tanpa flag `has_b3_license = true` (atau izin sudah kedaluwarsa) otomatis ditolak saat mencoba mengikuti lot barang rosok berkategori `REGULATED_B3`.
3. User dengan `user_type = INTERNAL` ditolak secara sistemik (`HTTP 403`) apabila memanggil endpoint pemasangan bid.
