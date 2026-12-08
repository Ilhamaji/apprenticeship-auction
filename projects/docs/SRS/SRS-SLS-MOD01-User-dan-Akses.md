# SRS / SLS — MOD-01: Manajemen User, KYC, Pemisahan Buyer/Supplier, Scoring & Blacklist

- **Kode Modul:** `MOD-01`
- **Versi:** `2.1`
- **Acuan RBAC Resmi:** [`STD-RBAC-AUC-001 — Standar Arsitektur RBAC, Google OAuth & Verifikasi WhatsApp`](../Standard/RBAC-Matriks-dan-Otentikasi.md) (`GET /api/v1/rbac/matrix`)
- **Aktor Terlibat:** `SCM_COORDINATOR`, `GA_OFFICER`, `FINANCE_OFFICER`, `ASSET_OFFICER`, `DEPT_USER`, `DEPT_APPROVER`, `LOA_MANAGER`, `LOA_GM`, `LOA_DIRECTOR`, `AUCTION_ADMIN`, `BIDDER_INDIVIDUAL`, `BIDDER_CORPORATE`, `SUPPLIER_CONTRACTOR`

---

## 1. Tujuan & Ruang Lingkup Modul
Mengelola identitas pengguna internal lintas departemen (termasuk struktur tim Write-Off Deadstock 2026 dan pejabat persetujuan LOA) serta tata kelola rekanan eksternal dari registrasi KYC, pemisahan otomatis Buyer vs Supplier, penilaian performa (*vendor scoring*), hingga penegakan *blacklist*.

---

## 2. Matriks Role & Hak Akses

| Kode Role | Tipe | Wewenang Utama | Guardrail |
| :--- | :--- | :--- | :--- |
| `SCM_COORDINATOR` | Internal | Inbound Logistic JM (SCM): input *real stock*, kalkulasi berat buku, CSR flag, racik lot, ajukan HPS & LOA, verifikasi KYC/scoring vendor. | Dilarang bidding & tidak bisa membuka bid saat `Open`. |
| `GA_OFFICER` | Internal | General Affairs: konfirmasi & tandai kehadiran booking survei lokasi, input timbangan jembatan, terbitkan BAST & Surat Jalan. | Tidak memiliki akses pembukaan bid Admin. |
| `ASSET_OFFICER` | Internal | Verifikasi fisik aset tetap, status Data-Wipe IT, & perakitan Lot. | Tidak bisa membuka bid terenkripsi. |
| `FINANCE_OFFICER` | Internal | Verifikasi uang jaminan (deposit), monitoring realisasi multi-entity, konfirmasi pelunasan, refund kalah, & *mark default*. | Hanya melihat nominal menang pasca-keputusan. |
| `LOA_MANAGER` / `LOA_GM` / `LOA_DIRECTOR` | Internal | Pejabat persetujuan berjenjang (LOA) pada modul **DocApproval** sesuai nilai limit transaksi & HPS. | Validasi urutan step tidak bisa dilompati (`403 LOA_STEP_ROLE_MISMATCH`). |
| `DEPT_USER` / `DEPT_APPROVER` | Internal | Pengajuan & persetujuan pelepasan aset/rosok departemen asal. | Isolasi data per `department_id`. |
| `AUCTION_ADMIN` | Internal | Ketua Panitia / IT Security: verifikasi KYC akhir, tutup sesi lot, eksekusi **Pembukaan Harga Bersama** (Step-Up PIN) & penetapan pemenang. | Ditolak keras membuka bid selama status lot masih `BIDDING_OPEN`. |
| `BIDDER_INDIVIDUAL` / `BIDDER_CORPORATE` (`BUYER`) | Eksternal | Pembeli aset, deadstock & pengepul afval/rosok terverifikasi KYC (+ Izin Limbah B3 opsional). | Hanya melihat penawaran miliknya sendiri (`Zero-Knowledge`). |
| `SUPPLIER_CONTRACTOR` (`SUPPLIER`) | Eksternal | Peserta tender project pengadaan/jasa perusahaan. | Diblokir otomatis (`403 VENDOR_TYPE_NOT_BUYER`) dari lelang penjualan aset/afval. |

---

## 3. Spesifikasi Fungsional (Functional Requirements)

### FR-01.01 — Registrasi Rekanan & Upload Dokumen KYC
- Rekanan mengisi tipe (`BUYER` vs `SUPPLIER`), kategori (`CORPORATE` vs `INDIVIDUAL`), nama perusahaan/PIC, NIK/NIB, **NPWP**, no. HP, serta detail **rekening bank** (untuk refund deposit).
- Wajib melampirkan referensi dokumen KYC: `ktp_file`, `npwp_file`, `nib_file` (untuk badan usaha), dan `bank_book_file`.
- Status awal akun adalah `PENDING_KYC` dan otomatis terblokir dari deposit/bidding sampai disetujui oleh Admin/SCM.

### FR-01.02 — Pemisahan Hak Akses Otomatis Buyer vs Supplier/Kontraktor
- Sistem menetapkan `vendor_type = 'BUYER'` (`BIDDER_INDIVIDUAL`/`BIDDER_CORPORATE`) atau `vendor_type = 'SUPPLIER'` (`SUPPLIER_CONTRACTOR`) saat registrasi maupun verifikasi KYC.
- Endpoint partisipasi lelang (`register-deposit`, `aanwijzing`, `bids`) memeriksa `profile.vendor_type === 'BUYER'` dan menolak akun Supplier dengan `HTTP 403 VENDOR_TYPE_NOT_BUYER`.

### FR-01.03 — Vendor Scoring & Blacklist Wanprestasi
- **Vendor Scoring (`POST /api/v1/admin/bidders/:userId/score`):** Tim internal (`AUCTION_ADMIN`, `SCM_COORDINATOR`, `GA_OFFICER`, `FINANCE_OFFICER`) memberi nilai `1–100` pasca-transaksi selesai. Rata-rata skor tersimpan pada `bidder_profiles.performance_score`.
- **Blacklist (`POST /api/v1/admin/bidders/:userId/blacklist`):** Mengubah `users.status = 'BLACKLISTED'`, menyimpan alasan & tanggal blacklist. Akun berstatus `BLACKLISTED` ditolak login (`403 ACCOUNT_BLOCKED`) maupun akses API. Tersedia fitur pemulihan (`unblacklist`) untuk klarifikasi resmi.

### FR-01.04 — Otentikasi Google OAuth, Verifikasi Email & Wajib Nomor WhatsApp (v2.1)
- **Login/Daftar Google OAuth (`POST /api/v1/auth/google-oauth`):** Rekanan eksternal dapat masuk atau mendaftar dengan akun Google (`google_sub`, `email`, `full_name`) yang membuat status awal `onboarding_stage = 'GOOGLE_LINKED'`.
- **Verifikasi OTP Email (`POST /api/v1/auth/verify-email`):** Akun Google wajib memvalidasi kepemilikan email (`email_verified = 1`, `onboarding_stage = 'EMAIL_VERIFIED'`).
- **Verifikasi Nomor WhatsApp Wajib (`POST /api/v1/auth/whatsapp/request-otp` & `verify-otp`):** Setiap rekanan wajib mendaftarkan nomor WhatsApp aktif (normalisasi otomatis ke `+62...`) dan memverifikasi OTP sebelum diperbolehkan melakukan booking survei, setor jaminan, atau memasang bid (`403 WHATSAPP_VERIFICATION_REQUIRED`).

---

## 4. Kontrak Endpoint Utama
- `GET /api/v1/rbac/matrix` — Matriks lengkap 13 role, scope, `PERMISSIONS`, dan `hard_denies` sebagai acuan pengembangan & UI.
- `POST /api/v1/auth/google-oauth`, `/verify-email`, `/whatsapp/request-otp`, `/whatsapp/verify-otp` — Onboarding OAuth Google & verifikasi bertahap Email + WhatsApp.
- `POST /api/v1/auth/register-bidder` — Registrasi KYC Buyer atau Supplier (lokal).
- `POST /api/v1/auth/login` & `GET /api/v1/auth/me` — Autentikasi token HMAC-SHA256.
- `GET /api/v1/admin/bidders` — Direktori rekanan beserta dokumen KYC, skor, & status blacklist.
- `PATCH /api/v1/admin/bidders/:userId/kyc` — Verifikasi KYC, Izin B3, & penyesuaian `vendor_type`.
- `POST /api/v1/admin/bidders/:userId/score` — Input penilaian performa vendor.
- `POST /api/v1/admin/bidders/:userId/blacklist` & `.../unblacklist` — Kontrol blacklist wanprestasi.
