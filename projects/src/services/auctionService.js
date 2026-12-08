'use strict';

const { ITEM_TAXONOMY, findSubCategory } = require('../constants/taxonomy');
const {
  hashSecret,
  verifySecret,
  encryptBidAmount,
  decryptBidAmount,
  computeBidReceiptHash,
  createSessionToken
} = require('../security/cryptoVault');
const { generateId } = require('../db/store');

class AppError extends Error {
  constructor(statusCode, code, message) {
    super(message);
    this.statusCode = statusCode;
    this.code = code;
  }
}

class AuctionService {
  constructor(store) {
    this.store = store;
  }

  get db() {
    return this.store.state;
  }

  // =========================================================================
  // MOD-01: USER MANAGEMENT, OTENTIKASI, KYC & RBAC
  // =========================================================================

  login({ email, password, ipAddress = '127.0.0.1' }) {
    const cleanEmail = String(email || '').trim().toLowerCase();
    const user = this.db.users.find((u) => u.email.toLowerCase() === cleanEmail);
    if (!user || !verifySecret(password || '', user.password_hash)) {
      throw new AppError(401, 'INVALID_CREDENTIALS', 'Email atau password tidak valid.');
    }
    if (user.status === 'SUSPENDED' || user.status === 'BLACKLISTED') {
      throw new AppError(403, 'ACCOUNT_BLOCKED', `Akun Anda berstatus ${user.status}.`);
    }
    const token = createSessionToken(user);
    this.store.appendAuditLog({
      eventCategory: 'AUTH',
      eventAction: 'USER_LOGIN',
      actorUserId: user.id,
      actorRole: user.role,
      targetEntity: 'USER',
      targetId: user.id,
      metadata: { email: user.email },
      ipAddress
    });
    return {
      token,
      user: this.getPublicUserProfile(user.id)
    };
  }

  getPublicUserProfile(userId) {
    const user = this.db.users.find((u) => u.id === userId);
    if (!user) return null;
    const dept = user.department_id
      ? this.db.departments.find((d) => d.id === user.department_id)
      : null;
    const bidderProfile =
      user.user_type === 'EXTERNAL'
        ? this.db.bidder_profiles.find((bp) => bp.user_id === user.id) || null
        : null;

    return {
      id: user.id,
      email: user.email,
      phone: user.phone,
      full_name: user.full_name,
      user_type: user.user_type,
      role: user.role,
      status: user.status,
      department: dept ? { id: dept.id, code: dept.code, name: dept.name } : null,
      bidder_profile: bidderProfile
    };
  }

  registerBidder(payload, ipAddress = '127.0.0.1') {
    const email = String(payload.email || '').trim().toLowerCase();
    if (!email || !email.includes('@')) {
      throw new AppError(400, 'INVALID_EMAIL', 'Format email tidak valid.');
    }
    if (this.db.users.some((u) => u.email.toLowerCase() === email)) {
      throw new AppError(409, 'EMAIL_EXISTS', 'Email sudah terdaftar.');
    }
    if (!payload.password || String(payload.password).length < 6) {
      throw new AppError(400, 'WEAK_PASSWORD', 'Password minimal 6 karakter.');
    }
    if (!payload.full_name || !payload.identity_no || !payload.bank_name || !payload.bank_account_no) {
      throw new AppError(400, 'MISSING_FIELDS', 'Nama, NIK/NIB, dan Rekening Bank wajib diisi.');
    }

    const category = payload.bidder_category === 'CORPORATE' ? 'CORPORATE' : 'INDIVIDUAL';
    const role = category === 'CORPORATE' ? 'BIDDER_CORPORATE' : 'BIDDER_INDIVIDUAL';
    const userId = generateId('usr-bid');
    const now = new Date().toISOString();

    const newUser = {
      id: userId,
      email,
      phone: String(payload.phone || '-'),
      password_hash: hashSecret(payload.password),
      full_name: String(payload.full_name).trim(),
      user_type: 'EXTERNAL',
      role,
      department_id: null,
      mfa_pin_hash: null,
      status: 'PENDING_KYC',
      created_at: now
    };

    const newProfile = {
      user_id: userId,
      bidder_category: category,
      identity_no: String(payload.identity_no).trim(),
      npwp: payload.npwp ? String(payload.npwp).trim() : null,
      company_name: category === 'CORPORATE' ? String(payload.company_name || payload.full_name).trim() : null,
      bank_name: String(payload.bank_name).trim(),
      bank_account_no: String(payload.bank_account_no).trim(),
      bank_account_holder: String(payload.bank_account_holder || payload.full_name).trim(),
      kyc_status: 'PENDING',
      has_b3_license: 0,
      b3_license_no: payload.b3_license_no ? String(payload.b3_license_no).trim() : null,
      b3_license_valid_until: payload.b3_license_valid_until || null,
      verified_by: null,
      verified_at: null
    };

    this.db.users.push(newUser);
    this.db.bidder_profiles.push(newProfile);

    this.store.appendAuditLog({
      eventCategory: 'USER_KYC',
      eventAction: 'REGISTER_BIDDER',
      actorUserId: userId,
      actorRole: role,
      targetEntity: 'USER',
      targetId: userId,
      metadata: { category, email, requested_b3: Boolean(payload.b3_license_no) },
      ipAddress
    });

    const token = createSessionToken(newUser);
    return { token, user: this.getPublicUserProfile(userId) };
  }

  listBiddersForAdmin(actor) {
    this._requireRole(actor, ['AUCTION_ADMIN']);
    return this.db.users
      .filter((u) => u.user_type === 'EXTERNAL')
      .map((u) => this.getPublicUserProfile(u.id));
  }

  verifyBidderKyc(actor, targetUserId, decisionPayload, ipAddress = '127.0.0.1') {
    this._requireRole(actor, ['AUCTION_ADMIN']);
    const user = this.db.users.find((u) => u.id === targetUserId && u.user_type === 'EXTERNAL');
    const profile = this.db.bidder_profiles.find((p) => p.user_id === targetUserId);
    if (!user || !profile) {
      throw new AppError(404, 'BIDDER_NOT_FOUND', 'Calon pelelang tidak ditemukan.');
    }

    const decision = decisionPayload.kyc_status; // VERIFIED | REJECTED
    if (!['VERIFIED', 'REJECTED'].includes(decision)) {
      throw new AppError(400, 'INVALID_DECISION', 'Status KYC harus VERIFIED atau REJECTED.');
    }

    profile.kyc_status = decision;
    user.status = decision === 'VERIFIED' ? 'ACTIVE' : 'PENDING_KYC';
    profile.has_b3_license = decision === 'VERIFIED' && decisionPayload.has_b3_license ? 1 : 0;
    if (decisionPayload.b3_license_no) profile.b3_license_no = decisionPayload.b3_license_no;
    if (decisionPayload.b3_license_valid_until) {
      profile.b3_license_valid_until = decisionPayload.b3_license_valid_until;
    }
    profile.verified_by = actor.sub;
    profile.verified_at = new Date().toISOString();

    this.store.appendAuditLog({
      eventCategory: 'USER_KYC',
      eventAction: 'ADMIN_VERIFY_BIDDER_KYC',
      actorUserId: actor.sub,
      actorRole: actor.role,
      targetEntity: 'USER',
      targetId: targetUserId,
      metadata: { kyc_status: decision, has_b3_license: profile.has_b3_license },
      ipAddress
    });

    return this.getPublicUserProfile(targetUserId);
  }

  // =========================================================================
  // MOD-02: MANAJEMEN INVENTARIS ASSET LELANG & BARANG ROSOK
  // =========================================================================

  getTaxonomy() {
    return ITEM_TAXONOMY;
  }

  listDisposalItems(actor) {
    this._requireInternal(actor);
    const items = this.db.auction_items.map((item) => {
      const req = this.db.disposal_requests.find((r) => r.id === item.disposal_request_id);
      const dept = req ? this.db.departments.find((d) => d.id === req.department_id) : null;
      const subCat = findSubCategory(item.sub_category_code);
      return {
        ...item,
        sub_category_label: subCat ? subCat.label : item.sub_category_code,
        request_no: req ? req.request_no : '-',
        request_status: req ? req.status : '-',
        department_id: req ? req.department_id : null,
        department_name: dept ? dept.name : '-'
      };
    });

    // Isolasi per departemen untuk DEPT_USER & DEPT_APPROVER
    if (['DEPT_USER', 'DEPT_APPROVER'].includes(actor.role)) {
      return items.filter((i) => i.department_id === actor.department_id);
    }
    return items;
  }

  createDisposalSubmission(actor, payload, ipAddress = '127.0.0.1') {
    this._requireRole(actor, ['DEPT_USER', 'DEPT_APPROVER', 'ASSET_OFFICER', 'AUCTION_ADMIN']);
    const subCat = findSubCategory(payload.sub_category_code);
    if (!subCat) {
      throw new AppError(400, 'INVALID_SUBCATEGORY', 'Kode sub-kategori aset/rosok tidak dikenal.');
    }
    if (!payload.title || !payload.storage_location) {
      throw new AppError(400, 'MISSING_ITEM_FIELDS', 'Nama objek dan lokasi penyimpanan wajib diisi.');
    }
    const qty = Number(payload.quantity || 1);
    if (!Number.isFinite(qty) || qty <= 0) {
      throw new AppError(400, 'INVALID_QUANTITY', 'Kuantitas/estimasi berat harus lebih dari 0.');
    }

    const deptId = actor.department_id || payload.department_id || 'dept-ga';
    const now = new Date().toISOString();
    const reqId = generateId('req');
    const reqNo = `DSP-2026-${String(this.db.disposal_requests.length + 1).padStart(3, '0')}`;

    const autoDeptApproved = ['DEPT_APPROVER', 'ASSET_OFFICER', 'AUCTION_ADMIN'].includes(actor.role);
    const newReq = {
      id: reqId,
      request_no: reqNo,
      department_id: deptId,
      requested_by: actor.sub,
      approved_by_dept: autoDeptApproved ? actor.sub : null,
      verified_by_asset: null,
      status: autoDeptApproved ? 'WAITING_ASSET_VERIFICATION' : 'WAITING_DEPT_APPROVAL',
      notes: String(payload.notes || ''),
      created_at: now
    };

    const itemId = generateId('itm');
    const dataWipeStatus = subCat.requiresDataWipe
      ? payload.data_wipe_status === 'WIPED_CERTIFIED'
        ? 'WIPED_CERTIFIED'
        : 'PENDING'
      : 'N_A';

    const newItem = {
      id: itemId,
      disposal_request_id: reqId,
      item_class: subCat.itemClass,
      sub_category_code: subCat.code,
      asset_tag:
        subCat.itemClass === 'MANAGED_ASSET'
          ? String(payload.asset_tag || `FA-${Date.now().toString().slice(-5)}`)
          : null,
      title: String(payload.title).trim(),
      description: String(payload.description || payload.title).trim(),
      quantity: qty,
      uom: payload.uom || subCat.defaultUom,
      book_value_secret: Math.max(0, Math.trunc(Number(payload.book_value_secret || 0))),
      condition_grade: String(payload.condition_grade || 'As-Is Where-Is'),
      data_wipe_status: dataWipeStatus,
      requires_b3_license: subCat.requiresB3License || payload.requires_b3_license ? 1 : 0,
      specific_attributes: payload.specific_attributes || {},
      storage_location: String(payload.storage_location).trim(),
      status: 'PENDING_APPROVAL'
    };

    this.db.disposal_requests.push(newReq);
    this.db.auction_items.push(newItem);

    this.store.appendAuditLog({
      eventCategory: 'INVENTORY',
      eventAction: 'CREATE_DISPOSAL_SUBMISSION',
      actorUserId: actor.sub,
      actorRole: actor.role,
      targetEntity: 'AUCTION_ITEM',
      targetId: itemId,
      metadata: { request_no: reqNo, item_class: newItem.item_class, sub_category: newItem.sub_category_code },
      ipAddress
    });

    return { request: newReq, item: newItem };
  }

  approveDisposalByDept(actor, itemId, ipAddress = '127.0.0.1') {
    this._requireRole(actor, ['DEPT_APPROVER', 'AUCTION_ADMIN']);
    const item = this.db.auction_items.find((i) => i.id === itemId);
    if (!item) throw new AppError(404, 'ITEM_NOT_FOUND', 'Item tidak ditemukan.');
    const req = this.db.disposal_requests.find((r) => r.id === item.disposal_request_id);
    if (actor.role === 'DEPT_APPROVER' && req.department_id !== actor.department_id) {
      throw new AppError(403, 'CROSS_DEPT_FORBIDDEN', 'Hanya dapat menyetujui aset departemen sendiri.');
    }
    req.approved_by_dept = actor.sub;
    req.status = 'WAITING_ASSET_VERIFICATION';
    this.store.appendAuditLog({
      eventCategory: 'INVENTORY',
      eventAction: 'DEPT_HEAD_APPROVE_DISPOSAL',
      actorUserId: actor.sub,
      actorRole: actor.role,
      targetEntity: 'AUCTION_ITEM',
      targetId: itemId,
      metadata: { request_no: req.request_no },
      ipAddress
    });
    return { request: req, item };
  }

  verifyItemByAssetOfficer(actor, itemId, payload = {}, ipAddress = '127.0.0.1') {
    this._requireRole(actor, ['ASSET_OFFICER', 'AUCTION_ADMIN']);
    const item = this.db.auction_items.find((i) => i.id === itemId);
    if (!item) throw new AppError(404, 'ITEM_NOT_FOUND', 'Item tidak ditemukan.');
    const req = this.db.disposal_requests.find((r) => r.id === item.disposal_request_id);

    if (payload.data_wipe_status) {
      item.data_wipe_status = payload.data_wipe_status;
    }
    if (payload.book_value_secret !== undefined) {
      item.book_value_secret = Math.max(0, Math.trunc(Number(payload.book_value_secret)));
    }

    // Guardrail MOD-02: Perangkat IT wajib lulus Data-Wipe sebelum siap masuk Lot Lelang!
    if (
      item.sub_category_code === 'AST-IT' &&
      !['WIPED_CERTIFIED', 'STORAGE_DESTROYED'].includes(item.data_wipe_status)
    ) {
      throw new AppError(
        400,
        'IT_DATA_WIPE_REQUIRED',
        'Perangkat TI (AST-IT) wajib berstatus WIPED_CERTIFIED atau STORAGE_DESTROYED sebelum siap dilelang.'
      );
    }

    req.verified_by_asset = actor.sub;
    req.status = 'APPROVED_READY';
    item.status = 'READY_FOR_LOT';

    this.store.appendAuditLog({
      eventCategory: 'INVENTORY',
      eventAction: 'ASSET_VERIFY_READY_FOR_LOT',
      actorUserId: actor.sub,
      actorRole: actor.role,
      targetEntity: 'AUCTION_ITEM',
      targetId: itemId,
      metadata: { data_wipe_status: item.data_wipe_status },
      ipAddress
    });
    return { request: req, item };
  }

  createLotFromItem(actor, payload, ipAddress = '127.0.0.1') {
    this._requireRole(actor, ['ASSET_OFFICER', 'AUCTION_ADMIN']);
    const item = this.db.auction_items.find((i) => i.id === payload.item_id);
    if (!item) throw new AppError(404, 'ITEM_NOT_FOUND', 'Item sumber tidak ditemukan.');
    if (item.status !== 'READY_FOR_LOT') {
      throw new AppError(400, 'ITEM_NOT_VERIFIED', 'Item harus berstatus READY_FOR_LOT terlebih dahulu.');
    }
    if (
      item.sub_category_code === 'AST-IT' &&
      !['WIPED_CERTIFIED', 'STORAGE_DESTROYED'].includes(item.data_wipe_status)
    ) {
      throw new AppError(400, 'IT_DATA_WIPE_REQUIRED', 'Perangkat TI belum tersertifikasi Data-Wipe.');
    }

    const req = this.db.disposal_requests.find((r) => r.id === item.disposal_request_id);
    const floorPrice = Math.trunc(Number(payload.floor_price || 0));
    const reservePrice = Math.trunc(Number(payload.reserve_price_secret || floorPrice));
    const depositAmount = Math.trunc(Number(payload.deposit_amount || 0));
    if (floorPrice <= 0 || reservePrice <= 0 || depositAmount <= 0) {
      throw new AppError(400, 'INVALID_PRICING', 'Harga pembuka, harga limit, dan deposit harus > 0.');
    }

    const lotSeq = 100 + this.db.auction_lots.length + 1;
    const lotId = `lot-${lotSeq}`;
    const closeHours = Number(payload.duration_hours || 48);
    const closeAt = new Date(Date.now() + closeHours * 3600 * 1000).toISOString();

    const requiresB3 = item.requires_b3_license ? 1 : 0;
    const newLot = {
      id: lotId,
      session_id: this.db.auction_sessions[0].id,
      lot_number: `LOT-${lotSeq}`,
      lot_title: String(payload.lot_title || item.title).trim(),
      description: item.description,
      item_class: item.item_class,
      sub_category_code: item.sub_category_code,
      item_ids: [item.id],
      department_id: req ? req.department_id : 'dept-ga',
      pricing_uom: payload.pricing_uom || item.uom,
      estimated_qty: item.quantity,
      floor_price: floorPrice,
      reserve_price_secret: reservePrice,
      floor_price_visibility:
        payload.floor_price_visibility === 'HIDDEN_RESERVE_PRICE'
          ? 'HIDDEN_RESERVE_PRICE'
          : 'SHOW_FLOOR_PRICE',
      deposit_amount: depositAmount,
      eligible_bidder_type:
        requiresB3 || payload.eligible_bidder_type === 'CORPORATE_ONLY' ? 'CORPORATE_ONLY' : 'ALL',
      requires_b3_license: requiresB3,
      bid_revision_policy:
        payload.bid_revision_policy === 'SINGLE_FINAL_BID'
          ? 'SINGLE_FINAL_BID'
          : 'ALLOW_BLIND_SELF_INCREASE',
      storage_location: item.storage_location,
      specific_attributes: item.specific_attributes || {},
      bidding_close_at: closeAt,
      status: 'BIDDING_OPEN'
    };

    item.status = 'ASSIGNED_TO_LOT';
    this.db.auction_lots.push(newLot);

    this.store.appendAuditLog({
      eventCategory: 'AUCTION_LOT',
      eventAction: 'CREATE_AND_PUBLISH_LOT',
      actorUserId: actor.sub,
      actorRole: actor.role,
      targetEntity: 'AUCTION_LOT',
      targetId: lotId,
      metadata: { lot_number: newLot.lot_number, item_id: item.id, requires_b3: requiresB3 },
      ipAddress
    });

    return this.sanitizeLotForViewer(newLot, actor);
  }

  // =========================================================================
  // MOD-03: KATALOG PUBLIK (ZERO-LEAK), AANWIJZING & DEPOSIT
  // =========================================================================

  /**
   * SERIALIZER KEAMANAN UTAMA (ZERO-LEAK GUARANTEE):
   * Memastikan Bidder & Non-Admin TIDAK PERNAH menerima:
   * - highest_bid / leading_bidder / ranked_bids / total_bids
   * - reserve_price_secret / book_value_secret (bagi Bidder)
   */
  sanitizeLotForViewer(lot, viewer = null) {
    this._syncLotTimeClosure(lot);
    const subCat = findSubCategory(lot.sub_category_code);
    const dept = this.db.departments.find((d) => d.id === lot.department_id);
    const isAdmin = viewer && viewer.role === 'AUCTION_ADMIN';
    const isInternal = viewer && viewer.user_type === 'INTERNAL';
    const isExternalBidder = viewer && viewer.user_type === 'EXTERNAL';

    const base = {
      id: lot.id,
      session_id: lot.session_id,
      lot_number: lot.lot_number,
      lot_title: lot.lot_title,
      description: lot.description,
      item_class: lot.item_class,
      item_class_label:
        lot.item_class === 'MANAGED_ASSET'
          ? 'Asset Manajemen'
          : 'Barang Rosok (Scrap)',
      sub_category_code: lot.sub_category_code,
      sub_category_label: subCat ? subCat.label : lot.sub_category_code,
      department_code: dept ? dept.code : '-',
      department_name: dept ? dept.name : '-',
      pricing_uom: lot.pricing_uom,
      estimated_qty: lot.estimated_qty,
      floor_price_visibility: lot.floor_price_visibility,
      floor_price: lot.floor_price_visibility === 'SHOW_FLOOR_PRICE' || isInternal ? lot.floor_price : null,
      deposit_amount: lot.deposit_amount,
      eligible_bidder_type: lot.eligible_bidder_type,
      requires_b3_license: Boolean(lot.requires_b3_license),
      bid_revision_policy: lot.bid_revision_policy,
      storage_location: lot.storage_location,
      specific_attributes: lot.specific_attributes || {},
      bidding_close_at: lot.bidding_close_at,
      status: lot.status,
      server_time: new Date().toISOString(),
      blind_bid_notice:
        'SEALED/BLIND HIGHEST-BID: Nominal tawaran tertinggi disembunyikan dari seluruh peserta dan hanya dapat dibuka oleh Admin Lelang.'
    };

    // Jika viewer adalah Bidder: HANYA tambahkan registrasi pribadi & bid MILIKNYA SENDIRI
    if (isExternalBidder) {
      const myReg = this.db.lot_registrations.find(
        (r) => r.lot_id === lot.id && r.bidder_user_id === viewer.sub
      );
      const myLatestBidRow = this.db.sealed_bids.find(
        (b) => b.lot_id === lot.id && b.bidder_user_id === viewer.sub && b.is_latest_for_bidder === 1
      );
      let myBid = null;
      if (myLatestBidRow) {
        const myDecryptedAmount = decryptBidAmount(
          myLatestBidRow.bid_amount_ciphertext,
          myLatestBidRow.encryption_iv,
          myLatestBidRow.encryption_auth_tag,
          lot.id,
          viewer.sub
        );
        myBid = {
          submitted: true,
          amount: myDecryptedAmount,
          estimated_total_value:
            ['KG', 'TON', 'PCS'].includes(lot.pricing_uom)
              ? Math.round(myDecryptedAmount * lot.estimated_qty)
              : myDecryptedAmount,
          revision_no: myLatestBidRow.revision_no,
          submitted_at: myLatestBidRow.server_received_at,
          receipt_hash: myLatestBidRow.bid_receipt_hash,
          status: 'SEALED_LOCKED'
        };
      }

      const award = this.db.winner_awards.find((a) => a.lot_id === lot.id);
      let myAwardResult = null;
      if (award) {
        if (award.winner_user_id === viewer.sub) {
          myAwardResult = { is_winner: true, award };
        } else {
          myAwardResult = {
            is_winner: false,
            message: 'Penawaran Anda belum menjadi pemenang. Uang jaminan diproses pengembalian (refund).'
          };
        }
      }

      const myBooking = this.db.aanwijzing_bookings.find(
        (ab) => ab.lot_id === lot.id && ab.bidder_user_id === viewer.sub
      );

      base.my_participation = {
        registration: myReg || null,
        aanwijzing_booking: myBooking || null,
        my_bid: myBid,
        my_result: myAwardResult
      };
    }

    // Jika viewer adalah Internal (tetapi BUKAN Admin): boleh lihat harga limit departemennya & hasil akhir SETELAH award, TETAPI TIDAK BOLEH lihat bid tertinggi saat tertutup!
    if (isInternal && !isAdmin) {
      if (
        ['ASSET_OFFICER', 'FINANCE_OFFICER'].includes(viewer.role) ||
        viewer.department_id === lot.department_id
      ) {
        base.reserve_price_internal = lot.reserve_price_secret;
      }
      const award = this.db.winner_awards.find((a) => a.lot_id === lot.id);
      if (award) {
        const winner = this.db.users.find((u) => u.id === award.winner_user_id);
        base.official_award = {
          ...award,
          winner_name: winner ? winner.full_name : award.winner_user_id
        };
      }
    }

    // HANYA AUCTION_ADMIN yang boleh melihat metadata jumlah bid tersegel & hasil pembukaan bid jika sudah dibuka Admin!
    if (isAdmin) {
      const latestBidsCount = this.db.sealed_bids.filter(
        (b) => b.lot_id === lot.id && b.is_latest_for_bidder === 1
      ).length;
      const ceremony = this.db.bid_opening_ceremonies.find((c) => c.lot_id === lot.id) || null;
      const award = this.db.winner_awards.find((a) => a.lot_id === lot.id) || null;
      base.admin_meta = {
        reserve_price_secret: lot.reserve_price_secret,
        sealed_participants_count: latestBidsCount,
        is_opened_by_admin: Boolean(ceremony),
        opening_ceremony: ceremony,
        winner_award: award
      };
    }

    return base;
  }

  listLots(viewer = null, query = {}) {
    let lots = this.db.auction_lots;
    if (query.item_class) {
      lots = lots.filter((l) => l.item_class === query.item_class);
    }
    if (query.sub_category_code) {
      lots = lots.filter((l) => l.sub_category_code === query.sub_category_code);
    }
    return lots.map((lot) => this.sanitizeLotForViewer(lot, viewer));
  }

  getLotDetail(lotId, viewer = null) {
    const lot = this.db.auction_lots.find((l) => l.id === lotId);
    if (!lot) throw new AppError(404, 'LOT_NOT_FOUND', 'Lot lelang tidak ditemukan.');
    return this.sanitizeLotForViewer(lot, viewer);
  }

  bookAanwijzing(actor, lotId, payload, ipAddress = '127.0.0.1') {
    this._requireExternalVerifiedBidder(actor);
    const lot = this.db.auction_lots.find((l) => l.id === lotId);
    if (!lot) throw new AppError(404, 'LOT_NOT_FOUND', 'Lot tidak ditemukan.');

    const existing = this.db.aanwijzing_bookings.find(
      (b) => b.lot_id === lotId && b.bidder_user_id === actor.sub
    );
    if (existing) return existing;

    const booking = {
      id: generateId('aan'),
      session_id: lot.session_id,
      lot_id: lotId,
      bidder_user_id: actor.sub,
      visit_date: String(payload.visit_date || new Date().toISOString().slice(0, 10)),
      visitor_name: String(payload.visitor_name || 'Perwakilan Terdaftar'),
      qr_pass_token: `PASS-${lot.lot_number}-${Date.now().toString(36).toUpperCase()}`,
      created_at: new Date().toISOString()
    };
    this.db.aanwijzing_bookings.push(booking);
    this.store.appendAuditLog({
      eventCategory: 'AANWIJZING',
      eventAction: 'BOOK_PHYSICAL_INSPECTION',
      actorUserId: actor.sub,
      actorRole: actor.role,
      targetEntity: 'AUCTION_LOT',
      targetId: lotId,
      metadata: { qr_pass_token: booking.qr_pass_token },
      ipAddress
    });
    return booking;
  }

  registerLotDeposit(actor, lotId, payload = {}, ipAddress = '127.0.0.1') {
    const { profile } = this._requireExternalVerifiedBidder(actor);
    const lot = this.db.auction_lots.find((l) => l.id === lotId);
    if (!lot) throw new AppError(404, 'LOT_NOT_FOUND', 'Lot tidak ditemukan.');
    this._syncLotTimeClosure(lot);
    if (lot.status !== 'BIDDING_OPEN') {
      throw new AppError(409, 'LOT_NOT_OPEN', 'Lot ini sudah tidak menerima pendaftaran deposit baru.');
    }

    if (lot.eligible_bidder_type === 'CORPORATE_ONLY' && profile.bidder_category !== 'CORPORATE') {
      throw new AppError(
        403,
        'CORPORATE_ONLY_LOT',
        'Lot ini hanya dapat diikuti oleh Calon Pelelang Badan Usaha / Vendor Korporasi.'
      );
    }
    if (lot.requires_b3_license && !profile.has_b3_license) {
      throw new AppError(
        403,
        'B3_LICENSE_REQUIRED',
        'Lot Barang Rosok Limbah B3 ini mewajibkan Izin Resmi Pengumpul/Pemanfaat Limbah B3 KLHK yang terverifikasi.'
      );
    }

    const existing = this.db.lot_registrations.find(
      (r) => r.lot_id === lotId && r.bidder_user_id === actor.sub
    );
    if (existing) return existing;

    const reg = {
      id: generateId('reg'),
      lot_id: lotId,
      bidder_user_id: actor.sub,
      va_number: `88019${Math.floor(10000000 + Math.random() * 89999999)}`,
      deposit_required: lot.deposit_amount,
      deposit_paid: lot.deposit_amount,
      payment_ref: String(payload.payment_ref || `VA-PAID-${Date.now().toString().slice(-6)}`),
      eligibility_status: 'WAITING_VERIFICATION',
      verified_by: null,
      verified_at: null
    };

    this.db.lot_registrations.push(reg);
    this.store.appendAuditLog({
      eventCategory: 'DEPOSIT',
      eventAction: 'SUBMIT_LOT_DEPOSIT',
      actorUserId: actor.sub,
      actorRole: actor.role,
      targetEntity: 'LOT_REGISTRATION',
      targetId: reg.id,
      metadata: { lot_id: lotId, deposit_amount: lot.deposit_amount },
      ipAddress
    });
    return reg;
  }

  listDepositsForFinance(actor) {
    this._requireRole(actor, ['FINANCE_OFFICER', 'AUCTION_ADMIN']);
    return this.db.lot_registrations.map((reg) => {
      const lot = this.db.auction_lots.find((l) => l.id === reg.lot_id);
      const bidder = this.db.users.find((u) => u.id === reg.bidder_user_id);
      const profile = this.db.bidder_profiles.find((p) => p.user_id === reg.bidder_user_id);
      return {
        ...reg,
        lot_number: lot ? lot.lot_number : reg.lot_id,
        lot_title: lot ? lot.lot_title : '-',
        bidder_name: bidder ? bidder.full_name : reg.bidder_user_id,
        bank_info: profile ? `${profile.bank_name} - ${profile.bank_account_no}` : '-'
      };
    });
  }

  verifyDepositByFinance(actor, registrationId, ipAddress = '127.0.0.1') {
    this._requireRole(actor, ['FINANCE_OFFICER', 'AUCTION_ADMIN']);
    const reg = this.db.lot_registrations.find((r) => r.id === registrationId);
    if (!reg) throw new AppError(404, 'REGISTRATION_NOT_FOUND', 'Data deposit tidak ditemukan.');
    reg.eligibility_status = 'ELIGIBLE';
    reg.verified_by = actor.sub;
    reg.verified_at = new Date().toISOString();

    this.store.appendAuditLog({
      eventCategory: 'DEPOSIT',
      eventAction: 'VERIFY_DEPOSIT_ELIGIBLE',
      actorUserId: actor.sub,
      actorRole: actor.role,
      targetEntity: 'LOT_REGISTRATION',
      targetId: reg.id,
      metadata: { lot_id: reg.lot_id, bidder_user_id: reg.bidder_user_id },
      ipAddress
    });
    return reg;
  }

  // =========================================================================
  // MOD-04: SEALED / BLIND HIGHEST-BID ENGINE & ADMIN-ONLY BID OPENING
  // =========================================================================

  submitSealedBid(actor, lotId, payload, ipAddress = '127.0.0.1') {
    const { profile } = this._requireExternalVerifiedBidder(actor);
    const lot = this.db.auction_lots.find((l) => l.id === lotId);
    if (!lot) throw new AppError(404, 'LOT_NOT_FOUND', 'Lot lelang tidak ditemukan.');

    this._syncLotTimeClosure(lot);
    if (lot.status !== 'BIDDING_OPEN') {
      throw new AppError(409, 'AUCTION_CLOSED', 'Waktu penawaran untuk lot ini telah ditutup.');
    }

    if (lot.eligible_bidder_type === 'CORPORATE_ONLY' && profile.bidder_category !== 'CORPORATE') {
      throw new AppError(403, 'CORPORATE_ONLY_LOT', 'Lot ini khusus untuk Bidder Korporasi.');
    }
    if (lot.requires_b3_license && !profile.has_b3_license) {
      throw new AppError(403, 'B3_LICENSE_REQUIRED', 'Anda tidak memiliki izin Limbah B3 terverifikasi.');
    }

    const reg = this.db.lot_registrations.find(
      (r) => r.lot_id === lotId && r.bidder_user_id === actor.sub
    );
    if (!reg || reg.eligibility_status !== 'ELIGIBLE') {
      throw new AppError(
        403,
        'DEPOSIT_NOT_ELIGIBLE',
        'Uang jaminan (deposit) Anda pada lot ini belum terverifikasi ELIGIBLE.'
      );
    }

    const bidAmount = Math.trunc(Number(payload.amount));
    if (!Number.isSafeInteger(bidAmount) || bidAmount <= 0) {
      throw new AppError(400, 'INVALID_BID_AMOUNT', 'Nominal penawaran harus bilangan bulat positif.');
    }

    if (lot.floor_price_visibility === 'SHOW_FLOOR_PRICE' && bidAmount < lot.floor_price) {
      throw new AppError(
        400,
        'BELOW_FLOOR_PRICE',
        `Penawaran tidak boleh lebih rendah dari Harga Pembuka (Rp ${lot.floor_price.toLocaleString('id-ID')}).`
      );
    }

    const prevLatest = this.db.sealed_bids.find(
      (b) => b.lot_id === lotId && b.bidder_user_id === actor.sub && b.is_latest_for_bidder === 1
    );

    let revisionNo = 1;
    if (prevLatest) {
      if (lot.bid_revision_policy === 'SINGLE_FINAL_BID') {
        throw new AppError(
          409,
          'SINGLE_BID_LOCKED',
          'Lot ini menerapkan aturan 1x Penawaran Final Terkunci (Single Sealed Bid).'
        );
      }
      const myPrevAmount = decryptBidAmount(
        prevLatest.bid_amount_ciphertext,
        prevLatest.encryption_iv,
        prevLatest.encryption_auth_tag,
        lotId,
        actor.sub
      );
      if (bidAmount <= myPrevAmount) {
        throw new AppError(
          400,
          'REVISION_MUST_INCREASE_OWN_BID',
          `Revisi penawaran wajib lebih tinggi dari penawaran pribadi Anda sebelumnya (Rp ${myPrevAmount.toLocaleString('id-ID')}).`
        );
      }
      prevLatest.is_latest_for_bidder = 0;
      revisionNo = prevLatest.revision_no + 1;
    }

    // ENKRIPSI AES-256-GCM SEBELUM MENYENTUH PENYIMPANAN
    const enc = encryptBidAmount(bidAmount, lotId, actor.sub);
    const serverReceivedAt = new Date().toISOString();
    const receiptHash = computeBidReceiptHash({
      lotId,
      bidderUserId: actor.sub,
      amount: bidAmount,
      revisionNo,
      serverReceivedAt
    });

    const bidRecord = {
      id: generateId('bid'),
      lot_id: lotId,
      bidder_user_id: actor.sub,
      revision_no: revisionNo,
      bid_amount_ciphertext: enc.ciphertext,
      encryption_iv: enc.iv,
      encryption_auth_tag: enc.authTag,
      bid_receipt_hash: receiptHash,
      is_latest_for_bidder: 1,
      client_ip: ipAddress,
      server_received_at: serverReceivedAt
    };

    this.db.sealed_bids.push(bidRecord);

    // CATATAN KEAMANAN: Log audit submit bid TIDAK MENCATAT angka nominal agar auditor/log viewer pun tidak membocorkan bid selama sesi aktif!
    this.store.appendAuditLog({
      eventCategory: 'SEALED_BID',
      eventAction: 'SUBMIT_ENCRYPTED_BID',
      actorUserId: actor.sub,
      actorRole: actor.role,
      targetEntity: 'AUCTION_LOT',
      targetId: lotId,
      metadata: {
        bid_id: bidRecord.id,
        revision_no: revisionNo,
        receipt_hash: receiptHash
      },
      ipAddress
    });

    // KEMBALIKAN HANYA DATA PRIBADI BIDDER (ZERO LEAK HIGHEST BID!)
    return {
      lot_id: lot.id,
      lot_number: lot.lot_number,
      pricing_uom: lot.pricing_uom,
      my_bid: {
        submitted: true,
        amount: bidAmount,
        estimated_total_value:
          ['KG', 'TON', 'PCS'].includes(lot.pricing_uom)
            ? Math.round(bidAmount * lot.estimated_qty)
            : bidAmount,
        revision_no: revisionNo,
        submitted_at: serverReceivedAt,
        receipt_hash: receiptHash,
        status: 'SEALED_LOCKED'
      },
      confidentiality_guarantee:
        'Penawaran Anda telah terenkripsi (AES-256-GCM). Bid tertinggi tidak ditampilkan kepada peserta mana pun dan hanya dapat dibuka oleh Admin Lelang.'
    };
  }

  closeLotBiddingByAdmin(actor, lotId, ipAddress = '127.0.0.1') {
    this._requireRole(actor, ['AUCTION_ADMIN']);
    const lot = this.db.auction_lots.find((l) => l.id === lotId);
    if (!lot) throw new AppError(404, 'LOT_NOT_FOUND', 'Lot tidak ditemukan.');
    if (lot.status !== 'BIDDING_OPEN') {
      return this.sanitizeLotForViewer(lot, actor);
    }
    lot.status = 'BIDDING_CLOSED';
    lot.bidding_close_at = new Date().toISOString();

    this.store.appendAuditLog({
      eventCategory: 'AUCTION_LOT',
      eventAction: 'ADMIN_CLOSE_BIDDING_WINDOW',
      actorUserId: actor.sub,
      actorRole: actor.role,
      targetEntity: 'AUCTION_LOT',
      targetId: lotId,
      metadata: { closed_at: lot.bidding_close_at },
      ipAddress
    });

    return this.sanitizeLotForViewer(lot, actor);
  }

  /**
   * FITUR INTI EKSKLUSIF: PEMBUKAAN BID TERTINGGI HANYA OLEH ADMIN LELANG
   * - Menolak keras seluruh role selain AUCTION_ADMIN (serta mencatat percobaan ilegal di Audit Log!)
   * - Memverifikasi Step-Up PIN Admin
   * - Memastikan status lot sudah ditutup (BIDDING_CLOSED / BIDS_OPENED / AWARDED / COMPLETED)
   * - Mendekripsi seluruh sealed_bids aktif, mengurutkan tertinggi -> terendah (tie-breaker: timestamp lebih awal menang)
   */
  openHighestBidByAdmin(actor, lotId, payload = {}, ipAddress = '127.0.0.1') {
    if (!actor || actor.role !== 'AUCTION_ADMIN') {
      this.store.appendAuditLog({
        eventCategory: 'SECURITY_ALERT',
        eventAction: 'UNAUTHORIZED_BID_OPENING_ATTEMPT',
        actorUserId: actor ? actor.sub : 'ANONYMOUS',
        actorRole: actor ? actor.role : 'NONE',
        targetEntity: 'AUCTION_LOT',
        targetId: lotId,
        metadata: { reason: 'Non-admin mencoba membuka Bid Tertinggi!' },
        ipAddress
      });
      throw new AppError(
        403,
        'ADMIN_ONLY_BID_OPENING',
        'AKSES DITOLAK: Nilai Bid Tertinggi hanya dapat dibuka secara eksklusif oleh Admin Lelang (AUCTION_ADMIN).'
      );
    }

    const adminUser = this.db.users.find((u) => u.id === actor.sub);
    if (!adminUser || !verifySecret(String(payload.step_up_pin || ''), adminUser.mfa_pin_hash)) {
      this.store.appendAuditLog({
        eventCategory: 'SECURITY_ALERT',
        eventAction: 'FAILED_ADMIN_STEP_UP_PIN',
        actorUserId: actor.sub,
        actorRole: actor.role,
        targetEntity: 'AUCTION_LOT',
        targetId: lotId,
        metadata: { reason: 'PIN Step-Up Admin salah saat mencoba membuka bid' },
        ipAddress
      });
      throw new AppError(401, 'INVALID_STEP_UP_PIN', 'PIN Otorisasi Step-Up Admin tidak valid.');
    }

    const lot = this.db.auction_lots.find((l) => l.id === lotId);
    if (!lot) throw new AppError(404, 'LOT_NOT_FOUND', 'Lot tidak ditemukan.');
    this._syncLotTimeClosure(lot);

    if (lot.status === 'BIDDING_OPEN') {
      throw new AppError(
        409,
        'LOT_STILL_OPEN',
        'Kotak penawaran terkunci selama waktu lelang masih berjalan. Tutup jendela penawaran terlebih dahulu sebelum membuka Bid Tertinggi.'
      );
    }

    const activeSealedBids = this.db.sealed_bids.filter(
      (b) => b.lot_id === lotId && b.is_latest_for_bidder === 1
    );

    const decryptedBids = activeSealedBids.map((b) => {
      const amount = decryptBidAmount(
        b.bid_amount_ciphertext,
        b.encryption_iv,
        b.encryption_auth_tag,
        lotId,
        b.bidder_user_id
      );
      const bidder = this.db.users.find((u) => u.id === b.bidder_user_id);
      const profile = this.db.bidder_profiles.find((p) => p.user_id === b.bidder_user_id);
      return {
        bid_id: b.id,
        bidder_user_id: b.bidder_user_id,
        bidder_name: bidder ? bidder.full_name : b.bidder_user_id,
        company_name: profile ? profile.company_name : null,
        bidder_category: profile ? profile.bidder_category : '-',
        unit_bid_amount: amount,
        estimated_total_amount:
          ['KG', 'TON', 'PCS'].includes(lot.pricing_uom)
            ? Math.round(amount * lot.estimated_qty)
            : amount,
        revision_no: b.revision_no,
        receipt_hash: b.bid_receipt_hash,
        client_ip: b.client_ip,
        submitted_at: b.server_received_at
      };
    });

    // Urutkan: Nominal Tertinggi DESC, jika seri (Tie-Breaker): Waktu Masuk Tercepat ASC
    decryptedBids.sort((a, b) => {
      if (b.unit_bid_amount !== a.unit_bid_amount) {
        return b.unit_bid_amount - a.unit_bid_amount;
      }
      return new Date(a.submitted_at).getTime() - new Date(b.submitted_at).getTime();
    });

    const rankedBids = decryptedBids.map((item, idx) => ({
      rank: idx + 1,
      ...item,
      is_tie_on_top:
        idx > 0 &&
        decryptedBids[0].unit_bid_amount === item.unit_bid_amount
    }));

    const highest = rankedBids.length > 0 ? rankedBids[0] : null;
    const meetsReserve = highest ? highest.unit_bid_amount >= lot.reserve_price_secret : false;

    // Deteksi Anti-Kolusi (MOD-06): IP sama antar bidder berbeda pada lot yang sama
    const ipMap = new Map();
    for (const rb of rankedBids) {
      if (!ipMap.has(rb.client_ip)) ipMap.set(rb.client_ip, []);
      ipMap.get(rb.client_ip).push(rb.bidder_name);
    }
    const duplicateIpAlerts = [];
    for (const [ip, names] of ipMap.entries()) {
      if (names.length > 1) {
        duplicateIpAlerts.push({ ip, bidders: names });
      }
    }

    const openedAt = new Date().toISOString();
    let ceremony = this.db.bid_opening_ceremonies.find((c) => c.lot_id === lotId);
    if (!ceremony) {
      ceremony = {
        id: generateId('open'),
        lot_id: lotId,
        opened_by_admin_id: actor.sub,
        opened_at: openedAt,
        total_valid_bids: rankedBids.length,
        highest_bid_id: highest ? highest.bid_id : null,
        highest_bid_amount: highest ? highest.unit_bid_amount : null,
        meets_reserve_price: meetsReserve ? 1 : 0,
        notes: String(payload.notes || 'Pembukaan resmi kotak penawaran terenkripsi oleh Admin Lelang')
      };
      this.db.bid_opening_ceremonies.push(ceremony);
    }
    if (lot.status === 'BIDDING_CLOSED') {
      lot.status = 'BIDS_OPENED';
    }

    const auditEntry = this.store.appendAuditLog({
      eventCategory: 'ADMIN_BID_OPENING',
      eventAction: 'REVEAL_SEALED_HIGHEST_BID',
      actorUserId: actor.sub,
      actorRole: actor.role,
      targetEntity: 'AUCTION_LOT',
      targetId: lotId,
      metadata: {
        lot_number: lot.lot_number,
        total_valid_bids: rankedBids.length,
        highest_bid_id: highest ? highest.bid_id : null,
        meets_reserve: meetsReserve,
        duplicate_ip_alerts: duplicateIpAlerts.length
      },
      ipAddress
    });

    return {
      lot_id: lot.id,
      lot_number: lot.lot_number,
      lot_title: lot.lot_title,
      pricing_uom: lot.pricing_uom,
      estimated_qty: lot.estimated_qty,
      floor_price: lot.floor_price,
      reserve_price_secret: lot.reserve_price_secret,
      status: lot.status,
      opened_by_admin: adminUser.full_name,
      opened_at: ceremony.opened_at,
      audit_log_id: auditEntry.id,
      audit_log_hash: auditEntry.current_log_hash,
      highest_bid: highest,
      meets_reserve_price: meetsReserve,
      anti_collusion_alerts: duplicateIpAlerts,
      ranked_bids: rankedBids
    };
  }

  decideLotWinnerByAdmin(actor, lotId, payload, ipAddress = '127.0.0.1') {
    this._requireRole(actor, ['AUCTION_ADMIN']);
    const lot = this.db.auction_lots.find((l) => l.id === lotId);
    if (!lot) throw new AppError(404, 'LOT_NOT_FOUND', 'Lot tidak ditemukan.');

    const ceremony = this.db.bid_opening_ceremonies.find((c) => c.lot_id === lotId);
    if (!ceremony) {
      throw new AppError(
        409,
        'BIDS_NOT_OPENED_YET',
        'Admin wajib membuka kotak penawaran (Open Highest Bid) terlebih dahulu sebelum menetapkan keputusan.'
      );
    }

    const action = payload.decision; // AWARD_WINNER | RE_AUCTION
    if (action === 'RE_AUCTION') {
      lot.status = 'RE_AUCTION';
      // Antrekan refund 100% deposit seluruh peserta lot
      for (const reg of this.db.lot_registrations.filter((r) => r.lot_id === lotId)) {
        if (reg.eligibility_status === 'ELIGIBLE') {
          reg.eligibility_status = 'REFUND_QUEUED';
        }
      }
      this.store.appendAuditLog({
        eventCategory: 'AWARD_DECISION',
        eventAction: 'DECLARE_RE_AUCTION',
        actorUserId: actor.sub,
        actorRole: actor.role,
        targetEntity: 'AUCTION_LOT',
        targetId: lotId,
        metadata: { reason: payload.notes || 'Di bawah harga limit / lelang ulang' },
        ipAddress
      });
      return { lot_status: lot.status, award: null };
    }

    if (action !== 'AWARD_WINNER') {
      throw new AppError(400, 'INVALID_DECISION', 'Keputusan harus AWARD_WINNER atau RE_AUCTION.');
    }
    if (!ceremony.highest_bid_id) {
      throw new AppError(400, 'NO_VALID_BIDS', 'Tidak ada penawaran valid pada lot ini.');
    }
    if (this.db.winner_awards.some((a) => a.lot_id === lotId)) {
      throw new AppError(409, 'ALREADY_AWARDED', 'Pemenang untuk lot ini sudah ditetapkan.');
    }

    const winBid = this.db.sealed_bids.find((b) => b.id === ceremony.highest_bid_id);
    const winAmount = decryptBidAmount(
      winBid.bid_amount_ciphertext,
      winBid.encryption_iv,
      winBid.encryption_auth_tag,
      lotId,
      winBid.bidder_user_id
    );

    const grossAmount = ['KG', 'TON', 'PCS'].includes(lot.pricing_uom)
      ? Math.round(winAmount * lot.estimated_qty)
      : winAmount;

    const winnerReg = this.db.lot_registrations.find(
      (r) => r.lot_id === lotId && r.bidder_user_id === winBid.bidder_user_id
    );
    const depositApplied = winnerReg ? winnerReg.deposit_paid : 0;
    if (winnerReg) {
      winnerReg.eligibility_status = 'APPLIED_TO_INVOICE';
    }

    // Seluruh peserta lain yang tidak menang otomatis masuk antrean REFUND_QUEUED
    for (const reg of this.db.lot_registrations.filter((r) => r.lot_id === lotId)) {
      if (reg.bidder_user_id !== winBid.bidder_user_id && reg.eligibility_status === 'ELIGIBLE') {
        reg.eligibility_status = 'REFUND_QUEUED';
      }
    }

    const award = {
      id: generateId('awd'),
      lot_id: lotId,
      winning_bid_id: winBid.id,
      winner_user_id: winBid.bidder_user_id,
      unit_win_price: winAmount,
      estimated_qty: lot.estimated_qty,
      actual_weighed_qty: ['KG', 'TON'].includes(lot.pricing_uom) ? null : lot.estimated_qty,
      gross_amount: grossAmount,
      deposit_applied: depositApplied,
      final_payable_amount: Math.max(0, grossAmount - depositApplied),
      settlement_status: 'WAITING_PAYMENT',
      bast_number: null,
      completed_at: null
    };

    lot.status = 'AWARDED';
    this.db.winner_awards.push(award);

    this.store.appendAuditLog({
      eventCategory: 'AWARD_DECISION',
      eventAction: 'AWARD_HIGHEST_BIDDER',
      actorUserId: actor.sub,
      actorRole: actor.role,
      targetEntity: 'AUCTION_LOT',
      targetId: lotId,
      metadata: {
        award_id: award.id,
        winner_user_id: award.winner_user_id,
        unit_win_price: award.unit_win_price
      },
      ipAddress
    });

    return { lot_status: lot.status, award };
  }

  // =========================================================================
  // MOD-05: PELUNASAN, TIMBANGAN JEMBATAN AKTUAL ROSOK, REFUND & BAST
  // =========================================================================

  listAwards(actor) {
    if (!actor) throw new AppError(401, 'AUTH_REQUIRED', 'Silakan login terlebih dahulu.');
    let awards = this.db.winner_awards;
    if (actor.user_type === 'EXTERNAL') {
      awards = awards.filter((a) => a.winner_user_id === actor.sub);
    } else if (['DEPT_USER', 'DEPT_APPROVER'].includes(actor.role)) {
      awards = awards.filter((a) => {
        const lot = this.db.auction_lots.find((l) => l.id === a.lot_id);
        return lot && lot.department_id === actor.department_id;
      });
    }

    return awards.map((a) => {
      const lot = this.db.auction_lots.find((l) => l.id === a.lot_id);
      const winner = this.db.users.find((u) => u.id === a.winner_user_id);
      const tickets = this.db.weighbridge_tickets.filter((t) => t.award_id === a.id);
      return {
        ...a,
        lot_number: lot ? lot.lot_number : a.lot_id,
        lot_title: lot ? lot.lot_title : '-',
        pricing_uom: lot ? lot.pricing_uom : 'LOT',
        item_class: lot ? lot.item_class : '-',
        winner_name: winner ? winner.full_name : a.winner_user_id,
        weighbridge_tickets: tickets
      };
    });
  }

  recordWeighbridgeTicket(actor, awardId, payload, ipAddress = '127.0.0.1') {
    this._requireRole(actor, ['DEPT_USER', 'DEPT_APPROVER', 'ASSET_OFFICER', 'AUCTION_ADMIN']);
    const award = this.db.winner_awards.find((a) => a.id === awardId);
    if (!award) throw new AppError(404, 'AWARD_NOT_FOUND', 'Data pemenang tidak ditemukan.');
    const lot = this.db.auction_lots.find((l) => l.id === award.lot_id);

    const tare = Number(payload.tare_weight_kg);
    const gross = Number(payload.gross_weight_kg);
    if (!Number.isFinite(tare) || !Number.isFinite(gross) || tare <= 0 || gross <= tare) {
      throw new AppError(
        400,
        'INVALID_WEIGHT',
        'Berat kotor (Gross) harus lebih besar dari berat kosong truk (Tare).'
      );
    }

    const netKg = Number((gross - tare).toFixed(2));
    const ticket = {
      id: generateId('wb'),
      award_id: awardId,
      vehicle_plate_no: String(payload.vehicle_plate_no || 'B 9000 SCR').trim(),
      tare_weight_kg: tare,
      gross_weight_kg: gross,
      net_weight_kg: netKg,
      recorded_by: actor.sub,
      recorded_at: new Date().toISOString()
    };
    this.db.weighbridge_tickets.push(ticket);

    // Akumulasi seluruh tiket timbangan pada award ini
    const totalNetKg = this.db.weighbridge_tickets
      .filter((t) => t.award_id === awardId)
      .reduce((acc, t) => acc + t.net_weight_kg, 0);

    const effectiveQty = lot.pricing_uom === 'TON' ? totalNetKg / 1000 : totalNetKg;
    award.actual_weighed_qty = Number(effectiveQty.toFixed(3));
    award.gross_amount = Math.round(award.actual_weighed_qty * award.unit_win_price);
    award.final_payable_amount = Math.max(0, award.gross_amount - award.deposit_applied);
    if (award.settlement_status === 'WAITING_PAYMENT') {
      award.settlement_status = 'WEIGHING_RECONCILED';
    }

    this.store.appendAuditLog({
      eventCategory: 'WEIGHBRIDGE',
      eventAction: 'RECORD_ACTUAL_SCRAP_WEIGHT',
      actorUserId: actor.sub,
      actorRole: actor.role,
      targetEntity: 'WINNER_AWARD',
      targetId: awardId,
      metadata: {
        ticket_id: ticket.id,
        net_weight_kg: netKg,
        total_actual_qty: award.actual_weighed_qty,
        recalculated_gross: award.gross_amount
      },
      ipAddress
    });

    return { award, ticket };
  }

  confirmAwardPayment(actor, awardId, ipAddress = '127.0.0.1') {
    this._requireRole(actor, ['FINANCE_OFFICER', 'AUCTION_ADMIN']);
    const award = this.db.winner_awards.find((a) => a.id === awardId);
    if (!award) throw new AppError(404, 'AWARD_NOT_FOUND', 'Data pemenang tidak ditemukan.');
    award.settlement_status = 'PAID_CLEARED';

    this.store.appendAuditLog({
      eventCategory: 'SETTLEMENT',
      eventAction: 'CONFIRM_FULL_PAYMENT',
      actorUserId: actor.sub,
      actorRole: actor.role,
      targetEntity: 'WINNER_AWARD',
      targetId: awardId,
      metadata: { final_payable_amount: award.final_payable_amount },
      ipAddress
    });
    return award;
  }

  processQueuedDepositRefunds(actor, ipAddress = '127.0.0.1') {
    this._requireRole(actor, ['FINANCE_OFFICER', 'AUCTION_ADMIN']);
    const queued = this.db.lot_registrations.filter((r) => r.eligibility_status === 'REFUND_QUEUED');
    const now = new Date().toISOString();
    for (const reg of queued) {
      reg.eligibility_status = 'REFUNDED';
      reg.verified_at = now;
    }
    this.store.appendAuditLog({
      eventCategory: 'DEPOSIT',
      eventAction: 'BATCH_REFUND_LOSING_BIDDERS',
      actorUserId: actor.sub,
      actorRole: actor.role,
      targetEntity: 'LOT_REGISTRATION',
      targetId: 'BATCH',
      metadata: { refunded_count: queued.length },
      ipAddress
    });
    return { refunded_count: queued.length };
  }

  completeBastHandover(actor, awardId, ipAddress = '127.0.0.1') {
    this._requireRole(actor, ['DEPT_USER', 'DEPT_APPROVER', 'ASSET_OFFICER', 'AUCTION_ADMIN']);
    const award = this.db.winner_awards.find((a) => a.id === awardId);
    if (!award) throw new AppError(404, 'AWARD_NOT_FOUND', 'Data pemenang tidak ditemukan.');
    if (award.settlement_status !== 'PAID_CLEARED') {
      throw new AppError(
        409,
        'PAYMENT_NOT_CLEARED',
        'Serah terima fisik (BAST) hanya dapat diterbitkan setelah pelunasan dikonfirmasi Finance (PAID_CLEARED).'
      );
    }

    const lot = this.db.auction_lots.find((l) => l.id === award.lot_id);
    const bastNo = `BAST/${lot.lot_number}/${new Date().getFullYear()}/${String(Date.now()).slice(-4)}`;
    const completedAt = new Date().toISOString();

    award.settlement_status = 'COMPLETED_BAST';
    award.bast_number = bastNo;
    award.completed_at = completedAt;
    lot.status = 'COMPLETED';

    // Tandai seluruh aset/item di dalam lot menjadi DISPOSED_SOLD (Hapus Buku Aset)
    for (const itemId of lot.item_ids || []) {
      const item = this.db.auction_items.find((i) => i.id === itemId);
      if (item) item.status = 'DISPOSED_SOLD';
    }

    this.store.appendAuditLog({
      eventCategory: 'HANDOVER_BAST',
      eventAction: 'COMPLETE_BAST_AND_ASSET_WRITEOFF',
      actorUserId: actor.sub,
      actorRole: actor.role,
      targetEntity: 'WINNER_AWARD',
      targetId: awardId,
      metadata: { bast_number: bastNo, lot_id: lot.id },
      ipAddress
    });

    return { award, lot_status: lot.status };
  }

  // =========================================================================
  // MOD-06: IMMUTABLE AUDIT TRAIL & PELAPORAN MANAJEMEN
  // =========================================================================

  getAuditReport(actor) {
    this._requireRole(actor, ['AUCTION_ADMIN']);
    const integrity = this.store.verifyAuditChainIntegrity();
    const logs = [...this.db.immutable_audit_logs].reverse().slice(0, 100);
    return {
      integrity,
      logs
    };
  }

  getExecutiveSummary(actor) {
    this._requireInternal(actor);
    const lots = this.db.auction_lots;
    const awards = this.db.winner_awards;

    const byDepartment = this.db.departments.map((dept) => {
      const deptLots = lots.filter((l) => l.department_id === dept.id);
      const deptLotIds = new Set(deptLots.map((l) => l.id));
      const deptAwards = awards.filter((a) => deptLotIds.has(a.lot_id));
      const totalRealized = deptAwards.reduce((acc, a) => acc + a.gross_amount, 0);
      return {
        department_code: dept.code,
        department_name: dept.name,
        total_lots: deptLots.length,
        awarded_or_completed_lots: deptAwards.length,
        total_realized_idr: totalRealized
      };
    });

    return {
      totals: {
        total_lots: lots.length,
        managed_asset_lots: lots.filter((l) => l.item_class === 'MANAGED_ASSET').length,
        scrap_rosok_lots: lots.filter((l) => l.item_class === 'SCRAP_ROSOK').length,
        active_bidding_lots: lots.filter((l) => l.status === 'BIDDING_OPEN').length,
        closed_waiting_admin_open: lots.filter((l) => l.status === 'BIDDING_CLOSED').length,
        total_gross_realization_idr: awards.reduce((acc, a) => acc + a.gross_amount, 0)
      },
      by_department: byDepartment
    };
  }

  // =========================================================================
  // INTERNAL HELPERS & ROLE GUARDS
  // =========================================================================

  _syncLotTimeClosure(lot) {
    if (lot.status === 'BIDDING_OPEN' && new Date(lot.bidding_close_at).getTime() <= Date.now()) {
      lot.status = 'BIDDING_CLOSED';
      this.store.persist();
    }
  }

  _requireInternal(actor) {
    if (!actor || actor.user_type !== 'INTERNAL') {
      throw new AppError(403, 'INTERNAL_ONLY', 'Akses khusus User Internal Perusahaan.');
    }
  }

  _requireRole(actor, allowedRoles) {
    if (!actor || !allowedRoles.includes(actor.role)) {
      throw new AppError(
        403,
        'FORBIDDEN_ROLE',
        `Akses ditolak. Membutuhkan hak akses: ${allowedRoles.join(' / ')}.`
      );
    }
  }

  _requireExternalVerifiedBidder(actor) {
    if (!actor || actor.user_type !== 'EXTERNAL') {
      throw new AppError(
        403,
        'EXTERNAL_BIDDER_ONLY',
        'Hanya Calon Pelelang Eksternal yang diizinkan mengikuti proses penawaran.'
      );
    }
    const user = this.db.users.find((u) => u.id === actor.sub);
    const profile = this.db.bidder_profiles.find((p) => p.user_id === actor.sub);
    if (!user || !profile || profile.kyc_status !== 'VERIFIED' || user.status !== 'ACTIVE') {
      throw new AppError(
        403,
        'KYC_NOT_VERIFIED',
        'Akun Calon Pelelang Anda belum terverifikasi KYC aktif oleh Admin Lelang.'
      );
    }
    return { user, profile };
  }
}

module.exports = {
  AuctionService,
  AppError
};
