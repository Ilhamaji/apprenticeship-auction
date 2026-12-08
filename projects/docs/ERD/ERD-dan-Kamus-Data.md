# Entity Relationship Diagram (ERD) & Kamus Data
## Website Lelang Asset Manajemen & Barang Rosok

- **Kode Dokumen:** `ERD-AUC-001`
- **Disusun Oleh:** `@sa-i` (System Analyst)
- **Acuan:** `SRS-SLS-MOD01` s/d `SRS-SLS-MOD06` & `database.instruction.md`

---

## 1. Diagram Relasi Entitas (Mermaid ERD)

```mermaid
erDiagram
    DEPARTMENTS ||--o{ USERS : "memiliki user internal"
    DEPARTMENTS ||--o{ DISPOSAL_REQUESTS : "mengajukan pelepasan"
    USERS ||--o| BIDDER_PROFILES : "profil KYC & izin B3"
    USERS ||--o{ DISPOSAL_REQUESTS : "requested_by"
    DISPOSAL_REQUESTS ||--|{ AUCTION_ITEMS : "memuat aset / rosok"
    AUCTION_SESSIONS ||--|{ AUCTION_LOTS : "memuat lot lelang"
    AUCTION_LOTS ||--|{ AUCTION_LOT_ITEMS : "mengemas item"
    AUCTION_ITEMS ||--o{ AUCTION_LOT_ITEMS : "masuk ke lot"
    AUCTION_LOTS ||--o{ AANWIJZING_BOOKINGS : "jadwal cek fisik"
    AUCTION_LOTS ||--o{ LOT_REGISTRATIONS : "setoran deposit peserta"
    USERS ||--o{ LOT_REGISTRATIONS : "mendaftar & deposit"
    AUCTION_LOTS ||--o{ SEALED_BIDS : "tawaran terenkripsi"
    USERS ||--o{ SEALED_BIDS : "memasang harga (blind)"
    AUCTION_LOTS ||--o| BID_OPENING_CEREMONIES : "dibuka eksklusif oleh Admin"
    USERS ||--o{ BID_OPENING_CEREMONIES : "opened_by_admin"
    AUCTION_LOTS ||--o| WINNER_AWARDS : "penetapan pemenang"
    WINNER_AWARDS ||--o{ WEIGHBRIDGE_TICKETS : "penimbangan aktual rosok"
    WINNER_AWARDS ||--o| HANDOVER_BAST : "serah terima fisik"
    USERS ||--o{ IMMUTABLE_AUDIT_LOGS : "terekam jejak audit"

    DEPARTMENTS {
        string id PK
        string code UK
        string name
        string cost_center
        int is_active
    }

    USERS {
        string id PK
        string email UK
        string phone
        string password_hash
        string full_name
        string user_type "INTERNAL | EXTERNAL"
        string role "DEPT_USER | DEPT_APPROVER | ASSET_OFFICER | FINANCE_OFFICER | AUCTION_ADMIN | BIDDER_INDIVIDUAL | BIDDER_CORPORATE"
        string department_id FK
        string mfa_pin_hash "Step-up auth pin untuk Admin"
        string status "ACTIVE | PENDING_KYC | SUSPENDED | BLACKLISTED"
        string created_at
    }

    BIDDER_PROFILES {
        string user_id PK,FK
        string bidder_category "INDIVIDUAL | CORPORATE"
        string identity_no "NIK atau NIB"
        string npwp
        string company_name
        string bank_name
        string bank_account_no
        string bank_account_holder
        string kyc_status "PENDING | VERIFIED | REJECTED"
        int has_b3_license "0 atau 1"
        string b3_license_no
        string b3_license_valid_until
        string verified_by FK
        string verified_at
    }

    DISPOSAL_REQUESTS {
        string id PK
        string request_no UK
        string department_id FK
        string requested_by FK
        string approved_by_dept FK
        string verified_by_asset FK
        string status "DRAFT | WAITING_DEPT_APPROVAL | WAITING_ASSET_VERIFICATION | APPROVED_READY | REJECTED"
        string notes
        string created_at
    }

    AUCTION_ITEMS {
        string id PK
        string disposal_request_id FK
        string item_class "MANAGED_ASSET | SCRAP_ROSOK"
        string sub_category_code "AST-VEH | AST-IT | AST-MCH | AST-FUR | AST-OBS | SCR-FER | SCR-NFR | SCR-EWASTE | SCR-NONMTL | SCR-B3 | SCR-MIX"
        string asset_tag
        string title
        string description
        real quantity
        string uom "UNIT | LOT | KG | TON | PCS"
        integer book_value_secret "Rahasia Internal (IDR)"
        string condition_grade
        string data_wipe_status "N_A | PENDING | WIPED_CERTIFIED | STORAGE_DESTROYED"
        int requires_b3_license
        string specific_attributes_json
        string storage_location
        string photo_url
        string status "DRAFT | READY_FOR_LOT | ASSIGNED_TO_LOT | DISPOSED_SOLD"
    }

    AUCTION_SESSIONS {
        string id PK
        string session_code UK
        string title
        string description
        string aanwijzing_schedule
        string bidding_open_at
        string bidding_close_at
        string bid_revision_policy "SINGLE_FINAL_BID | ALLOW_BLIND_SELF_INCREASE"
        string status "DRAFT | PUBLISHED | BIDDING_OPEN | BIDDING_CLOSED | COMPLETED"
        string created_by FK
    }

    AUCTION_LOTS {
        string id PK
        string session_id FK
        string lot_number
        string lot_title
        string item_class_summary "MANAGED_ASSET | SCRAP_ROSOK | MIXED"
        string pricing_uom "LOT | UNIT | KG | TON | PCS"
        real estimated_qty
        integer floor_price "Harga Pembuka (IDR)"
        integer reserve_price_secret "Harga Limit Rahasia Internal (IDR)"
        string floor_price_visibility "SHOW_FLOOR_PRICE | HIDDEN_RESERVE_PRICE"
        integer deposit_amount "Uang Jaminan Wajib (IDR)"
        string eligible_bidder_type "ALL | CORPORATE_ONLY"
        int requires_b3_license
        string status "OPEN_FOR_DEPOSIT | BIDDING_OPEN | BIDDING_CLOSED | BIDS_OPENED | AWARDED | COMPLETED | RE_AUCTION"
    }

    LOT_REGISTRATIONS {
        string id PK
        string lot_id FK
        string bidder_user_id FK
        string va_number
        integer deposit_required
        integer deposit_paid
        string payment_ref
        string eligibility_status "WAITING_VERIFICATION | ELIGIBLE | REFUND_QUEUED | REFUNDED | APPLIED_TO_INVOICE | FORFEITED"
        string verified_by FK
        string verified_at
    }

    SEALED_BIDS {
        string id PK
        string lot_id FK
        string bidder_user_id FK
        int revision_no
        string bid_amount_ciphertext "AES-256-GCM Encrypted Nominal"
        string encryption_iv
        string encryption_auth_tag
        string bid_receipt_hash "SHA-256 Commitment Receipt"
        int is_latest_for_bidder
        string client_ip
        string server_received_at
    }

    BID_OPENING_CEREMONIES {
        string id PK
        string lot_id UK,FK
        string opened_by_admin_id FK
        string opened_at
        int total_valid_bids
        string highest_bid_id FK
        integer highest_bid_amount "Hanya terisi setelah Admin membuka bid"
        int meets_reserve_price
        string notes
    }

    WINNER_AWARDS {
        string id PK
        string lot_id UK,FK
        string winning_bid_id FK
        string winner_user_id FK
        integer unit_win_price
        real estimated_qty
        real actual_weighed_qty
        integer gross_amount
        integer deposit_applied
        integer final_payable_amount
        string settlement_status "WAITING_PAYMENT | WEIGHING_IN_PROGRESS | PAID_CLEARED | HANDED_OVER_BAST | DEFAULTED"
        string bast_number
        string completed_at
    }

    WEIGHBRIDGE_TICKETS {
        string id PK
        string award_id FK
        string vehicle_plate_no
        real tare_weight_kg
        real gross_weight_kg
        real net_weight_kg
        string recorded_by FK
        string recorded_at
    }

    IMMUTABLE_AUDIT_LOGS {
        int id PK
        string event_category
        string event_action
        string actor_user_id
        string actor_role
        string target_entity
        string target_id
        string metadata_json
        string ip_address
        string prev_log_hash
        string current_log_hash
        string created_at
    }
```

---

## 2. Aturan Integritas & Isolasi Skema Database
1. **Isolasi Kolom Nilai Penawaran (`SEALED_BIDS`):**
   - Tidak ada kolom `amount_plaintext` di tabel `SEALED_BIDS`!
   - Nilai nominal bid disimpan murni sebagai `bid_amount_ciphertext` (`AES-256-GCM` dengan `encryption_iv` dan `encryption_auth_tag`). Bahkan jika seseorang melakukan `SELECT * FROM sealed_bids`, nilai nominal tertinggi tetap tidak terbaca tanpa kunci enkripsi service pembukaan bid Admin.
2. **Presisi Mata Uang & Berat:**
   - Seluruh nilai Rupiah disimpan sebagai `INTEGER` / `BIGINT` (satuan Rupiah penuh tanpa galat *floating-point*).
   - Berat timbangan barang rosok disimpan dalam satuan `KG` presisi desimal tervalidasi (`tare_weight_kg`, `gross_weight_kg`, `net_weight_kg = gross - tare`).
3. **Hash-Chaining Audit Trail (`IMMUTABLE_AUDIT_LOGS`):**
   - Setiap baris log menyimpan `prev_log_hash` dan `current_log_hash = SHA-256(prev_log_hash + event_action + actor_user_id + target_id + metadata_json + created_at)` untuk mendeteksi manipulasi data historis.
