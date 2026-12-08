# Entity Relationship Diagram (ERD) & Kamus Data
## Platform Lelang Write-Off Deadstock 2026, Asset Manajemen & Barang Rosok

- **Kode Dokumen:** `ERD-AUC-002`
- **Versi:** `2.1`
- **Disusun Oleh:** `@sa-i` (System Analyst)
- **Acuan DDL:** [`projects/src/db/schema.sql`](../../src/db/schema.sql)

---

## 1. Diagram Relasi Entitas (Mermaid ERD v2.0)

```mermaid
erDiagram
    ENTITIES ||--o{ DISPOSAL_REQUESTS : "lokasi entity"
    ENTITIES ||--o{ AUCTION_LOTS : "memiliki lot"
    DEPARTMENTS ||--o{ USERS : "unit internal"
    DEPARTMENTS ||--o{ DISPOSAL_REQUESTS : "mengajukan"
    USERS ||--o| BIDDER_PROFILES : "profil KYC, Buyer/Supplier, Skor & Blacklist"
    USERS ||--o{ VENDOR_SCORES : "dinilai performanya"
    DISPOSAL_REQUESTS ||--|{ AUCTION_ITEMS : "memuat Write-Off / Aset / Rosok"
    AUCTION_SESSIONS ||--|{ AUCTION_LOTS : "memuat lot lelang"
    DOC_APPROVALS ||--o{ AUCTION_LOTS : "persetujuan LOA HPS"
    AUCTION_LOTS ||--o{ AANWIJZING_BOOKINGS : "booking survei GA"
    AUCTION_LOTS ||--o{ LOT_REGISTRATIONS : "deposit jaminan"
    AUCTION_LOTS ||--o{ SEALED_BIDS : "tawaran terenkripsi AES-256-GCM"
    AUCTION_LOTS ||--o| BID_OPENING_CEREMONIES : "pembukaan bersama"
    AUCTION_LOTS ||--o| WINNER_AWARDS : "penetapan pemenang & SPK"
    WINNER_AWARDS ||--o{ WEIGHBRIDGE_TICKETS : "timbangan aktual GA"
    WINNER_AWARDS ||--o{ VENDOR_SCORES : "penilaian pasca-transaksi"
    USERS ||--o{ IMMUTABLE_AUDIT_LOGS : "jejak audit + IP Address"
```

---

## 2. Entitas Baru & Pembaruan Skema v2.0

| Tabel | Kolom Inti / Penambahan v2.0 | Fungsi Bisnis |
| :--- | :--- | :--- |
| **`ENTITIES`** *(Baru)* | `id`, `code` (`SOLO-HQ`, `ENT-PTA`, `ENT-PTB`, `ENT-PTC`), `name`, `city`, `default_auction_model` (`TERPUSAT` \| `MANDIRI`), `is_active` | Pemetaan seluruh gudang entity nasional dan kontrol progres lelang per cabang. |
| **`DOC_APPROVALS`** *(Baru)* | `id`, `doc_approval_ref`, `doc_type`, `target_entity`, `target_id`, `title`, `amount_idr`, `required_steps_json`, `current_step_index`, `overall_status`, `external_sync_status` | Workflow approval berjenjang LOA (`LOA_MANAGER -> LOA_GM -> LOA_DIRECTOR`) terintegrasi DocApproval. |
| **`VENDOR_SCORES`** *(Baru)* | `id`, `bidder_user_id`, `award_id`, `score_value` (`1..100`), `notes`, `rated_by`, `created_at` | Histori penilaian performa vendor pasca-transaksi. |
| **`USERS`** *(Diperluas v2.1)* | Role: 13 role (`SCM_COORDINATOR`, `GA_OFFICER`, `LOA_*`, `SUPPLIER_CONTRACTOR`, dll.); OAuth & WA: `auth_provider` (`LOCAL` \| `GOOGLE_OAUTH`), `google_sub`, `email_verified`, `email_verified_at`, `email_otp_code`, `whatsapp_number`, `whatsapp_verified`, `whatsapp_verified_at`, `whatsapp_otp_code`, `onboarding_stage` | Mendukung Google OAuth 2.0, verifikasi OTP email, wajib nomor WhatsApp aktif, pejabat LOA, & isolasi Supplier. |
| **`BIDDER_PROFILES`** *(Diperluas)* | `vendor_type` (`BUYER` \| `SUPPLIER`), `kyc_documents_json`, `performance_score`, `completed_transactions`, `default_incidents`, `blacklist_reason` | Pemisahan Buyer vs Supplier, kelengkapan upload KYC, skor & blacklist. |
| **`AUCTION_ITEMS`** *(Diperluas)* | `entity_id`, `item_class` (+`WRITE_OFF_DEADSTOCK`), `auction_model`, `csr_allocation` (`NONE`/`CSR_SEBAGIAN`/`CSR_ALL`), `book_weight_calc_json`, `media_gallery_json`, `is_real_stock` | Penyimpanan kalkulasi berat buku by Kg, status CSR, & foto/video kondisi. |
| **`AUCTION_LOTS`** *(Diperluas)* | `entity_id`, `auction_model`, `csr_allocation`, `bid_increment`, `auto_extend_enabled`, `auto_extend_window_sec`, `auto_extend_duration_sec`, `auto_extend_count`, `hps_approval_id` | Mendukung kelipatan penawaran, anti-sniping Auto-Extend, & relasi LOA HPS. |
| **`AANWIJZING_BOOKINGS`** *(Diperluas)* | `visit_slot`, `visitor_phone`, `notes`, `ga_status` (`SCHEDULED`/`CONFIRMED_GA`/`ATTENDED`/`CANCELLED`), `confirmed_by_ga` | Booking jadwal survei lokasi sebelum lelang & verifikasi kehadiran GA. |
| **`SEALED_BIDS`** | Tanpa kolom plaintext; `bid_amount_ciphertext`, `encryption_iv`, `encryption_auth_tag`, `bid_receipt_hash`, `client_ip` | Menjamin Zero-Knowledge encryption (bahkan Admin tidak tahu saat `Open`). |
| **`BID_OPENING_CEREMONIES`** *(Diperluas)* | `witnesses_json` | Mencatat daftar saksi lintas departemen pada Pembukaan Harga Bersama. |
| **`WINNER_AWARDS`** *(Diperluas)* | `spk_number`, `bast_number`, `surat_jalan_number`, `surat_jalan_vehicle_plate`, `surat_jalan_driver_name`, `default_reason` | Mendukung Generator SPK, BAST, Surat Jalan & catatan wanprestasi. |
