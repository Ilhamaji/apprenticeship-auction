# Standar Arsitektur RBAC, Google OAuth & Verifikasi WhatsApp (v2.2)
## Platform Lelang Write-Off Deadstock 2026, Asset Manajemen & Barang Rosok

- **Kode Dokumen:** `STD-RBAC-AUC-001`
- **Versi:** `2.2` *(Tech-Stack Agnostic System Analyst Specification)*
- **Referensi Prototipe Implementasi:** [`projects/src/constants/rbac.js`](../../src/constants/rbac.js)
- **Kontrak Endpoint Matriks:** `GET /api/v1/rbac/matrix`

---

## 1. Tujuan & Prinsip Desain RBAC
Dokumen ini menjadi panduan resmi tim *development* agar seluruh endpoint backend, komponen UI/UX, dan kebijakan keamanan (*Zero-Knowledge Blind Bid* + pemisahan *Buyer vs Supplier*) mengacu pada satu sumber definisi RBAC (`PERMISSIONS` & `ROLE_DEFINITIONS`).

Prinsip inti yang ditegakkan sistem:
1. **Least Privilege & Scope Isolation:** Role departemen (`DEPT_USER`, `DEPT_APPROVER`) diisolasi per `department_id`; rekanan eksternal (`BIDDER_*`, `SUPPLIER_CONTRACTOR`) tidak pernah menerima data internal rahasia (`book_value_secret`, `reserve_price_secret`).
2. **Zero-Knowledge Sealed Bid:** Selama lot berstatus `BIDDING_OPEN`, **tidak satu pun aktor** (termasuk `AUCTION_ADMIN`, `SCM_COORDINATOR`, `FINANCE_OFFICER`) dapat mendekripsi atau melihat nominal penawaran peserta (`409 LOT_STILL_OPEN` / `403 ADMIN_ONLY_BID_OPENING`).
3. **Strict External Separation:** Akun bertipe `SUPPLIER` (`SUPPLIER_CONTRACTOR`) otomatis ditolak (`403 VENDOR_TYPE_NOT_BUYER`) dari seluruh endpoint partisipasi lelang jual aset & afval.
4. **Sequential Onboarding Gate:** Pengguna eksternal yang masuk melalui **Google OAuth** wajib menyelesaikan verifikasi **Email OTP**, verifikasi **Nomor WhatsApp aktif**, serta **Verifikasi KYC Admin** sebelum diperbolehkan setor deposit atau mengirim bid.

---

## 2. Alur Otentikasi Google OAuth, Verifikasi Email & Wajib WhatsApp

```mermaid
flowchart LR
    A[1. Login Google OAuth] -->|GOOGLE_LINKED| B[2. Verifikasi OTP Email]
    B -->|EMAIL_VERIFIED| C[3. Input & OTP WhatsApp Wajib]
    C -->|WHATSAPP_VERIFIED| D[4. Kelengkapan KYC Admin/SCM]
    D -->|ACTIVE + KYC VERIFIED| E[Deposit & Live Sealed Bid]
```

### Kontrak Endpoint Onboarding v2.1
1. **`POST /api/v1/auth/google-oauth`** — Menerima `{ google_sub, email, full_name, vendor_type, bidder_category }`. Membuat user baru dengan `auth_provider = 'GOOGLE_OAUTH'`, `onboarding_stage = 'GOOGLE_LINKED'`, `email_verified = 0`, `whatsapp_verified = 0`, atau me-refresh token akun Google yang sudah tertaut.
2. **`POST /api/v1/auth/verify-email`** *(Bearer Token)* — Memvalidasi `{ otp_code }` untuk mengubah `email_verified = 1` dan `onboarding_stage = 'EMAIL_VERIFIED'`.
3. **`POST /api/v1/auth/whatsapp/request-otp`** *(Bearer Token)* — Menormalisasi format nomor WA Indonesia (`08...` -> `+628...`), mewajibkan email sudah terverifikasi (`403 EMAIL_VERIFICATION_REQUIRED`), dan mengirim OTP WhatsApp.
4. **`POST /api/v1/auth/whatsapp/verify-otp`** *(Bearer Token)* — Memvalidasi `{ otp_code }`, mengaktifkan `whatsapp_verified = 1`, `onboarding_stage = 'WHATSAPP_VERIFIED'`, serta menyimpan kelengkapan profil KYC opsional (`identity_no`, `npwp`, `bank_name`, `bank_account_no`).

### Guardrail Partisipasi Lelang Eksternal (`_requireExternalVerifiedBidder`)
- `email_verified !== 1` -> `403 EMAIL_VERIFICATION_REQUIRED`
- `whatsapp_verified !== 1` atau `whatsapp_number` kosong -> `403 WHATSAPP_VERIFICATION_REQUIRED`
- `bidder_profiles.vendor_type !== 'BUYER'` -> `403 VENDOR_TYPE_NOT_BUYER`
- `bidder_profiles.kyc_status !== 'VERIFIED'` -> `403 KYC_NOT_VERIFIED`
- `users.status === 'BLACKLISTED'` -> `403 ACCOUNT_BLOCKED`

---

## 3. Katalog Kunci Izin (`PERMISSIONS` di `rbac.js`)

| Domain | Permission Keys |
| :--- | :--- |
| **Auth & Onboarding** | `auth:google_oauth`, `auth:verify_email`, `auth:verify_whatsapp` |
| **Vendor & KYC** | `vendor:read_directory`, `vendor:verify_kyc`, `vendor:score`, `vendor:blacklist` |
| **Inventaris & Write-Off** | `inventory:read`, `inventory:create_disposal`, `inventory:approve_dept`, `inventory:verify_asset`, `inventory:create_lot` |
| **LOA DocApproval** | `loa:read`, `loa:create`, `loa:act_manager`, `loa:act_gm`, `loa:act_director` |
| **Survei GA** | `survey:book`, `survey:manage_ga` |
| **Deposit & Sealed Bid** | `deposit:submit`, `deposit:verify_finance`, `deposit:refund_finance`, `bid:submit_encrypted`, `bid:close_lot`, `bid:open_joint_ceremony`, `bid:decide_winner` |
| **Settlement & Dokumen** | `settlement:read`, `settlement:weighbridge`, `settlement:confirm_payment`, `settlement:complete_bast`, `settlement:issue_surat_jalan`, `settlement:mark_default`, `doc:print_official` |
| **Audit & Laporan** | `audit:read_ip_chain`, `report:read_multi_entity` |

---

## 4. Matriks 13 Role Resmi

| Role Code | Tipe & Scope | Tanggung Jawab Utama | Hard Denies (Wajib Ditolak) |
| :--- | :--- | :--- | :--- |
| `AUCTION_ADMIN` | `INTERNAL` / `GLOBAL` | Ketua Panitia / IT Security: KYC, blacklist, tutup lot, **Pembukaan Harga Bersama** (Step-Up PIN), penetapan pemenang, audit trail. | Dilarang bidding (`403`); dilarang buka bid saat `BIDDING_OPEN` (`409`). |
| `SCM_COORDINATOR` | `INTERNAL` / `GLOBAL` | Inbound Logistic JM (SCM): input real stock, kalkulator buku by Kg, flag CSR, racik lot, ajukan HPS/LOA, kelola vendor. | Dilarang bidding; tidak bisa membuka bid terenkripsi. |
| `GA_OFFICER` | `INTERNAL` / `GLOBAL` | General Affairs: konfirmasi/kehadiran survei fisik, timbangan jembatan aktual, terbitkan BAST & Surat Jalan. | Dilarang bidding & dilarang buka bid. |
| `FINANCE_OFFICER` | `INTERNAL` / `GLOBAL` | Verifikasi deposit, batch refund kalah, konfirmasi pelunasan, monitoring sales target multi-entity, tandai wanprestasi. | Hanya melihat nominal menang pasca-keputusan; dilarang bidding. |
| `ASSET_OFFICER` | `INTERNAL` / `GLOBAL` | Verifikasi fisik aset tetap & sanitasi data TI (`NIST 800-88`), kelola lot. | Dilarang bidding & dilarang buka bid. |
| `LOA_MANAGER` | `INTERNAL` / `APPROVAL_TIER_1` | Persetujuan tahap 1 pada DocApproval LOA HPS. | Tidak bisa melompati step GM/Direksi (`403 LOA_STEP_ROLE_MISMATCH`). |
| `LOA_GM` | `INTERNAL` / `APPROVAL_TIER_2` | Persetujuan tahap 2 DocApproval (nilai > Rp 50 Juta s/d Rp 250 Juta / Terpusat). | Hanya bertindak pada step GM. |
| `LOA_DIRECTOR` | `INTERNAL` / `APPROVAL_TIER_3` | Persetujuan final Direksi / MD untuk HPS & nilai > Rp 250 Juta. | Hanya bertindak pada step Direksi/MD. |
| `DEPT_USER` | `INTERNAL` / `OWN_DEPARTMENT` | Pengajuan disposal aset/rosok departemen & cek timbang/BAST terkait. | Terisolasi per `department_id`; dilarang bidding. |
| `DEPT_APPROVER` | `INTERNAL` / `OWN_DEPARTMENT` | Approval awal kepala departemen asal sebelum diteruskan ke SCM/Asset Officer. | Terisolasi per `department_id`; dilarang bidding. |
| `BIDDER_CORPORATE` | `EXTERNAL` / `OWN_ACCOUNT` | Pembeli Badan Usaha (`BUYER`) untuk deadstock, aset & afval (opsional Izin Limbah B3). | Wajib Google/Email/WA + KYC; ditolak dari panel internal/admin. |
| `BIDDER_INDIVIDUAL` | `EXTERNAL` / `OWN_ACCOUNT` | Pembeli Perorangan (`BUYER`) untuk aset non-B3 & non-komersial terbatas. | Wajib Email/WA + KYC; ditolak lot khusus izin Limbah B3 (`403`). |
| `SUPPLIER_CONTRACTOR` | `EXTERNAL` / `TENDER_ONLY` | Rekanan pengadaan / tender project perusahaan. | Diblokir penuh (`403 VENDOR_TYPE_NOT_BUYER`) dari deposit & bid lelang aset/afval. |

---

## 5. Panduan Implementasi Lintas Tech Stack (Laravel / Go / NestJS / Next.js / dll.)
1. Selalu definisikan konstanta permission dengan format `<domain>:<action>` sesuai tabel katalog di atas pada lapisan *Policy / Middleware* backend pilihan.
2. Setiap endpoint mutasi atau pembacaan sensitif wajib memanggil *authorization guard* dengan memetakan error standar `403 FORBIDDEN` (atau kode khusus seperti `EMAIL_VERIFICATION_REQUIRED`, `WHATSAPP_VERIFICATION_REQUIRED`, `VENDOR_TYPE_NOT_BUYER`).
3. Pada antarmuka UI (framework apa pun), matriks RBAC dan tombol aksi berulang wajib menggunakan pendekatan **Icon-Only Trigger** dengan **Pure-Text Hover Toast** sesuai [`STD-UIUX-RESP-001`](Design-Token-dan-Responsive-Spec.md).
