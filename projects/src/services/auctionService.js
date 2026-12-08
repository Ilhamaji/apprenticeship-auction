'use strict';

const {
  ITEM_TAXONOMY,
  LOA_TIERS,
  calculateBookWeightKg,
  findSubCategory
} = require('../constants/taxonomy');
const {
  PERMISSIONS,
  hasPermission,
  getRolePermissions,
  getRbacMatrix
} = require('../constants/rbac');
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
  // MOD-01: USER MANAGEMENT, OTENTIKASI, KYC, VENDOR SCORING & BLACKLIST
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
      auth_provider: user.auth_provider || 'LOCAL',
      email_verified: Boolean(user.email_verified),
      whatsapp_number: user.whatsapp_number || null,
      whatsapp_verified: Boolean(user.whatsapp_verified),
      onboarding_stage: user.onboarding_stage || 'ACTIVE',
      permissions: getRolePermissions(user.role),
      department: dept ? { id: dept.id, code: dept.code, name: dept.name } : null,
      bidder_profile: bidderProfile
    };
  }

  getRbacMatrix() {
    return getRbacMatrix();
  }

  _normalizeWhatsappNumber(rawInput) {
    const clean = String(rawInput || '').replace(/[\s\-()]/g, '');
    let normalized = clean;
    if (/^08\d{8,12}$/.test(clean)) {
      normalized = '+62' + clean.slice(1);
    } else if (/^628\d{8,12}$/.test(clean)) {
      normalized = '+' + clean;
    } else if (/^\+628\d{8,12}$/.test(clean)) {
      normalized = clean;
    } else {
      throw new AppError(
        400,
        'INVALID_WHATSAPP_NUMBER',
        'Nomor WhatsApp tidak valid. Gunakan nomor aktif Indonesia (cth: 081234567890 atau +6281234567890).'
      );
    }
    return normalized;
  }

  _generateSixDigitOtp() {
    return String(Math.floor(100000 + Math.random() * 900000));
  }

  loginWithGoogleOAuth(payload = {}, ipAddress = '127.0.0.1') {
    const email = String(payload.email || '').trim().toLowerCase();
    const googleSub = String(payload.google_sub || '').trim();
    if (!email || !email.includes('@')) {
      throw new AppError(400, 'INVALID_EMAIL', 'Akun Google harus memiliki alamat email yang valid.');
    }
    if (!googleSub) {
      throw new AppError(400, 'INVALID_GOOGLE_SUB', 'Token/Identitas Google OAuth (google_sub) wajib ada.');
    }

    let user = this.db.users.find(
      (u) => (u.google_sub && u.google_sub === googleSub) || u.email.toLowerCase() === email
    );

    const now = new Date().toISOString();
    let isNewUser = false;

    if (user) {
      if (user.status === 'SUSPENDED' || user.status === 'BLACKLISTED') {
        throw new AppError(403, 'ACCOUNT_BLOCKED', `Akun Anda berstatus ${user.status}.`);
      }
      user.google_sub = googleSub;
      if (!user.auth_provider) user.auth_provider = 'GOOGLE_OAUTH';
      if (!user.email_verified && !user.email_otp_code) {
        user.email_otp_code = this._generateSixDigitOtp();
      }
      this.store.appendAuditLog({
        eventCategory: 'AUTH',
        eventAction: 'GOOGLE_OAUTH_LOGIN',
        actorUserId: user.id,
        actorRole: user.role,
        targetEntity: 'USER',
        targetId: user.id,
        metadata: { email: user.email, google_sub: googleSub },
        ipAddress
      });
    } else {
      isNewUser = true;
      const vendorType = payload.vendor_type === 'SUPPLIER' ? 'SUPPLIER' : 'BUYER';
      const category =
        vendorType === 'SUPPLIER'
          ? 'CORPORATE'
          : payload.bidder_category === 'INDIVIDUAL'
            ? 'INDIVIDUAL'
            : 'CORPORATE';
      const role =
        vendorType === 'SUPPLIER'
          ? 'SUPPLIER_CONTRACTOR'
          : category === 'CORPORATE'
            ? 'BIDDER_CORPORATE'
            : 'BIDDER_INDIVIDUAL';

      const userId = generateId(vendorType === 'SUPPLIER' ? 'usr-sup' : 'usr-bid');
      const emailOtp = this._generateSixDigitOtp();
      const fullName = String(payload.full_name || email.split('@')[0]).trim();

      user = {
        id: userId,
        email,
        phone: '-',
        password_hash: hashSecret(generateId('oauth-pwd')),
        full_name: fullName,
        user_type: 'EXTERNAL',
        role,
        department_id: null,
        mfa_pin_hash: null,
        auth_provider: 'GOOGLE_OAUTH',
        google_sub: googleSub,
        email_verified: 0,
        email_verified_at: null,
        email_otp_code: emailOtp,
        whatsapp_number: null,
        whatsapp_verified: 0,
        whatsapp_verified_at: null,
        whatsapp_otp_code: null,
        onboarding_stage: 'GOOGLE_LINKED',
        status: 'PENDING_KYC',
        created_at: now
      };

      const profile = {
        user_id: userId,
        bidder_category: category,
        vendor_type: vendorType,
        identity_no: payload.identity_no ? String(payload.identity_no).trim() : 'PENDING_KYC_INPUT',
        npwp: payload.npwp ? String(payload.npwp).trim() : null,
        company_name: category === 'CORPORATE' ? String(payload.company_name || fullName).trim() : null,
        bank_name: payload.bank_name ? String(payload.bank_name).trim() : 'PENDING',
        bank_account_no: payload.bank_account_no ? String(payload.bank_account_no).trim() : 'PENDING',
        bank_account_holder: fullName,
        kyc_documents: { ktp_file: null, npwp_file: null, nib_file: null, bank_book_file: null },
        kyc_status: 'PENDING',
        has_b3_license: 0,
        b3_license_no: null,
        b3_license_valid_until: null,
        performance_score: 100,
        completed_transactions: 0,
        default_incidents: 0,
        blacklist_reason: null,
        blacklisted_at: null,
        blacklisted_by: null,
        verified_by: null,
        verified_at: null
      };

      this.db.users.push(user);
      this.db.bidder_profiles.push(profile);

      this.store.appendAuditLog({
        eventCategory: 'AUTH',
        eventAction: 'GOOGLE_OAUTH_REGISTER',
        actorUserId: userId,
        actorRole: role,
        targetEntity: 'USER',
        targetId: userId,
        metadata: { email, google_sub: googleSub, vendor_type: vendorType },
        ipAddress
      });
    }

    this.store.persist();
    const token = createSessionToken(user);
    return {
      token,
      is_new_user: isNewUser,
      demo_email_otp: user.email_verified ? null : user.email_otp_code,
      user: this.getPublicUserProfile(user.id)
    };
  }

  verifyEmailOtp(actor, payload = {}, ipAddress = '127.0.0.1') {
    if (!actor) throw new AppError(401, 'UNAUTHORIZED', 'Login terlebih dahulu.');
    const user = this.db.users.find((u) => u.id === actor.sub);
    if (!user) throw new AppError(404, 'USER_NOT_FOUND', 'User tidak ditemukan.');

    if (user.email_verified) {
      return { user: this.getPublicUserProfile(user.id) };
    }

    const code = String(payload.otp_code || '').trim();
    if (!code || code !== user.email_otp_code) {
      throw new AppError(400, 'INVALID_OTP', 'Kode OTP verifikasi email tidak cocok.');
    }

    user.email_verified = 1;
    user.email_verified_at = new Date().toISOString();
    user.email_otp_code = null;
    if (user.onboarding_stage === 'GOOGLE_LINKED') {
      user.onboarding_stage = 'EMAIL_VERIFIED';
    }

    this.store.appendAuditLog({
      eventCategory: 'AUTH',
      eventAction: 'EMAIL_VERIFIED',
      actorUserId: user.id,
      actorRole: user.role,
      targetEntity: 'USER',
      targetId: user.id,
      metadata: { email: user.email },
      ipAddress
    });

    return { user: this.getPublicUserProfile(user.id) };
  }

  requestWhatsappOtp(actor, payload = {}, ipAddress = '127.0.0.1') {
    if (!actor) throw new AppError(401, 'UNAUTHORIZED', 'Login terlebih dahulu.');
    const user = this.db.users.find((u) => u.id === actor.sub);
    if (!user) throw new AppError(404, 'USER_NOT_FOUND', 'User tidak ditemukan.');

    if (!user.email_verified) {
      throw new AppError(
        403,
        'EMAIL_NOT_VERIFIED',
        'Verifikasi alamat email Anda terlebih dahulu sebelum mendaftarkan nomor WhatsApp.'
      );
    }

    const normalizedWa = this._normalizeWhatsappNumber(payload.whatsapp_number);
    const otp = this._generateSixDigitOtp();
    user.whatsapp_number = normalizedWa;
    user.whatsapp_verified = 0;
    user.whatsapp_otp_code = otp;

    this.store.appendAuditLog({
      eventCategory: 'AUTH',
      eventAction: 'WHATSAPP_OTP_REQUESTED',
      actorUserId: user.id,
      actorRole: user.role,
      targetEntity: 'USER',
      targetId: user.id,
      metadata: { whatsapp_number: normalizedWa },
      ipAddress
    });

    return {
      whatsapp_number: normalizedWa,
      demo_whatsapp_otp: otp,
      message: `Kode OTP WhatsApp telah dikirim ke ${normalizedWa}.`
    };
  }

  verifyWhatsappOtp(actor, payload = {}, ipAddress = '127.0.0.1') {
    if (!actor) throw new AppError(401, 'UNAUTHORIZED', 'Login terlebih dahulu.');
    const user = this.db.users.find((u) => u.id === actor.sub);
    if (!user) throw new AppError(404, 'USER_NOT_FOUND', 'User tidak ditemukan.');

    if (!user.email_verified) {
      throw new AppError(403, 'EMAIL_NOT_VERIFIED', 'Verifikasi email wajib diselesaikan lebih dulu.');
    }

    const code = String(payload.otp_code || '').trim();
    if (!code || code !== user.whatsapp_otp_code) {
      throw new AppError(400, 'INVALID_OTP', 'Kode OTP WhatsApp tidak valid.');
    }

    user.whatsapp_verified = 1;
    user.whatsapp_verified_at = new Date().toISOString();
    user.whatsapp_otp_code = null;
    user.phone = user.whatsapp_number;

    const profile = this.db.bidder_profiles.find((p) => p.user_id === user.id);
    if (profile) {
      if (payload.identity_no) profile.identity_no = String(payload.identity_no).trim();
      if (payload.npwp) profile.npwp = String(payload.npwp).trim();
      if (payload.company_name) profile.company_name = String(payload.company_name).trim();
      if (payload.bank_name) profile.bank_name = String(payload.bank_name).trim();
      if (payload.bank_account_no) profile.bank_account_no = String(payload.bank_account_no).trim();
      user.onboarding_stage = profile.kyc_status === 'VERIFIED' ? 'ACTIVE' : 'WHATSAPP_VERIFIED';
    } else {
      user.onboarding_stage = 'WHATSAPP_VERIFIED';
    }

    this.store.appendAuditLog({
      eventCategory: 'AUTH',
      eventAction: 'WHATSAPP_VERIFIED',
      actorUserId: user.id,
      actorRole: user.role,
      targetEntity: 'USER',
      targetId: user.id,
      metadata: { whatsapp_number: user.whatsapp_number },
      ipAddress
    });

    return { user: this.getPublicUserProfile(user.id) };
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

    const vendorType = payload.vendor_type === 'SUPPLIER' ? 'SUPPLIER' : 'BUYER';
    const category =
      vendorType === 'SUPPLIER'
        ? 'CORPORATE'
        : payload.bidder_category === 'CORPORATE'
          ? 'CORPORATE'
          : 'INDIVIDUAL';

    const role =
      vendorType === 'SUPPLIER'
        ? 'SUPPLIER_CONTRACTOR'
        : category === 'CORPORATE'
          ? 'BIDDER_CORPORATE'
          : 'BIDDER_INDIVIDUAL';

    const userId = generateId(vendorType === 'SUPPLIER' ? 'usr-sup' : 'usr-bid');
    const now = new Date().toISOString();

    const docs = payload.kyc_documents || {};
    const kycDocuments = {
      ktp_file: docs.ktp_file || payload.ktp_file || 'ktp-uploaded.pdf',
      npwp_file: docs.npwp_file || payload.npwp_file || (payload.npwp ? 'npwp-uploaded.pdf' : null),
      nib_file: docs.nib_file || payload.nib_file || (category === 'CORPORATE' ? 'nib-uploaded.pdf' : null),
      bank_book_file: docs.bank_book_file || payload.bank_book_file || 'rekening-uploaded.pdf'
    };

    const rawWa = payload.whatsapp_number || payload.phone;
    const normalizedWa = rawWa && rawWa !== '-' ? this._normalizeWhatsappNumber(rawWa) : null;
    const requireOtp = payload.require_otp === true;

    const newUser = {
      id: userId,
      email,
      phone: normalizedWa || String(payload.phone || '-'),
      password_hash: hashSecret(payload.password),
      full_name: String(payload.full_name).trim(),
      user_type: 'EXTERNAL',
      role,
      department_id: null,
      mfa_pin_hash: null,
      auth_provider: 'LOCAL',
      google_sub: null,
      email_verified: requireOtp ? 0 : 1,
      email_verified_at: requireOtp ? null : now,
      email_otp_code: requireOtp ? this._generateSixDigitOtp() : null,
      whatsapp_number: normalizedWa,
      whatsapp_verified: normalizedWa && !requireOtp ? 1 : 0,
      whatsapp_verified_at: normalizedWa && !requireOtp ? now : null,
      whatsapp_otp_code: requireOtp ? this._generateSixDigitOtp() : null,
      onboarding_stage: requireOtp ? 'GOOGLE_LINKED' : normalizedWa ? 'ACTIVE' : 'EMAIL_VERIFIED',
      status: 'PENDING_KYC',
      created_at: now
    };

    const newProfile = {
      user_id: userId,
      bidder_category: category,
      vendor_type: vendorType,
      identity_no: String(payload.identity_no).trim(),
      npwp: payload.npwp ? String(payload.npwp).trim() : null,
      company_name: category === 'CORPORATE' ? String(payload.company_name || payload.full_name).trim() : null,
      bank_name: String(payload.bank_name).trim(),
      bank_account_no: String(payload.bank_account_no).trim(),
      bank_account_holder: String(payload.bank_account_holder || payload.full_name).trim(),
      kyc_documents: kycDocuments,
      kyc_status: 'PENDING',
      has_b3_license: 0,
      b3_license_no: payload.b3_license_no ? String(payload.b3_license_no).trim() : null,
      b3_license_valid_until: payload.b3_license_valid_until || null,
      performance_score: 100,
      completed_transactions: 0,
      default_incidents: 0,
      blacklist_reason: null,
      blacklisted_at: null,
      blacklisted_by: null,
      verified_by: null,
      verified_at: null
    };

    this.db.users.push(newUser);
    this.db.bidder_profiles.push(newProfile);

    this.store.appendAuditLog({
      eventCategory: 'USER_KYC',
      eventAction: 'REGISTER_EXTERNAL_PARTNER',
      actorUserId: userId,
      actorRole: role,
      targetEntity: 'USER',
      targetId: userId,
      metadata: {
        vendor_type: vendorType,
        category,
        email,
        requested_b3: Boolean(payload.b3_license_no),
        has_npwp: Boolean(newProfile.npwp)
      },
      ipAddress
    });

    const token = createSessionToken(newUser);
    return { token, user: this.getPublicUserProfile(userId) };
  }

  listBiddersForAdmin(actor) {
    this._requireRole(actor, ['AUCTION_ADMIN', 'SCM_COORDINATOR', 'FINANCE_OFFICER', 'GA_OFFICER']);
    return this.db.users
      .filter((u) => u.user_type === 'EXTERNAL')
      .map((u) => this.getPublicUserProfile(u.id));
  }

  verifyBidderKyc(actor, targetUserId, decisionPayload, ipAddress = '127.0.0.1') {
    this._requireRole(actor, ['AUCTION_ADMIN', 'SCM_COORDINATOR']);
    const user = this.db.users.find((u) => u.id === targetUserId && u.user_type === 'EXTERNAL');
    const profile = this.db.bidder_profiles.find((p) => p.user_id === targetUserId);
    if (!user || !profile) {
      throw new AppError(404, 'BIDDER_NOT_FOUND', 'Calon pelelang / rekanan tidak ditemukan.');
    }

    const decision = decisionPayload.kyc_status; // VERIFIED | REJECTED
    if (!['VERIFIED', 'REJECTED'].includes(decision)) {
      throw new AppError(400, 'INVALID_DECISION', 'Status KYC harus VERIFIED atau REJECTED.');
    }

    if (decisionPayload.vendor_type && ['BUYER', 'SUPPLIER'].includes(decisionPayload.vendor_type)) {
      profile.vendor_type = decisionPayload.vendor_type;
      user.role =
        profile.vendor_type === 'SUPPLIER'
          ? 'SUPPLIER_CONTRACTOR'
          : profile.bidder_category === 'CORPORATE'
            ? 'BIDDER_CORPORATE'
            : 'BIDDER_INDIVIDUAL';
    }

    profile.kyc_status = decision;
    user.status = decision === 'VERIFIED' ? 'ACTIVE' : 'PENDING_KYC';
    if (decision === 'VERIFIED' && user.email_verified && user.whatsapp_verified) {
      user.onboarding_stage = 'ACTIVE';
    }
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
      metadata: {
        kyc_status: decision,
        vendor_type: profile.vendor_type,
        has_b3_license: profile.has_b3_license
      },
      ipAddress
    });

    return this.getPublicUserProfile(targetUserId);
  }

  scoreVendor(actor, targetUserId, payload = {}, ipAddress = '127.0.0.1') {
    this._requireRole(actor, ['AUCTION_ADMIN', 'SCM_COORDINATOR', 'GA_OFFICER', 'FINANCE_OFFICER']);
    const user = this.db.users.find((u) => u.id === targetUserId && u.user_type === 'EXTERNAL');
    const profile = this.db.bidder_profiles.find((p) => p.user_id === targetUserId);
    if (!user || !profile) {
      throw new AppError(404, 'BIDDER_NOT_FOUND', 'Rekanan tidak ditemukan.');
    }

    const scoreVal = Math.trunc(Number(payload.score_value));
    if (!Number.isFinite(scoreVal) || scoreVal < 1 || scoreVal > 100) {
      throw new AppError(400, 'INVALID_SCORE', 'Nilai skor performa vendor harus antara 1 s/d 100.');
    }

    const entry = {
      id: generateId('vsc'),
      bidder_user_id: targetUserId,
      award_id: payload.award_id || null,
      score_value: scoreVal,
      notes: String(payload.notes || 'Evaluasi performa penyelesaian transaksi'),
      rated_by: actor.sub,
      created_at: new Date().toISOString()
    };

    if (!Array.isArray(this.db.vendor_scores)) {
      this.db.vendor_scores = [];
    }
    this.db.vendor_scores.push(entry);

    const history = this.db.vendor_scores.filter((s) => s.bidder_user_id === targetUserId);
    const avg = history.reduce((acc, s) => acc + s.score_value, 0) / history.length;
    profile.performance_score = Number(avg.toFixed(1));
    profile.completed_transactions = Number(profile.completed_transactions || 0) + 1;

    this.store.appendAuditLog({
      eventCategory: 'VENDOR_GOVERNANCE',
      eventAction: 'SCORE_VENDOR_PERFORMANCE',
      actorUserId: actor.sub,
      actorRole: actor.role,
      targetEntity: 'USER',
      targetId: targetUserId,
      metadata: { score_value: scoreVal, new_avg_score: profile.performance_score, award_id: entry.award_id },
      ipAddress
    });

    return { score_entry: entry, user: this.getPublicUserProfile(targetUserId) };
  }

  blacklistVendor(actor, targetUserId, payload = {}, ipAddress = '127.0.0.1') {
    this._requireRole(actor, ['AUCTION_ADMIN', 'SCM_COORDINATOR', 'FINANCE_OFFICER']);
    const user = this.db.users.find((u) => u.id === targetUserId && u.user_type === 'EXTERNAL');
    const profile = this.db.bidder_profiles.find((p) => p.user_id === targetUserId);
    if (!user || !profile) {
      throw new AppError(404, 'BIDDER_NOT_FOUND', 'Rekanan tidak ditemukan.');
    }

    const reason = String(payload.reason || 'Wanprestasi / pelanggaran tata tertib lelang').trim();
    user.status = 'BLACKLISTED';
    profile.blacklist_reason = reason;
    profile.blacklisted_at = new Date().toISOString();
    profile.blacklisted_by = actor.sub;

    this.store.appendAuditLog({
      eventCategory: 'VENDOR_GOVERNANCE',
      eventAction: 'BLACKLIST_VENDOR',
      actorUserId: actor.sub,
      actorRole: actor.role,
      targetEntity: 'USER',
      targetId: targetUserId,
      metadata: { reason },
      ipAddress
    });

    return this.getPublicUserProfile(targetUserId);
  }

  unblacklistVendor(actor, targetUserId, payload = {}, ipAddress = '127.0.0.1') {
    this._requireRole(actor, ['AUCTION_ADMIN', 'SCM_COORDINATOR']);
    const user = this.db.users.find((u) => u.id === targetUserId && u.user_type === 'EXTERNAL');
    const profile = this.db.bidder_profiles.find((p) => p.user_id === targetUserId);
    if (!user || !profile) {
      throw new AppError(404, 'BIDDER_NOT_FOUND', 'Rekanan tidak ditemukan.');
    }

    user.status = profile.kyc_status === 'VERIFIED' ? 'ACTIVE' : 'PENDING_KYC';
    profile.blacklist_reason = null;
    profile.blacklisted_at = null;
    profile.blacklisted_by = null;

    this.store.appendAuditLog({
      eventCategory: 'VENDOR_GOVERNANCE',
      eventAction: 'REHABILITATE_BLACKLISTED_VENDOR',
      actorUserId: actor.sub,
      actorRole: actor.role,
      targetEntity: 'USER',
      targetId: targetUserId,
      metadata: { notes: String(payload.reason || 'Pemulihan akun setelah pemenuhan kewajiban') },
      ipAddress
    });

    return this.getPublicUserProfile(targetUserId);
  }

  // =========================================================================
  // MOD-02: WRITE-OFF DEADSTOCK, KALKULATOR BERAT BUKU, ASSET & BARANG ROSOK
  // =========================================================================

  getTaxonomy() {
    return ITEM_TAXONOMY;
  }

  listEntities() {
    return this.db.entities || [];
  }

  calculateBookWeight(payload = {}) {
    try {
      return calculateBookWeightKg({
        lengthCm: payload.length_cm,
        widthCm: payload.width_cm,
        pages: payload.pages,
        paperGsm: payload.paper_gsm,
        coverGsm: payload.cover_gsm || 260,
        stockQty: payload.stock_qty
      });
    } catch (err) {
      throw new AppError(400, 'INVALID_BOOK_DIMENSIONS', err.message);
    }
  }

  listDisposalItems(actor) {
    this._requireInternal(actor);
    const items = this.db.auction_items.map((item) => {
      const req = this.db.disposal_requests.find((r) => r.id === item.disposal_request_id);
      const dept = req ? this.db.departments.find((d) => d.id === req.department_id) : null;
      const entity = (this.db.entities || []).find(
        (e) => e.id === (item.entity_id || (req && req.entity_id))
      );
      const subCat = findSubCategory(item.sub_category_code);
      return {
        ...item,
        sub_category_label: subCat ? subCat.label : item.sub_category_code,
        request_no: req ? req.request_no : '-',
        request_status: req ? req.status : '-',
        entity_id: entity ? entity.id : item.entity_id || 'ent-pt-c',
        entity_name: entity ? entity.name : '-',
        department_id: req ? req.department_id : null,
        department_name: dept ? dept.name : '-'
      };
    });

    if (['DEPT_USER', 'DEPT_APPROVER'].includes(actor.role)) {
      return items.filter((i) => i.department_id === actor.department_id);
    }
    return items;
  }

  createDisposalSubmission(actor, payload, ipAddress = '127.0.0.1') {
    this._requireRole(actor, [
      'DEPT_USER',
      'DEPT_APPROVER',
      'ASSET_OFFICER',
      'SCM_COORDINATOR',
      'GA_OFFICER',
      'AUCTION_ADMIN'
    ]);
    const subCat = findSubCategory(payload.sub_category_code);
    if (!subCat) {
      throw new AppError(400, 'INVALID_SUBCATEGORY', 'Kode sub-kategori aset/deadstock/rosok tidak dikenal.');
    }
    if (!payload.title || !payload.storage_location) {
      throw new AppError(400, 'MISSING_ITEM_FIELDS', 'Nama objek dan lokasi penyimpanan wajib diisi.');
    }

    let bookWeightCalc = null;
    let qty = Number(payload.quantity || 1);
    const specificAttrs = { ...(payload.specific_attributes || {}) };

    if (subCat.code === 'WDS-BOOK' && payload.book_weight_calc) {
      bookWeightCalc = this.calculateBookWeight(payload.book_weight_calc);
      qty = bookWeightCalc.total_weight_kg;
      specificAttrs.dimensi_cm = `${bookWeightCalc.length_cm} x ${bookWeightCalc.width_cm} cm`;
      specificAttrs.jumlah_halaman = `${bookWeightCalc.pages} Halaman`;
      specificAttrs.spek_kertas_gsm = `Isi ${bookWeightCalc.paper_gsm} GSM / Cover ${bookWeightCalc.cover_gsm} GSM`;
      specificAttrs.jumlah_stok_eks = `${bookWeightCalc.real_stock_qty.toLocaleString('id-ID')} Eksemplar${
        bookWeightCalc.stock_minus_zeroed ? ' (Stok minus dinolkan)' : ''
      }`;
      specificAttrs.berat_estimasi_kg = `${bookWeightCalc.total_weight_kg.toLocaleString('id-ID')} KG`;
    }

    const csrAllocation = ['NONE', 'CSR_SEBAGIAN', 'CSR_ALL'].includes(payload.csr_allocation)
      ? payload.csr_allocation
      : 'NONE';
    const auctionModel = payload.auction_model === 'MANDIRI' ? 'MANDIRI' : 'TERPUSAT';
    const entityId = payload.entity_id || 'ent-solo-hq';

    if (csrAllocation !== 'CSR_ALL' && (!Number.isFinite(qty) || qty <= 0)) {
      throw new AppError(400, 'INVALID_QUANTITY', 'Kuantitas/estimasi berat harus lebih dari 0.');
    }
    if (csrAllocation === 'CSR_ALL' && (!Number.isFinite(qty) || qty < 0)) {
      qty = 0;
    }

    const deptId = actor.department_id || payload.department_id || 'dept-scm';
    const now = new Date().toISOString();
    const reqId = generateId('req');
    const prefix = subCat.itemClass === 'WRITE_OFF_DEADSTOCK' ? 'WO-DSP-2026' : 'DSP-2026';
    const reqNo = `${prefix}-${String(this.db.disposal_requests.length + 1).padStart(3, '0')}`;

    const autoDeptApproved = [
      'DEPT_APPROVER',
      'ASSET_OFFICER',
      'SCM_COORDINATOR',
      'AUCTION_ADMIN'
    ].includes(actor.role);

    const newReq = {
      id: reqId,
      request_no: reqNo,
      entity_id: entityId,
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

    const mediaGallery = {
      photos: Array.isArray(payload.media_gallery?.photos)
        ? payload.media_gallery.photos
        : payload.photo_url
          ? [String(payload.photo_url)]
          : [],
      video_url: payload.media_gallery?.video_url || payload.video_url || null
    };

    const newItem = {
      id: itemId,
      disposal_request_id: reqId,
      entity_id: entityId,
      item_class: subCat.itemClass,
      sub_category_code: subCat.code,
      asset_tag:
        subCat.itemClass === 'MANAGED_ASSET'
          ? String(payload.asset_tag || `FA-${Date.now().toString().slice(-5)}`)
          : subCat.itemClass === 'WRITE_OFF_DEADSTOCK'
            ? String(payload.asset_tag || `WO-${Date.now().toString().slice(-5)}`)
            : null,
      title: String(payload.title).trim(),
      description: String(payload.description || payload.title).trim(),
      quantity: qty,
      uom: payload.uom || subCat.defaultUom,
      book_value_secret: Math.max(0, Math.trunc(Number(payload.book_value_secret || 0))),
      condition_grade: String(payload.condition_grade || 'As-Is Where-Is'),
      data_wipe_status: dataWipeStatus,
      requires_b3_license: subCat.requiresB3License || payload.requires_b3_license ? 1 : 0,
      auction_model: auctionModel,
      csr_allocation: csrAllocation,
      is_real_stock: payload.is_real_stock === false ? 0 : 1,
      book_weight_calc: bookWeightCalc,
      media_gallery: mediaGallery,
      specific_attributes: specificAttrs,
      storage_location: String(payload.storage_location).trim(),
      status: csrAllocation === 'CSR_ALL' ? 'CSR_ALLOCATED' : 'PENDING_APPROVAL'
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
      metadata: {
        request_no: reqNo,
        entity_id: entityId,
        item_class: newItem.item_class,
        sub_category: newItem.sub_category_code,
        auction_model: auctionModel,
        csr_allocation: csrAllocation
      },
      ipAddress
    });

    return { request: newReq, item: newItem };
  }

  approveDisposalByDept(actor, itemId, ipAddress = '127.0.0.1') {
    this._requireRole(actor, ['DEPT_APPROVER', 'SCM_COORDINATOR', 'AUCTION_ADMIN']);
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
    this._requireRole(actor, ['ASSET_OFFICER', 'SCM_COORDINATOR', 'AUCTION_ADMIN']);
    const item = this.db.auction_items.find((i) => i.id === itemId);
    if (!item) throw new AppError(404, 'ITEM_NOT_FOUND', 'Item tidak ditemukan.');
    const req = this.db.disposal_requests.find((r) => r.id === item.disposal_request_id);

    if (payload.data_wipe_status) {
      item.data_wipe_status = payload.data_wipe_status;
    }
    if (payload.book_value_secret !== undefined) {
      item.book_value_secret = Math.max(0, Math.trunc(Number(payload.book_value_secret)));
    }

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
    item.status = item.csr_allocation === 'CSR_ALL' ? 'CSR_ALLOCATED' : 'READY_FOR_LOT';

    this.store.appendAuditLog({
      eventCategory: 'INVENTORY',
      eventAction: 'ASSET_VERIFY_READY_FOR_LOT',
      actorUserId: actor.sub,
      actorRole: actor.role,
      targetEntity: 'AUCTION_ITEM',
      targetId: itemId,
      metadata: { data_wipe_status: item.data_wipe_status, status: item.status },
      ipAddress
    });
    return { request: req, item };
  }

  createLotFromItem(actor, payload, ipAddress = '127.0.0.1') {
    this._requireRole(actor, ['ASSET_OFFICER', 'SCM_COORDINATOR', 'AUCTION_ADMIN']);
    const item = this.db.auction_items.find((i) => i.id === payload.item_id);
    if (!item) throw new AppError(404, 'ITEM_NOT_FOUND', 'Item sumber tidak ditemukan.');
    if (item.csr_allocation === 'CSR_ALL' || item.status === 'CSR_ALLOCATED') {
      throw new AppError(
        400,
        'CSR_ALL_BLOCKED_FROM_AUCTION',
        'Item bertanda CSR_ALL dialokasikan penuh untuk CSR dan tidak boleh masuk ke Lot Lelang komersial.'
      );
    }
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
    const bidIncrement = Math.max(1, Math.trunc(Number(payload.bid_increment || 1)));
    if (floorPrice <= 0 || reservePrice <= 0 || depositAmount <= 0) {
      throw new AppError(400, 'INVALID_PRICING', 'Harga pembuka, harga limit, dan deposit harus > 0.');
    }

    const lotSeq = 100 + this.db.auction_lots.length + 1;
    const lotId = `lot-${lotSeq}`;
    const lotNumber =
      item.item_class === 'WRITE_OFF_DEADSTOCK' ? `WO-${lotSeq}` : `LOT-${lotSeq}`;
    const closeHours = Number(payload.duration_hours || 48);
    const closeAt = new Date(Date.now() + closeHours * 3600 * 1000).toISOString();

    const requiresB3 = item.requires_b3_license ? 1 : 0;
    const newLot = {
      id: lotId,
      session_id: this.db.auction_sessions[0].id,
      entity_id: payload.entity_id || item.entity_id || 'ent-solo-hq',
      lot_number: lotNumber,
      lot_title: String(payload.lot_title || item.title).trim(),
      description: item.description,
      item_class: item.item_class,
      sub_category_code: item.sub_category_code,
      item_ids: [item.id],
      department_id: req ? req.department_id : 'dept-scm',
      pricing_uom: payload.pricing_uom || item.uom,
      estimated_qty: item.quantity,
      floor_price: floorPrice,
      reserve_price_secret: reservePrice,
      bid_increment: bidIncrement,
      floor_price_visibility:
        payload.floor_price_visibility === 'HIDDEN_RESERVE_PRICE'
          ? 'HIDDEN_RESERVE_PRICE'
          : 'SHOW_FLOOR_PRICE',
      deposit_amount: depositAmount,
      eligible_bidder_type:
        requiresB3 || payload.eligible_bidder_type === 'CORPORATE_ONLY' ? 'CORPORATE_ONLY' : 'ALL',
      requires_b3_license: requiresB3,
      auction_model: payload.auction_model || item.auction_model || 'TERPUSAT',
      csr_allocation: item.csr_allocation || 'NONE',
      condition_status: item.condition_grade,
      book_weight_calc: item.book_weight_calc || null,
      media_gallery: item.media_gallery || { photos: [], video_url: null },
      hps_approval_id: payload.hps_approval_id || null,
      bid_revision_policy:
        payload.bid_revision_policy === 'SINGLE_FINAL_BID'
          ? 'SINGLE_FINAL_BID'
          : 'ALLOW_BLIND_SELF_INCREASE',
      auto_extend_enabled: payload.auto_extend_enabled === false ? false : true,
      auto_extend_window_sec: Math.max(30, Math.trunc(Number(payload.auto_extend_window_sec || 120))),
      auto_extend_duration_sec: Math.max(60, Math.trunc(Number(payload.auto_extend_duration_sec || 180))),
      auto_extend_count: 0,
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
      metadata: {
        lot_number: newLot.lot_number,
        entity_id: newLot.entity_id,
        auction_model: newLot.auction_model,
        item_id: item.id,
        bid_increment: bidIncrement,
        requires_b3: requiresB3
      },
      ipAddress
    });

    return this.sanitizeLotForViewer(newLot, actor);
  }

  // =========================================================================
  // MOD-02B: APPROVAL BERJENJANG LOA (MANAGER -> GM -> DIREKSI) & DOCAPPROVAL
  // =========================================================================

  _buildLoaSteps(docType, amountIdr) {
    const steps = [
      {
        role: LOA_TIERS.MANAGER.role,
        label: LOA_TIERS.MANAGER.label,
        status: 'PENDING',
        actor_user_id: null,
        actor_name: null,
        acted_at: null,
        notes: null
      }
    ];
    if (docType === 'HPS_PROPOSAL' || amountIdr > LOA_TIERS.MANAGER.maxLimitIdr) {
      steps.push({
        role: LOA_TIERS.GM.role,
        label: LOA_TIERS.GM.label,
        status: 'PENDING',
        actor_user_id: null,
        actor_name: null,
        acted_at: null,
        notes: null
      });
    }
    if (docType === 'HPS_PROPOSAL' || amountIdr > LOA_TIERS.GM.maxLimitIdr) {
      steps.push({
        role: LOA_TIERS.DIRECTOR.role,
        label: LOA_TIERS.DIRECTOR.label,
        status: 'PENDING',
        actor_user_id: null,
        actor_name: null,
        acted_at: null,
        notes: null
      });
    }
    return steps;
  }

  listDocApprovals(actor) {
    this._requireInternal(actor);
    return this.db.doc_approvals || [];
  }

  createDocApproval(actor, payload = {}, ipAddress = '127.0.0.1') {
    this._requireRole(actor, [
      'SCM_COORDINATOR',
      'ASSET_OFFICER',
      'FINANCE_OFFICER',
      'AUCTION_ADMIN',
      'DEPT_APPROVER'
    ]);
    const docType = ['HPS_PROPOSAL', 'AUCTION_TERMS', 'WINNER_AWARD_LOA'].includes(payload.doc_type)
      ? payload.doc_type
      : 'HPS_PROPOSAL';
    const amountIdr = Math.max(0, Math.trunc(Number(payload.amount_idr || 0)));
    if (!payload.title || !payload.target_id) {
      throw new AppError(400, 'MISSING_APPROVAL_FIELDS', 'Judul dokumen dan target lot/referensi wajib diisi.');
    }

    const id = generateId('apv');
    const refNo = `DOCAPV/LOA/2026/${String((this.db.doc_approvals || []).length + 1).padStart(3, '0')}`;
    const approval = {
      id,
      doc_approval_ref: refNo,
      doc_type: docType,
      target_entity: payload.target_entity || 'AUCTION_LOT',
      target_id: String(payload.target_id),
      title: String(payload.title).trim(),
      amount_idr: amountIdr,
      required_steps: this._buildLoaSteps(docType, amountIdr),
      current_step_index: 0,
      overall_status: 'PENDING',
      external_sync_status: 'SYNCED_DOCAPPROVAL',
      created_by: actor.sub,
      created_at: new Date().toISOString()
    };

    if (!Array.isArray(this.db.doc_approvals)) {
      this.db.doc_approvals = [];
    }
    this.db.doc_approvals.push(approval);

    const lot = this.db.auction_lots.find((l) => l.id === approval.target_id);
    if (lot && docType === 'HPS_PROPOSAL') {
      lot.hps_approval_id = id;
    }

    this.store.appendAuditLog({
      eventCategory: 'DOC_APPROVAL_LOA',
      eventAction: 'SUBMIT_LOA_APPROVAL',
      actorUserId: actor.sub,
      actorRole: actor.role,
      targetEntity: 'DOC_APPROVAL',
      targetId: id,
      metadata: {
        doc_approval_ref: refNo,
        doc_type: docType,
        amount_idr: amountIdr,
        steps_count: approval.required_steps.length
      },
      ipAddress
    });

    return approval;
  }

  actOnDocApproval(actor, approvalId, payload = {}, ipAddress = '127.0.0.1') {
    this._requireRole(actor, ['LOA_MANAGER', 'LOA_GM', 'LOA_DIRECTOR', 'AUCTION_ADMIN']);
    const approval = (this.db.doc_approvals || []).find((a) => a.id === approvalId);
    if (!approval) {
      throw new AppError(404, 'APPROVAL_NOT_FOUND', 'Dokumen approval LOA tidak ditemukan.');
    }
    if (approval.overall_status !== 'PENDING') {
      throw new AppError(409, 'APPROVAL_ALREADY_FINAL', `Dokumen approval sudah berstatus ${approval.overall_status}.`);
    }

    const step = approval.required_steps[approval.current_step_index];
    if (!step) {
      throw new AppError(409, 'NO_ACTIVE_STEP', 'Tidak ada tahap persetujuan yang aktif.');
    }

    if (actor.role !== step.role && actor.role !== 'AUCTION_ADMIN') {
      throw new AppError(
        403,
        'LOA_STEP_ROLE_MISMATCH',
        `Tahap saat ini menunggu persetujuan ${step.label} (${step.role}), bukan ${actor.role}.`
      );
    }

    const action = payload.action === 'REJECT' ? 'REJECT' : 'APPROVE';
    const actorUser = this.db.users.find((u) => u.id === actor.sub);
    step.status = action === 'APPROVE' ? 'APPROVED' : 'REJECTED';
    step.actor_user_id = actor.sub;
    step.actor_name = actorUser ? actorUser.full_name : actor.sub;
    step.acted_at = new Date().toISOString();
    step.notes = String(payload.notes || (action === 'APPROVE' ? 'Disetujui sesuai LOA' : 'Ditolak / perlu revisi'));

    if (action === 'REJECT') {
      approval.overall_status = 'REJECTED';
    } else if (approval.current_step_index + 1 >= approval.required_steps.length) {
      approval.overall_status = 'APPROVED';
    } else {
      approval.current_step_index += 1;
    }

    this.store.appendAuditLog({
      eventCategory: 'DOC_APPROVAL_LOA',
      eventAction: action === 'APPROVE' ? 'APPROVE_LOA_STEP' : 'REJECT_LOA_STEP',
      actorUserId: actor.sub,
      actorRole: actor.role,
      targetEntity: 'DOC_APPROVAL',
      targetId: approval.id,
      metadata: {
        doc_approval_ref: approval.doc_approval_ref,
        step_role: step.role,
        overall_status: approval.overall_status
      },
      ipAddress
    });

    return approval;
  }

  // =========================================================================
  // MOD-03: KATALOG PUBLIK (ZERO-KNOWLEDGE), SURVEI LOKASI GA & DEPOSIT
  // =========================================================================

  sanitizeLotForViewer(lot, viewer = null) {
    this._syncLotTimeClosure(lot);
    const subCat = findSubCategory(lot.sub_category_code);
    const dept = this.db.departments.find((d) => d.id === lot.department_id);
    const entity = (this.db.entities || []).find((e) => e.id === lot.entity_id);
    const hpsApproval = lot.hps_approval_id
      ? (this.db.doc_approvals || []).find((a) => a.id === lot.hps_approval_id) || null
      : null;

    const isAdmin = viewer && viewer.role === 'AUCTION_ADMIN';
    const isInternal = viewer && viewer.user_type === 'INTERNAL';
    const isExternalBidder = viewer && viewer.user_type === 'EXTERNAL';

    const classLabelMap = {
      WRITE_OFF_DEADSTOCK: 'Write-Off Deadstock',
      MANAGED_ASSET: 'Asset Manajemen',
      SCRAP_ROSOK: 'Barang Rosok (Scrap)'
    };

    const base = {
      id: lot.id,
      session_id: lot.session_id,
      entity_id: lot.entity_id || 'ent-pt-c',
      entity_code: entity ? entity.code : 'ENT',
      entity_name: entity ? entity.name : '-',
      entity_city: entity ? entity.city : '-',
      lot_number: lot.lot_number,
      lot_title: lot.lot_title,
      description: lot.description,
      item_class: lot.item_class,
      item_class_label: classLabelMap[lot.item_class] || lot.item_class,
      sub_category_code: lot.sub_category_code,
      sub_category_label: subCat ? subCat.label : lot.sub_category_code,
      department_code: dept ? dept.code : '-',
      department_name: dept ? dept.name : '-',
      pricing_uom: lot.pricing_uom,
      estimated_qty: lot.estimated_qty,
      floor_price_visibility: lot.floor_price_visibility,
      floor_price: lot.floor_price_visibility === 'SHOW_FLOOR_PRICE' || isInternal ? lot.floor_price : null,
      bid_increment: Number(lot.bid_increment || 1),
      deposit_amount: lot.deposit_amount,
      eligible_bidder_type: lot.eligible_bidder_type,
      requires_b3_license: Boolean(lot.requires_b3_license),
      auction_model: lot.auction_model || 'TERPUSAT',
      csr_allocation: lot.csr_allocation || 'NONE',
      condition_status: lot.condition_status || 'As-Is Where-Is',
      book_weight_calc: lot.book_weight_calc || null,
      media_gallery: lot.media_gallery || { photos: [], video_url: null },
      hps_approval_status: hpsApproval ? hpsApproval.overall_status : 'APPROVED',
      bid_revision_policy: lot.bid_revision_policy,
      auto_extend_enabled: lot.auto_extend_enabled !== false,
      auto_extend_window_sec: Number(lot.auto_extend_window_sec || 120),
      auto_extend_duration_sec: Number(lot.auto_extend_duration_sec || 180),
      auto_extend_count: Number(lot.auto_extend_count || 0),
      storage_location: lot.storage_location,
      specific_attributes: lot.specific_attributes || {},
      bidding_close_at: lot.bidding_close_at,
      status: lot.status,
      server_time: new Date().toISOString(),
      blind_bid_notice:
        'ZERO-KNOWLEDGE ENCRYPTED BIDDING (AES-256-GCM): Nominal penawaran tidak dapat dilihat oleh peserta lain maupun tim internal/admin hingga jadwal Pembukaan Harga Bersama.'
    };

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

    if (isInternal && !isAdmin) {
      if (
        ['ASSET_OFFICER', 'FINANCE_OFFICER', 'SCM_COORDINATOR', 'LOA_MANAGER', 'LOA_GM', 'LOA_DIRECTOR'].includes(
          viewer.role
        ) ||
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

    // ZERO-KNOWLEDGE: Selama BIDDING_OPEN, Admin sekalipun HANYA melihat jumlah peserta terenkripsi, BUKAN nominalnya!
    if (isAdmin) {
      const latestBidsCount = this.db.sealed_bids.filter(
        (b) => b.lot_id === lot.id && b.is_latest_for_bidder === 1
      ).length;
      const ceremony = this.db.bid_opening_ceremonies.find((c) => c.lot_id === lot.id) || null;
      const award = this.db.winner_awards.find((a) => a.lot_id === lot.id) || null;
      base.admin_meta = {
        reserve_price_secret: lot.reserve_price_secret,
        sealed_participants_count: latestBidsCount,
        encryption_status:
          lot.status === 'BIDDING_OPEN'
            ? 'ZERO_KNOWLEDGE_AES_256_GCM_LOCKED'
            : ceremony
              ? 'OPENED_JOINTLY'
              : 'CLOSED_READY_FOR_JOINT_OPENING',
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
    if (query.entity_id) {
      lots = lots.filter((l) => l.entity_id === query.entity_id);
    }
    if (query.auction_model) {
      lots = lots.filter((l) => l.auction_model === query.auction_model);
    }
    if (query.status) {
      lots = lots.filter((l) => l.status === query.status);
    }
    if (query.search) {
      const kw = String(query.search).trim().toLowerCase();
      lots = lots.filter(
        (l) =>
          l.lot_number.toLowerCase().includes(kw) ||
          l.lot_title.toLowerCase().includes(kw) ||
          l.storage_location.toLowerCase().includes(kw)
      );
    }
    return lots.map((lot) => this.sanitizeLotForViewer(lot, viewer));
  }

  getLotDetail(lotId, viewer = null) {
    const lot = this.db.auction_lots.find((l) => l.id === lotId);
    if (!lot) throw new AppError(404, 'LOT_NOT_FOUND', 'Lot lelang tidak ditemukan.');
    return this.sanitizeLotForViewer(lot, viewer);
  }

  bookAanwijzing(actor, lotId, payload = {}, ipAddress = '127.0.0.1') {
    const { user } = this._requireExternalVerifiedBidder(actor);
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
      visit_date: String(payload.visit_date || new Date(Date.now() + 24 * 3600 * 1000).toISOString().slice(0, 10)),
      visit_slot: String(payload.visit_slot || '09:00 - 11:00 WIB'),
      visitor_name: String(payload.visitor_name || user.full_name || 'Perwakilan Terdaftar'),
      visitor_phone: String(payload.visitor_phone || user.phone || '-'),
      notes: String(payload.notes || 'Permohonan jadwal survei fisik aset/deadstock sebelum lelang'),
      qr_pass_token: `PASS-${lot.lot_number}-${Date.now().toString(36).toUpperCase()}`,
      ga_status: 'SCHEDULED',
      confirmed_by_ga: null,
      confirmed_at: null,
      created_at: new Date().toISOString()
    };
    this.db.aanwijzing_bookings.push(booking);
    this.store.appendAuditLog({
      eventCategory: 'SURVEY_GA',
      eventAction: 'BOOK_LOCATION_SURVEY',
      actorUserId: actor.sub,
      actorRole: actor.role,
      targetEntity: 'AUCTION_LOT',
      targetId: lotId,
      metadata: {
        qr_pass_token: booking.qr_pass_token,
        visit_date: booking.visit_date,
        visit_slot: booking.visit_slot
      },
      ipAddress
    });
    return booking;
  }

  listSurveysForInternal(actor) {
    this._requireRole(actor, ['GA_OFFICER', 'SCM_COORDINATOR', 'AUCTION_ADMIN', 'ASSET_OFFICER']);
    return this.db.aanwijzing_bookings.map((bk) => {
      const lot = this.db.auction_lots.find((l) => l.id === bk.lot_id);
      const bidder = this.db.users.find((u) => u.id === bk.bidder_user_id);
      const entity = lot ? (this.db.entities || []).find((e) => e.id === lot.entity_id) : null;
      return {
        ...bk,
        lot_number: lot ? lot.lot_number : bk.lot_id,
        lot_title: lot ? lot.lot_title : '-',
        storage_location: lot ? lot.storage_location : '-',
        entity_name: entity ? entity.name : '-',
        bidder_name: bidder ? bidder.full_name : bk.bidder_user_id
      };
    });
  }

  updateSurveyStatus(actor, bookingId, payload = {}, ipAddress = '127.0.0.1') {
    this._requireRole(actor, ['GA_OFFICER', 'SCM_COORDINATOR', 'AUCTION_ADMIN']);
    const booking = this.db.aanwijzing_bookings.find((b) => b.id === bookingId);
    if (!booking) throw new AppError(404, 'SURVEY_NOT_FOUND', 'Jadwal survei lokasi tidak ditemukan.');

    const nextStatus = payload.ga_status;
    if (!['SCHEDULED', 'CONFIRMED_GA', 'ATTENDED', 'CANCELLED'].includes(nextStatus)) {
      throw new AppError(400, 'INVALID_SURVEY_STATUS', 'Status survei harus SCHEDULED / CONFIRMED_GA / ATTENDED / CANCELLED.');
    }

    booking.ga_status = nextStatus;
    booking.confirmed_by_ga = actor.sub;
    booking.confirmed_at = new Date().toISOString();
    if (payload.notes) booking.notes = String(payload.notes);

    this.store.appendAuditLog({
      eventCategory: 'SURVEY_GA',
      eventAction: 'GA_UPDATE_SURVEY_STATUS',
      actorUserId: actor.sub,
      actorRole: actor.role,
      targetEntity: 'AANWIJZING_BOOKING',
      targetId: bookingId,
      metadata: { ga_status: nextStatus, lot_id: booking.lot_id },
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
    this._requireRole(actor, ['FINANCE_OFFICER', 'AUCTION_ADMIN', 'SCM_COORDINATOR']);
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
  // MOD-04: ZERO-KNOWLEDGE LIVE ENCRYPTED BIDDING, AUTO-EXTEND & PEMBUKAAN BERSAMA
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

    const bidIncrement = Number(lot.bid_increment || 1);
    if (bidIncrement > 1 && bidAmount >= lot.floor_price) {
      const delta = bidAmount - lot.floor_price;
      if (delta % bidIncrement !== 0) {
        throw new AppError(
          400,
          'INVALID_BID_INCREMENT',
          `Nominal penawaran wajib mengikuti kelipatan Rp ${bidIncrement.toLocaleString('id-ID')} di atas harga pembuka (Rp ${lot.floor_price.toLocaleString('id-ID')}).`
        );
      }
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
      if (bidIncrement > 1 && (bidAmount - myPrevAmount) % bidIncrement !== 0) {
        throw new AppError(
          400,
          'INVALID_BID_INCREMENT',
          `Kenaikan penawaran wajib kelipatan Rp ${bidIncrement.toLocaleString('id-ID')}.`
        );
      }
      prevLatest.is_latest_for_bidder = 0;
      revisionNo = prevLatest.revision_no + 1;
    }

    // ENKRIPSI ZERO-KNOWLEDGE AES-256-GCM SEBELUM DISIMPAN
    const enc = encryptBidAmount(bidAmount, lotId, actor.sub);
    const nowMs = Date.now();
    const serverReceivedAt = new Date(nowMs).toISOString();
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

    // ANTI-SNIPING AUTO-EXTEND: Perpanjang waktu otomatis jika bid masuk di detik-detik terakhir
    let autoExtended = false;
    const closeMs = new Date(lot.bidding_close_at).getTime();
    const windowMs = Number(lot.auto_extend_window_sec || 120) * 1000;
    const extendMs = Number(lot.auto_extend_duration_sec || 180) * 1000;
    if (lot.auto_extend_enabled !== false && closeMs > nowMs && closeMs - nowMs <= windowMs) {
      lot.bidding_close_at = new Date(closeMs + extendMs).toISOString();
      lot.auto_extend_count = Number(lot.auto_extend_count || 0) + 1;
      autoExtended = true;
      this.store.appendAuditLog({
        eventCategory: 'AUCTION_LOT',
        eventAction: 'ANTI_SNIPING_AUTO_EXTEND',
        actorUserId: actor.sub,
        actorRole: actor.role,
        targetEntity: 'AUCTION_LOT',
        targetId: lotId,
        metadata: {
          extend_count: lot.auto_extend_count,
          added_seconds: Math.round(extendMs / 1000),
          new_bidding_close_at: lot.bidding_close_at
        },
        ipAddress
      });
    }

    // Audit log Zero-Knowledge: TIDAK pernah mencatat nominal penawaran dalam plaintext!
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
        receipt_hash: receiptHash,
        auto_extended: autoExtended
      },
      ipAddress
    });

    return {
      lot_id: lot.id,
      lot_number: lot.lot_number,
      pricing_uom: lot.pricing_uom,
      auto_extended: autoExtended,
      new_bidding_close_at: lot.bidding_close_at,
      auto_extend_count: Number(lot.auto_extend_count || 0),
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
        'Penawaran Anda terenkripsi Zero-Knowledge AES-256-GCM. Internal maupun Admin tidak dapat melihat nilai bid hingga jadwal Pembukaan Harga Bersama.'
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
   * PEMBUKAAN HARGA BERSAMA (ADMIN STEP-UP PIN + SAKSI LINTAS DEPT)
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
        'AKSES DITOLAK: Pembukaan nilai penawaran hanya dapat dilakukan melalui protokol Pembukaan Harga Bersama oleh Admin Lelang.'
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
        'Zero-Knowledge Lock Aktif: Nilai penawaran tidak dapat dilihat oleh siapa pun termasuk Admin selama status BIDDING_OPEN. Tutup sesi bidding terlebih dahulu.'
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
        performance_score: profile ? profile.performance_score : 100,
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

    decryptedBids.sort((a, b) => {
      if (b.unit_bid_amount !== a.unit_bid_amount) {
        return b.unit_bid_amount - a.unit_bid_amount;
      }
      return new Date(a.submitted_at).getTime() - new Date(b.submitted_at).getTime();
    });

    const rankedBids = decryptedBids.map((item, idx) => ({
      rank: idx + 1,
      ...item,
      is_tie_on_top: idx > 0 && decryptedBids[0].unit_bid_amount === item.unit_bid_amount
    }));

    const highest = rankedBids.length > 0 ? rankedBids[0] : null;
    const meetsReserve = highest ? highest.unit_bid_amount >= lot.reserve_price_secret : false;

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

    const witnesses =
      Array.isArray(payload.witnesses) && payload.witnesses.length > 0
        ? payload.witnesses
        : ['Inbound Logistic JM (SCM)', 'Finance', 'General Affairs (GA)'];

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
        witnesses,
        notes: String(payload.notes || 'Pembukaan Harga Bersama kotak penawaran terenkripsi')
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
        witnesses,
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
      witnesses: ceremony.witnesses,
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
        'Wajib membuka kotak penawaran (Pembukaan Harga Bersama) terlebih dahulu sebelum menetapkan keputusan.'
      );
    }

    const action = payload.decision; // AWARD_WINNER | RE_AUCTION
    if (action === 'RE_AUCTION') {
      lot.status = 'RE_AUCTION';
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

    for (const reg of this.db.lot_registrations.filter((r) => r.lot_id === lotId)) {
      if (reg.bidder_user_id !== winBid.bidder_user_id && reg.eligibility_status === 'ELIGIBLE') {
        reg.eligibility_status = 'REFUND_QUEUED';
      }
    }

    const spkNumber = `SPK/${lot.lot_number}/2026/${String(Date.now()).slice(-4)}`;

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
      spk_number: spkNumber,
      bast_number: null,
      surat_jalan_number: null,
      surat_jalan_issued_at: null,
      surat_jalan_vehicle_plate: null,
      surat_jalan_driver_name: null,
      default_reason: null,
      completed_at: null
    };

    lot.status = 'AWARDED';
    this.db.winner_awards.push(award);

    this.store.appendAuditLog({
      eventCategory: 'AWARD_DECISION',
      eventAction: 'AWARD_HIGHEST_BIDDER_AND_SPK',
      actorUserId: actor.sub,
      actorRole: actor.role,
      targetEntity: 'AUCTION_LOT',
      targetId: lotId,
      metadata: {
        award_id: award.id,
        spk_number: spkNumber,
        winner_user_id: award.winner_user_id,
        unit_win_price: award.unit_win_price
      },
      ipAddress
    });

    return { lot_status: lot.status, award };
  }

  // =========================================================================
  // MOD-05: PELUNASAN, TIMBANGAN GA, GENERATOR SPK / BAST / SURAT JALAN & WANPRESTASI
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
      const entity = lot ? (this.db.entities || []).find((e) => e.id === lot.entity_id) : null;
      const winner = this.db.users.find((u) => u.id === a.winner_user_id);
      const tickets = this.db.weighbridge_tickets.filter((t) => t.award_id === a.id);
      return {
        ...a,
        lot_number: lot ? lot.lot_number : a.lot_id,
        lot_title: lot ? lot.lot_title : '-',
        entity_name: entity ? entity.name : '-',
        storage_location: lot ? lot.storage_location : '-',
        pricing_uom: lot ? lot.pricing_uom : 'LOT',
        item_class: lot ? lot.item_class : '-',
        winner_name: winner ? winner.full_name : a.winner_user_id,
        weighbridge_tickets: tickets
      };
    });
  }

  recordWeighbridgeTicket(actor, awardId, payload, ipAddress = '127.0.0.1') {
    this._requireRole(actor, [
      'DEPT_USER',
      'DEPT_APPROVER',
      'ASSET_OFFICER',
      'GA_OFFICER',
      'SCM_COORDINATOR',
      'AUCTION_ADMIN'
    ]);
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
    this._requireRole(actor, [
      'DEPT_USER',
      'DEPT_APPROVER',
      'ASSET_OFFICER',
      'GA_OFFICER',
      'SCM_COORDINATOR',
      'AUCTION_ADMIN'
    ]);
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

  issueSuratJalan(actor, awardId, payload = {}, ipAddress = '127.0.0.1') {
    this._requireRole(actor, [
      'GA_OFFICER',
      'SCM_COORDINATOR',
      'DEPT_USER',
      'DEPT_APPROVER',
      'ASSET_OFFICER',
      'AUCTION_ADMIN'
    ]);
    const award = this.db.winner_awards.find((a) => a.id === awardId);
    if (!award) throw new AppError(404, 'AWARD_NOT_FOUND', 'Data pemenang tidak ditemukan.');
    if (!['PAID_CLEARED', 'COMPLETED_BAST'].includes(award.settlement_status)) {
      throw new AppError(
        409,
        'PAYMENT_REQUIRED_FOR_SURAT_JALAN',
        'Surat Jalan keluar barang hanya boleh terbit setelah pembayaran dikonfirmasi lunas (PAID_CLEARED).'
      );
    }

    const lot = this.db.auction_lots.find((l) => l.id === award.lot_id);
    const sjNo = `SJ/${lot.lot_number}/${new Date().getFullYear()}/${String(Date.now()).slice(-4)}`;
    award.surat_jalan_number = sjNo;
    award.surat_jalan_issued_at = new Date().toISOString();
    award.surat_jalan_vehicle_plate = String(payload.vehicle_plate_no || 'AD 9021 XY').trim();
    award.surat_jalan_driver_name = String(payload.driver_name || 'Pengemudi Resmi Pemenang').trim();

    this.store.appendAuditLog({
      eventCategory: 'DOCUMENT_GENERATOR',
      eventAction: 'ISSUE_SURAT_JALAN',
      actorUserId: actor.sub,
      actorRole: actor.role,
      targetEntity: 'WINNER_AWARD',
      targetId: awardId,
      metadata: {
        surat_jalan_number: sjNo,
        vehicle_plate_no: award.surat_jalan_vehicle_plate,
        driver_name: award.surat_jalan_driver_name
      },
      ipAddress
    });

    return award;
  }

  generateAwardDocument(actor, awardId, docType) {
    if (!actor) throw new AppError(401, 'AUTH_REQUIRED', 'Silakan login terlebih dahulu.');
    const award = this.db.winner_awards.find((a) => a.id === awardId);
    if (!award) throw new AppError(404, 'AWARD_NOT_FOUND', 'Data pemenang tidak ditemukan.');

    if (actor.user_type === 'EXTERNAL' && award.winner_user_id !== actor.sub) {
      throw new AppError(403, 'FORBIDDEN_DOC', 'Anda hanya dapat mengunduh dokumen lelang milik Anda sendiri.');
    }

    const cleanType = String(docType || '').toLowerCase();
    if (!['spk', 'bast', 'surat-jalan'].includes(cleanType)) {
      throw new AppError(400, 'INVALID_DOC_TYPE', 'Tipe dokumen harus spk, bast, atau surat-jalan.');
    }

    const lot = this.db.auction_lots.find((l) => l.id === award.lot_id);
    const entity = lot ? (this.db.entities || []).find((e) => e.id === lot.entity_id) : null;
    const winner = this.db.users.find((u) => u.id === award.winner_user_id);
    const profile = this.db.bidder_profiles.find((p) => p.user_id === award.winner_user_id);
    const tickets = this.db.weighbridge_tickets.filter((t) => t.award_id === award.id);

    let docNumber = award.spk_number;
    let docTitle = 'SURAT PENUNJUKAN PEMENANG (SPK)';
    if (cleanType === 'bast') {
      if (!award.bast_number) {
        throw new AppError(409, 'BAST_NOT_ISSUED', 'BAST belum diterbitkan untuk award ini.');
      }
      docNumber = award.bast_number;
      docTitle = 'BERITA ACARA SERAH TERIMA (BAST) BARANG LELANG';
    } else if (cleanType === 'surat-jalan') {
      if (!award.surat_jalan_number) {
        throw new AppError(409, 'SURAT_JALAN_NOT_ISSUED', 'Surat Jalan keluar barang belum diterbitkan.');
      }
      docNumber = award.surat_jalan_number;
      docTitle = 'SURAT JALAN PENGELUARAN BARANG LELANG (GATE PASS)';
    }

    const qtyText = `${award.actual_weighed_qty ?? award.estimated_qty} ${lot.pricing_uom}`;
    const printableHtml = `<!DOCTYPE html><html lang="id"><head><meta charset="utf-8"/><title>${docNumber}</title><style>body{font-family:Segoe UI,Arial,sans-serif;padding:32px;color:#0f172a}h1{font-size:18px;border-bottom:2px solid #097174;padding-bottom:8px;color:#097174}.meta{width:100%;border-collapse:collapse;margin:16px 0}.meta td{padding:6px 8px;border:1px solid #cbd5e1;font-size:13px}</style></head><body><h1>${docTitle}</h1><p><strong>Nomor Dokumen:</strong> ${docNumber}</p><table class="meta"><tr><td><strong>Lot / Judul</strong></td><td>${lot.lot_number} — ${lot.lot_title}</td></tr><tr><td><strong>Entity / Lokasi</strong></td><td>${entity ? entity.name : '-'} (${lot.storage_location})</td></tr><tr><td><strong>Pemenang</strong></td><td>${winner ? winner.full_name : award.winner_user_id} (${profile?.npwp || '-'})</td></tr><tr><td><strong>Kuantitas / Berat</strong></td><td>${qtyText}</td></tr><tr><td><strong>Harga Satuan</strong></td><td>Rp ${award.unit_win_price.toLocaleString('id-ID')} / ${lot.pricing_uom}</td></tr><tr><td><strong>Total Nilai Bruto</strong></td><td>Rp ${award.gross_amount.toLocaleString('id-ID')}</td></tr>${cleanType === 'surat-jalan' ? `<tr><td><strong>Armada / Pengemudi</strong></td><td>${award.surat_jalan_vehicle_plate || '-'} / ${award.surat_jalan_driver_name || '-'}</td></tr>` : ''}</table><p>Tiket Timbangan: ${tickets.length} tiket. Status Penyelesaian: ${award.settlement_status}.</p></body></html>`;

    return {
      doc_type: cleanType,
      doc_number: docNumber,
      doc_title: docTitle,
      lot_number: lot.lot_number,
      lot_title: lot.lot_title,
      entity_name: entity ? entity.name : '-',
      storage_location: lot.storage_location,
      winner_name: winner ? winner.full_name : award.winner_user_id,
      winner_npwp: profile ? profile.npwp : '-',
      quantity_text: qtyText,
      unit_win_price: award.unit_win_price,
      gross_amount: award.gross_amount,
      final_payable_amount: award.final_payable_amount,
      surat_jalan_vehicle_plate: award.surat_jalan_vehicle_plate,
      surat_jalan_driver_name: award.surat_jalan_driver_name,
      settlement_status: award.settlement_status,
      printable_html: printableHtml
    };
  }

  markAwardDefault(actor, awardId, payload = {}, ipAddress = '127.0.0.1') {
    this._requireRole(actor, ['AUCTION_ADMIN', 'FINANCE_OFFICER', 'SCM_COORDINATOR']);
    const award = this.db.winner_awards.find((a) => a.id === awardId);
    if (!award) throw new AppError(404, 'AWARD_NOT_FOUND', 'Data pemenang tidak ditemukan.');

    const reason = String(payload.reason || 'Wanprestasi gagal bayar / gagal angkut melewati tenggat').trim();
    award.settlement_status = 'DEFAULTED';
    award.default_reason = reason;

    const winnerReg = this.db.lot_registrations.find(
      (r) => r.lot_id === award.lot_id && r.bidder_user_id === award.winner_user_id
    );
    if (winnerReg) {
      winnerReg.eligibility_status = 'FORFEITED';
    }

    const user = this.db.users.find((u) => u.id === award.winner_user_id);
    const profile = this.db.bidder_profiles.find((p) => p.user_id === award.winner_user_id);
    if (profile) {
      profile.default_incidents = Number(profile.default_incidents || 0) + 1;
      profile.performance_score = Math.max(0, Number(profile.performance_score || 100) - 40);
    }

    if (payload.auto_blacklist !== false && user && profile) {
      user.status = 'BLACKLISTED';
      profile.blacklist_reason = `Wanprestasi Award ${award.id}: ${reason}`;
      profile.blacklisted_at = new Date().toISOString();
      profile.blacklisted_by = actor.sub;
    }

    this.store.appendAuditLog({
      eventCategory: 'VENDOR_GOVERNANCE',
      eventAction: 'MARK_AWARD_DEFAULT_AND_BLACKLIST',
      actorUserId: actor.sub,
      actorRole: actor.role,
      targetEntity: 'WINNER_AWARD',
      targetId: awardId,
      metadata: {
        winner_user_id: award.winner_user_id,
        reason,
        auto_blacklisted: payload.auto_blacklist !== false
      },
      ipAddress
    });

    return {
      award,
      winner_profile: this.getPublicUserProfile(award.winner_user_id)
    };
  }

  // =========================================================================
  // MOD-06: IMMUTABLE AUDIT TRAIL (IP ADDRESS) & PELAPORAN MULTI-ENTITY FINANCE
  // =========================================================================

  getAuditReport(actor) {
    this._requireRole(actor, ['AUCTION_ADMIN', 'LOA_DIRECTOR', 'FINANCE_OFFICER', 'SCM_COORDINATOR']);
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

    const byEntity = (this.db.entities || []).map((ent) => {
      const entLots = lots.filter((l) => l.entity_id === ent.id);
      const entLotIds = new Set(entLots.map((l) => l.id));
      const entAwards = awards.filter((a) => entLotIds.has(a.lot_id));
      const openLots = entLots.filter((l) => l.status === 'BIDDING_OPEN').length;
      const completedLots = entLots.filter((l) => ['AWARDED', 'COMPLETED'].includes(l.status)).length;
      const targetHpsValue = entLots.reduce((acc, l) => {
        const lotHpsTotal = ['KG', 'TON', 'PCS'].includes(l.pricing_uom)
          ? Math.round(Number(l.reserve_price_secret || 0) * Number(l.estimated_qty || 1))
          : Number(l.reserve_price_secret || 0);
        return acc + lotHpsTotal;
      }, 0);
      const realizedValue = entAwards.reduce((acc, a) => acc + a.gross_amount, 0);
      let progressStatus = 'BELUM_MULAI';
      if (entLots.length > 0 && completedLots === entLots.length) {
        progressStatus = 'SELESAI';
      } else if (entLots.length > 0) {
        progressStatus = 'BERJALAN';
      }

      return {
        entity_id: ent.id,
        entity_code: ent.code,
        entity_name: ent.name,
        city: ent.city,
        default_auction_model: ent.default_auction_model,
        total_lots: entLots.length,
        open_lots: openLots,
        completed_lots: completedLots,
        target_hps_value_idr: targetHpsValue,
        realized_value_idr: realizedValue,
        progress_status: progressStatus
      };
    });

    return {
      totals: {
        total_lots: lots.length,
        write_off_deadstock_lots: lots.filter((l) => l.item_class === 'WRITE_OFF_DEADSTOCK').length,
        managed_asset_lots: lots.filter((l) => l.item_class === 'MANAGED_ASSET').length,
        scrap_rosok_lots: lots.filter((l) => l.item_class === 'SCRAP_ROSOK').length,
        active_bidding_lots: lots.filter((l) => l.status === 'BIDDING_OPEN').length,
        closed_waiting_admin_open: lots.filter((l) => l.status === 'BIDDING_CLOSED').length,
        total_gross_realization_idr: awards.reduce((acc, a) => acc + a.gross_amount, 0)
      },
      by_department: byDepartment,
      by_entity: byEntity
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

  _requirePermission(actor, permission) {
    if (!hasPermission(actor, permission)) {
      throw new AppError(
        403,
        'FORBIDDEN_PERMISSION',
        `Akses ditolak oleh RBAC. Membutuhkan permission: ${permission}.`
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
    if (user && (user.status === 'BLACKLISTED' || user.status === 'SUSPENDED')) {
      throw new AppError(
        403,
        'ACCOUNT_BLACKLISTED',
        `Akun rekanan berstatus ${user.status}${profile?.blacklist_reason ? ` (${profile.blacklist_reason})` : ''}.`
      );
    }
    if (!user || !user.email_verified) {
      throw new AppError(
        403,
        'EMAIL_NOT_VERIFIED',
        'Email akun Anda belum terverifikasi. Selesaikan verifikasi Email OTP terlebih dahulu.'
      );
    }
    if (!user.whatsapp_verified || !user.whatsapp_number) {
      throw new AppError(
        403,
        'WHATSAPP_REQUIRED',
        'Nomor WhatsApp aktif wajib didaftarkan dan diverifikasi sebelum mengikuti lelang.'
      );
    }
    if (!profile || profile.kyc_status !== 'VERIFIED' || user.status !== 'ACTIVE') {
      throw new AppError(
        403,
        'KYC_NOT_VERIFIED',
        'Akun Calon Pelelang Anda belum terverifikasi KYC aktif oleh Admin Lelang.'
      );
    }
    if (profile.vendor_type !== 'BUYER') {
      throw new AppError(
        403,
        'VENDOR_TYPE_NOT_BUYER',
        'Akun bertipe Supplier/Kontraktor tidak dapat mengikuti lelang penjualan aset/afval; hanya akses tender project.'
      );
    }
    return { user, profile };
  }
}

module.exports = {
  AuctionService,
  AppError
};
