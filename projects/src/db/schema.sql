-- Skema DDL Relasional (PostgreSQL / SQLite Compatible)
-- Website Lelang Asset Manajemen & Barang Rosok (Blind Highest-Bid Architecture)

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
        'BIDDER_INDIVIDUAL', 'BIDDER_CORPORATE'
    )),
    department_id TEXT REFERENCES departments(id),
    mfa_pin_hash TEXT,
    status TEXT NOT NULL DEFAULT 'ACTIVE' CHECK (status IN ('ACTIVE', 'PENDING_KYC', 'SUSPENDED', 'BLACKLISTED')),
    created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS bidder_profiles (
    user_id TEXT PRIMARY KEY REFERENCES users(id),
    bidder_category TEXT NOT NULL CHECK (bidder_category IN ('INDIVIDUAL', 'CORPORATE')),
    identity_no TEXT NOT NULL,
    npwp TEXT,
    company_name TEXT,
    bank_name TEXT NOT NULL,
    bank_account_no TEXT NOT NULL,
    bank_account_holder TEXT NOT NULL,
    kyc_status TEXT NOT NULL DEFAULT 'PENDING' CHECK (kyc_status IN ('PENDING', 'VERIFIED', 'REJECTED')),
    has_b3_license INTEGER NOT NULL DEFAULT 0,
    b3_license_no TEXT,
    b3_license_valid_until TEXT,
    verified_by TEXT REFERENCES users(id),
    verified_at TEXT
);

CREATE TABLE IF NOT EXISTS disposal_requests (
    id TEXT PRIMARY KEY,
    request_no TEXT NOT NULL UNIQUE,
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
    item_class TEXT NOT NULL CHECK (item_class IN ('MANAGED_ASSET', 'SCRAP_ROSOK')),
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
    specific_attributes_json TEXT NOT NULL DEFAULT '{}',
    storage_location TEXT NOT NULL,
    status TEXT NOT NULL CHECK (status IN ('PENDING_APPROVAL', 'READY_FOR_LOT', 'ASSIGNED_TO_LOT', 'DISPOSED_SOLD'))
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

CREATE TABLE IF NOT EXISTS auction_lots (
    id TEXT PRIMARY KEY,
    session_id TEXT NOT NULL REFERENCES auction_sessions(id),
    lot_number TEXT NOT NULL UNIQUE,
    lot_title TEXT NOT NULL,
    description TEXT NOT NULL,
    item_class TEXT NOT NULL CHECK (item_class IN ('MANAGED_ASSET', 'SCRAP_ROSOK')),
    sub_category_code TEXT NOT NULL,
    department_id TEXT NOT NULL REFERENCES departments(id),
    pricing_uom TEXT NOT NULL CHECK (pricing_uom IN ('UNIT', 'LOT', 'KG', 'TON', 'PCS')),
    estimated_qty REAL NOT NULL,
    floor_price BIGINT NOT NULL,
    reserve_price_secret BIGINT NOT NULL,
    floor_price_visibility TEXT NOT NULL CHECK (floor_price_visibility IN ('SHOW_FLOOR_PRICE', 'HIDDEN_RESERVE_PRICE')),
    deposit_amount BIGINT NOT NULL,
    eligible_bidder_type TEXT NOT NULL CHECK (eligible_bidder_type IN ('ALL', 'CORPORATE_ONLY')),
    requires_b3_license INTEGER NOT NULL DEFAULT 0,
    bid_revision_policy TEXT NOT NULL CHECK (bid_revision_policy IN ('SINGLE_FINAL_BID', 'ALLOW_BLIND_SELF_INCREASE')),
    bidding_close_at TEXT NOT NULL,
    status TEXT NOT NULL CHECK (status IN ('BIDDING_OPEN', 'BIDDING_CLOSED', 'BIDS_OPENED', 'AWARDED', 'COMPLETED', 'RE_AUCTION'))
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

-- TABEL SEALED BIDS: TANPA KOLOM NOMINAL PLAINTEXT (MURNI AES-256-GCM CIPHERTEXT)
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
    bast_number TEXT,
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
