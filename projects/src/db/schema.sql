-- Skema DDL Relasional v2.0 (PostgreSQL / SQLite Compatible)
-- Platform Website Lelang Write-Off Deadstock 2026, Asset Manajemen & Barang Rosok
-- Arsitektur Zero-Knowledge Sealed/Blind Highest-Bid + Multi-Entity + LOA DocApproval

CREATE TABLE IF NOT EXISTS entities (
    id TEXT PRIMARY KEY,
    code TEXT NOT NULL UNIQUE,
    name TEXT NOT NULL,
    city TEXT NOT NULL,
    default_auction_model TEXT NOT NULL CHECK (default_auction_model IN ('TERPUSAT', 'MANDIRI')),
    is_active INTEGER NOT NULL DEFAULT 1
);

CREATE TABLE IF NOT EXISTS departments (
    id TEXT PRIMARY KEY,
    code TEXT NOT NULL UNIQUE,
    name TEXT NOT NULL,
    cost_center TEXT NOT NULL,
    is_active INTEGER NOT NULL DEFAULT 1
);

CREATE TABLE IF NOT EXISTS users (
    id TEXT PRIMARY KEY,
    email TEXT NOT NULL UNIQUE,
    phone TEXT NOT NULL,
    password_hash TEXT NOT NULL,
    full_name TEXT NOT NULL,
    user_type TEXT NOT NULL CHECK (user_type IN ('INTERNAL', 'EXTERNAL')),
    role TEXT NOT NULL CHECK (role IN (
        'DEPT_USER', 'DEPT_APPROVER', 'ASSET_OFFICER',
        'FINANCE_OFFICER', 'AUCTION_ADMIN',
        'SCM_COORDINATOR', 'GA_OFFICER',
        'LOA_MANAGER', 'LOA_GM', 'LOA_DIRECTOR',
        'BIDDER_INDIVIDUAL', 'BIDDER_CORPORATE', 'SUPPLIER_CONTRACTOR'
    )),
    department_id TEXT REFERENCES departments(id),
    mfa_pin_hash TEXT,
    auth_provider TEXT NOT NULL DEFAULT 'LOCAL' CHECK (auth_provider IN ('LOCAL', 'GOOGLE_OAUTH')),
    google_sub TEXT UNIQUE,
    email_verified INTEGER NOT NULL DEFAULT 0,
    email_verified_at TEXT,
    email_otp_code TEXT,
    whatsapp_number TEXT,
    whatsapp_verified INTEGER NOT NULL DEFAULT 0,
    whatsapp_verified_at TEXT,
    whatsapp_otp_code TEXT,
    onboarding_stage TEXT NOT NULL DEFAULT 'ACTIVE' CHECK (onboarding_stage IN (
        'GOOGLE_LINKED', 'EMAIL_VERIFIED', 'WHATSAPP_VERIFIED', 'ACTIVE'
    )),
    status TEXT NOT NULL DEFAULT 'ACTIVE' CHECK (status IN ('ACTIVE', 'PENDING_KYC', 'SUSPENDED', 'BLACKLISTED')),
    created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS bidder_profiles (
    user_id TEXT PRIMARY KEY REFERENCES users(id),
    bidder_category TEXT NOT NULL CHECK (bidder_category IN ('INDIVIDUAL', 'CORPORATE')),
    vendor_type TEXT NOT NULL DEFAULT 'BUYER' CHECK (vendor_type IN ('BUYER', 'SUPPLIER')),
    identity_no TEXT NOT NULL,
    npwp TEXT,
    company_name TEXT,
    bank_name TEXT NOT NULL,
    bank_account_no TEXT NOT NULL,
    bank_account_holder TEXT NOT NULL,
    kyc_documents_json TEXT NOT NULL DEFAULT '{}',
    kyc_status TEXT NOT NULL DEFAULT 'PENDING' CHECK (kyc_status IN ('PENDING', 'VERIFIED', 'REJECTED')),
    has_b3_license INTEGER NOT NULL DEFAULT 0,
    b3_license_no TEXT,
    b3_license_valid_until TEXT,
    performance_score REAL NOT NULL DEFAULT 100,
    completed_transactions INTEGER NOT NULL DEFAULT 0,
    default_incidents INTEGER NOT NULL DEFAULT 0,
    blacklist_reason TEXT,
    blacklisted_at TEXT,
    blacklisted_by TEXT REFERENCES users(id),
    verified_by TEXT REFERENCES users(id),
    verified_at TEXT
);

CREATE TABLE IF NOT EXISTS disposal_requests (
    id TEXT PRIMARY KEY,
    request_no TEXT NOT NULL UNIQUE,
    entity_id TEXT REFERENCES entities(id),
    department_id TEXT NOT NULL REFERENCES departments(id),
    requested_by TEXT NOT NULL REFERENCES users(id),
    approved_by_dept TEXT REFERENCES users(id),
    verified_by_asset TEXT REFERENCES users(id),
    status TEXT NOT NULL CHECK (status IN (
        'WAITING_DEPT_APPROVAL', 'WAITING_ASSET_VERIFICATION', 'APPROVED_READY', 'REJECTED'
    )),
    notes TEXT,
    created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS auction_items (
    id TEXT PRIMARY KEY,
    disposal_request_id TEXT NOT NULL REFERENCES disposal_requests(id),
    entity_id TEXT REFERENCES entities(id),
    item_class TEXT NOT NULL CHECK (item_class IN ('WRITE_OFF_DEADSTOCK', 'MANAGED_ASSET', 'SCRAP_ROSOK')),
    sub_category_code TEXT NOT NULL,
    asset_tag TEXT,
    title TEXT NOT NULL,
    description TEXT NOT NULL,
    quantity REAL NOT NULL,
    uom TEXT NOT NULL CHECK (uom IN ('UNIT', 'LOT', 'KG', 'TON', 'PCS')),
    book_value_secret BIGINT NOT NULL DEFAULT 0,
    condition_grade TEXT NOT NULL,
    data_wipe_status TEXT NOT NULL DEFAULT 'N_A',
    requires_b3_license INTEGER NOT NULL DEFAULT 0,
    auction_model TEXT NOT NULL DEFAULT 'TERPUSAT' CHECK (auction_model IN ('TERPUSAT', 'MANDIRI')),
    csr_allocation TEXT NOT NULL DEFAULT 'NONE' CHECK (csr_allocation IN ('NONE', 'CSR_SEBAGIAN', 'CSR_ALL')),
    is_real_stock INTEGER NOT NULL DEFAULT 1,
    book_weight_calc_json TEXT,
    media_gallery_json TEXT NOT NULL DEFAULT '{}',
    specific_attributes_json TEXT NOT NULL DEFAULT '{}',
    storage_location TEXT NOT NULL,
    status TEXT NOT NULL CHECK (status IN ('PENDING_APPROVAL', 'READY_FOR_LOT', 'ASSIGNED_TO_LOT', 'DISPOSED_SOLD', 'CSR_ALLOCATED'))
);

CREATE TABLE IF NOT EXISTS auction_sessions (
    id TEXT PRIMARY KEY,
    session_code TEXT NOT NULL UNIQUE,
    title TEXT NOT NULL,
    description TEXT NOT NULL,
    aanwijzing_schedule TEXT NOT NULL,
    bidding_open_at TEXT NOT NULL,
    bidding_close_at TEXT NOT NULL,
    bid_revision_policy TEXT NOT NULL CHECK (bid_revision_policy IN ('SINGLE_FINAL_BID', 'ALLOW_BLIND_SELF_INCREASE')),
    status TEXT NOT NULL,
    created_by TEXT NOT NULL REFERENCES users(id)
);

CREATE TABLE IF NOT EXISTS doc_approvals (
    id TEXT PRIMARY KEY,
    doc_approval_ref TEXT NOT NULL UNIQUE,
    doc_type TEXT NOT NULL CHECK (doc_type IN ('HPS_PROPOSAL', 'AUCTION_TERMS', 'WINNER_AWARD_LOA')),
    target_entity TEXT NOT NULL,
    target_id TEXT NOT NULL,
    title TEXT NOT NULL,
    amount_idr BIGINT NOT NULL DEFAULT 0,
    required_steps_json TEXT NOT NULL,
    current_step_index INTEGER NOT NULL DEFAULT 0,
    overall_status TEXT NOT NULL CHECK (overall_status IN ('PENDING', 'APPROVED', 'REJECTED')),
    external_sync_status TEXT NOT NULL DEFAULT 'SYNCED_DOCAPPROVAL',
    created_by TEXT NOT NULL REFERENCES users(id),
    created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS auction_lots (
    id TEXT PRIMARY KEY,
    session_id TEXT NOT NULL REFERENCES auction_sessions(id),
    entity_id TEXT REFERENCES entities(id),
    lot_number TEXT NOT NULL UNIQUE,
    lot_title TEXT NOT NULL,
    description TEXT NOT NULL,
    item_class TEXT NOT NULL CHECK (item_class IN ('WRITE_OFF_DEADSTOCK', 'MANAGED_ASSET', 'SCRAP_ROSOK')),
    sub_category_code TEXT NOT NULL,
    department_id TEXT NOT NULL REFERENCES departments(id),
    pricing_uom TEXT NOT NULL CHECK (pricing_uom IN ('UNIT', 'LOT', 'KG', 'TON', 'PCS')),
    estimated_qty REAL NOT NULL,
    floor_price BIGINT NOT NULL,
    reserve_price_secret BIGINT NOT NULL,
    bid_increment BIGINT NOT NULL DEFAULT 1,
    floor_price_visibility TEXT NOT NULL CHECK (floor_price_visibility IN ('SHOW_FLOOR_PRICE', 'HIDDEN_RESERVE_PRICE')),
    deposit_amount BIGINT NOT NULL,
    eligible_bidder_type TEXT NOT NULL CHECK (eligible_bidder_type IN ('ALL', 'CORPORATE_ONLY')),
    requires_b3_license INTEGER NOT NULL DEFAULT 0,
    auction_model TEXT NOT NULL DEFAULT 'TERPUSAT' CHECK (auction_model IN ('TERPUSAT', 'MANDIRI')),
    csr_allocation TEXT NOT NULL DEFAULT 'NONE' CHECK (csr_allocation IN ('NONE', 'CSR_SEBAGIAN', 'CSR_ALL')),
    condition_status TEXT,
    book_weight_calc_json TEXT,
    media_gallery_json TEXT NOT NULL DEFAULT '{}',
    hps_approval_id TEXT REFERENCES doc_approvals(id),
    bid_revision_policy TEXT NOT NULL CHECK (bid_revision_policy IN ('SINGLE_FINAL_BID', 'ALLOW_BLIND_SELF_INCREASE')),
    auto_extend_enabled INTEGER NOT NULL DEFAULT 1,
    auto_extend_window_sec INTEGER NOT NULL DEFAULT 120,
    auto_extend_duration_sec INTEGER NOT NULL DEFAULT 180,
    auto_extend_count INTEGER NOT NULL DEFAULT 0,
    bidding_close_at TEXT NOT NULL,
    status TEXT NOT NULL CHECK (status IN ('BIDDING_OPEN', 'BIDDING_CLOSED', 'BIDS_OPENED', 'AWARDED', 'COMPLETED', 'RE_AUCTION'))
);

CREATE TABLE IF NOT EXISTS aanwijzing_bookings (
    id TEXT PRIMARY KEY,
    session_id TEXT NOT NULL REFERENCES auction_sessions(id),
    lot_id TEXT NOT NULL REFERENCES auction_lots(id),
    bidder_user_id TEXT NOT NULL REFERENCES users(id),
    visit_date TEXT NOT NULL,
    visit_slot TEXT NOT NULL DEFAULT '09:00 - 11:00 WIB',
    visitor_name TEXT NOT NULL,
    visitor_phone TEXT,
    notes TEXT,
    qr_pass_token TEXT NOT NULL UNIQUE,
    ga_status TEXT NOT NULL DEFAULT 'SCHEDULED' CHECK (ga_status IN ('SCHEDULED', 'CONFIRMED_GA', 'ATTENDED', 'CANCELLED')),
    confirmed_by_ga TEXT REFERENCES users(id),
    confirmed_at TEXT,
    created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS lot_registrations (
    id TEXT PRIMARY KEY,
    lot_id TEXT NOT NULL REFERENCES auction_lots(id),
    bidder_user_id TEXT NOT NULL REFERENCES users(id),
    va_number TEXT NOT NULL,
    deposit_required BIGINT NOT NULL,
    deposit_paid BIGINT NOT NULL,
    payment_ref TEXT,
    eligibility_status TEXT NOT NULL CHECK (eligibility_status IN (
        'WAITING_VERIFICATION', 'ELIGIBLE', 'REFUND_QUEUED', 'REFUNDED', 'APPLIED_TO_INVOICE', 'FORFEITED'
    )),
    verified_by TEXT REFERENCES users(id),
    verified_at TEXT,
    UNIQUE (lot_id, bidder_user_id)
);

-- TABEL SEALED BIDS: ZERO-KNOWLEDGE ENCRYPTED (TANPA KOLOM NOMINAL PLAINTEXT, MURNI AES-256-GCM)
CREATE TABLE IF NOT EXISTS sealed_bids (
    id TEXT PRIMARY KEY,
    lot_id TEXT NOT NULL REFERENCES auction_lots(id),
    bidder_user_id TEXT NOT NULL REFERENCES users(id),
    revision_no INTEGER NOT NULL DEFAULT 1,
    bid_amount_ciphertext TEXT NOT NULL,
    encryption_iv TEXT NOT NULL,
    encryption_auth_tag TEXT NOT NULL,
    bid_receipt_hash TEXT NOT NULL,
    is_latest_for_bidder INTEGER NOT NULL DEFAULT 1,
    client_ip TEXT NOT NULL,
    server_received_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS bid_opening_ceremonies (
    id TEXT PRIMARY KEY,
    lot_id TEXT NOT NULL UNIQUE REFERENCES auction_lots(id),
    opened_by_admin_id TEXT NOT NULL REFERENCES users(id),
    opened_at TEXT NOT NULL,
    total_valid_bids INTEGER NOT NULL,
    highest_bid_id TEXT REFERENCES sealed_bids(id),
    highest_bid_amount BIGINT,
    meets_reserve_price INTEGER NOT NULL,
    witnesses_json TEXT NOT NULL DEFAULT '[]',
    notes TEXT
);

CREATE TABLE IF NOT EXISTS winner_awards (
    id TEXT PRIMARY KEY,
    lot_id TEXT NOT NULL UNIQUE REFERENCES auction_lots(id),
    winning_bid_id TEXT NOT NULL REFERENCES sealed_bids(id),
    winner_user_id TEXT NOT NULL REFERENCES users(id),
    unit_win_price BIGINT NOT NULL,
    estimated_qty REAL NOT NULL,
    actual_weighed_qty REAL,
    gross_amount BIGINT NOT NULL,
    deposit_applied BIGINT NOT NULL,
    final_payable_amount BIGINT NOT NULL,
    settlement_status TEXT NOT NULL CHECK (settlement_status IN (
        'WAITING_PAYMENT', 'WEIGHING_RECONCILED', 'PAID_CLEARED', 'COMPLETED_BAST', 'DEFAULTED'
    )),
    spk_number TEXT,
    bast_number TEXT,
    surat_jalan_number TEXT,
    surat_jalan_issued_at TEXT,
    surat_jalan_vehicle_plate TEXT,
    surat_jalan_driver_name TEXT,
    default_reason TEXT,
    completed_at TEXT
);

CREATE TABLE IF NOT EXISTS weighbridge_tickets (
    id TEXT PRIMARY KEY,
    award_id TEXT NOT NULL REFERENCES winner_awards(id),
    vehicle_plate_no TEXT NOT NULL,
    tare_weight_kg REAL NOT NULL,
    gross_weight_kg REAL NOT NULL,
    net_weight_kg REAL NOT NULL,
    recorded_by TEXT NOT NULL REFERENCES users(id),
    recorded_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS vendor_scores (
    id TEXT PRIMARY KEY,
    bidder_user_id TEXT NOT NULL REFERENCES users(id),
    award_id TEXT REFERENCES winner_awards(id),
    score_value INTEGER NOT NULL CHECK (score_value BETWEEN 1 AND 100),
    notes TEXT,
    rated_by TEXT NOT NULL REFERENCES users(id),
    created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS immutable_audit_logs (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    event_category TEXT NOT NULL,
    event_action TEXT NOT NULL,
    actor_user_id TEXT,
    actor_role TEXT,
    target_entity TEXT NOT NULL,
    target_id TEXT NOT NULL,
    metadata_json TEXT NOT NULL,
    ip_address TEXT NOT NULL,
    prev_log_hash TEXT NOT NULL,
    current_log_hash TEXT NOT NULL,
    created_at TEXT NOT NULL
);
