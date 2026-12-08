# Skenario Uji Kualitas & Keamanan (QA Test Cases v2.1)
## Platform Lelang Write-Off Deadstock 2026, Asset Manajemen & Barang Rosok

- **Kode Dokumen:** `TC-AUC-002`
- **Versi:** `2.1`
- **Berkas Pengujian Terotomasi:** [`projects/test/auction.test.js`](../../test/auction.test.js) (`18/18 PASS`)
- **Disusun Oleh:** `@tes-i` (QA & Security Tester)

---

## Matriks Test Case Lengkap (`TC-01` s/d `TC-23`)

| ID Test | Modul | Skenario Pengujian | Ekspektasi Hasil (Pass Criteria) |
| :--- | :---: | :--- | :--- |
| **TC-01** | `MOD-01` | Registrasi Bidder baru & blokir sebelum KYC diverifikasi Admin. | Status `PENDING_KYC`; daftar deposit ditolak `403 KYC_NOT_VERIFIED`, lolos setelah diverifikasi. |
| **TC-02** | `MOD-01` | Proteksi Lot Limbah B3 (`LOT-104`) terhadap Bidder tanpa Izin B3 KLHK. | Bidder tanpa izin ditolak `403 B3_LICENSE_REQUIRED`; Vendor Corporate berizin B3 lolos. |
| **TC-03** | `MOD-01` | Blokir User Internal mencoba memasang bid. | Seluruh role internal ditolak `403 EXTERNAL_BIDDER_ONLY`. |
| **TC-04 & TC-05** | `MOD-02` | Pipeline Disposal Internal Dept + Wajib Data-Wipe IT (`AST-IT`). | Ditolak `400 IT_DATA_WIPE_REQUIRED` jika belum wiped; `book_value_secret` & `reserve_price_secret` tidak bocor. |
| **TC-07 & TC-08** | `MOD-04` | **KRITIS — Zero-Leak Blind Bid & Enkripsi `AES-256-GCM` di DB.** | Bid tertinggi tersembunyi dari peserta & internal; tidak ada angka plaintext di file DB. |
| **TC-09** | `MOD-04` | **KRITIS — Penolakan Non-Admin & PIN Salah saat Pembukaan Bid.** | Role non-Admin ditolak `403 ADMIN_ONLY_BID_OPENING` + `SECURITY_ALERT`; PIN salah `401`. |
| **TC-10 s/d TC-12** | `MOD-04..06` | Pembukaan Bid `LOT-105`, Pemenang, Timbangan Aktual, Refund, BAST & Hash-Chain. | `net_weight = Gross - Tare` (8.800 KG), invoice diperbarui, refund kalah, BAST terbit, & SHA-256 chain valid. |
| **TC-13** | `MOD-01` | **Registrasi KYC (NPWP/NIB/KTP/Rekening) & Pemisahan Buyer vs Supplier.** | Dokumen KYC tersimpan; akun `SUPPLIER_CONTRACTOR` ditolak `403 VENDOR_TYPE_NOT_BUYER` pada deposit & bid. |
| **TC-14** | `MOD-02` | **Kalkulator Berat Buku (`WDS-BOOK`, Stok Minus Dinolkan) & Blokir `CSR_ALL`.** | `stock_qty < 0` dinolkan ke `0`; item `CSR_ALL` ditolak `400 CSR_ALL_BLOCKED_FROM_AUCTION` saat dirakit ke lot. |
| **TC-15** | `MOD-02B` | **Approval Berjenjang LOA (`Manager -> GM -> Direksi/MD`) & DocApproval.** | Step tidak boleh dilompati (`403 LOA_STEP_ROLE_MISMATCH`); selesai `APPROVED` berurutan hingga MD. |
| **TC-16** | `MOD-03` | **Booking Jadwal Survei Lokasi & Konfirmasi GA (`GA_OFFICER`).** | Buyer dapat booking tanggal/slot survei (`SCHEDULED`); GA memverifikasi menjadi `ATTENDED`. |
| **TC-17** | `MOD-04` | **Kelipatan Bid, Anti-Sniping Auto-Extend & Zero-Knowledge Lock Admin.** | Bid di luar kelipatan ditolak `400 INVALID_BID_INCREMENT`; bid di detik akhir memperpanjang timer; Admin ditolak `409 LOT_STILL_OPEN` saat `BIDDING_OPEN`. |
| **TC-18** | `MOD-05` | **Pembukaan Harga Bersama Multi-Saksi & Generator SPK / BAST / Surat Jalan.** | Saksi terekam; SPK terbit otomatis; GA menerbitkan Surat Jalan (`printable_html` tersedia). |
| **TC-19** | `MOD-01,05` | **Vendor Scoring & Blacklist Wanprestasi.** | Skor tersimpan & menghitung rata-rata; akun `BLACKLISTED` ditolak `403 ACCOUNT_BLOCKED` saat login. |
| **TC-20** | `MOD-06` | **Monitoring Multi-Entity Finance & Audit Trail IP Address.** | `by_entity` memuat realisasi Kantor Pusat Solo (`ent-solo-hq`) & seluruh log memiliki `ip_address` + hash-chain valid. |
| **TC-21** | `RBAC` | **Eksposur Matriks RBAC Pusat (`GET /api/v1/rbac/matrix`).** | Mengembalikan 13 definisi role, `permission_catalog`, dan daftar `onboarding_requirements`. |
| **TC-22** | `MOD-01` | **Alur Onboarding Google OAuth -> OTP Email -> Wajib OTP WhatsApp -> KYC.** | Sebelum verifikasi Email/WA, deposit & bid ditolak (`403 EMAIL_VERIFICATION_REQUIRED` / `403 WHATSAPP_VERIFICATION_REQUIRED`); lolos setelah verifikasi lengkap & KYC. |
| **TC-23** | `RBAC` | **Normalisasi Format WhatsApp (`08...` -> `+628...`) & Penegakan Guard Permission.** | Nomor WA lokal otomatis dinormalisasi; `GA_OFFICER` ditolak menjalankan fungsi deposit Finance (`403 FORBIDDEN`). |
