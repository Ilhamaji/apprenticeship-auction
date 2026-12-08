'use strict';

/**
 * Single Source of Truth — Role-Based Access Control (RBAC) Matrix v2.1
 * Platform Lelang Write-Off Deadstock 2026, Asset Manajemen & Barang Rosok
 *
 * Panduan Developer:
 * 1. Gunakan PERMISSIONS.<key> saat menambah endpoint / guard baru di auctionService.js.
 * 2. Endpoint GET /api/v1/rbac/matrix mengekspos peta lengkap role, scope, permissions,
 *    dan hard_denies agar Frontend SPA dan Tim Development selalu sinkron.
 */

const PERMISSIONS = {
  // Domain Auth & Onboarding
  AUTH_GOOGLE_OAUTH: 'auth:google_oauth',
  AUTH_VERIFY_EMAIL: 'auth:verify_email',
  AUTH_VERIFY_WHATSAPP: 'auth:verify_whatsapp',

  // Domain Tata Kelola Vendor & KYC
  VENDOR_READ_DIRECTORY: 'vendor:read_directory',
  VENDOR_VERIFY_KYC: 'vendor:verify_kyc',
  VENDOR_SCORE: 'vendor:score',
  VENDOR_BLACKLIST: 'vendor:blacklist',

  // Domain Inventaris, Write-Off Deadstock & Lot
  INVENTORY_READ: 'inventory:read',
  INVENTORY_CREATE_DISPOSAL: 'inventory:create_disposal',
  INVENTORY_APPROVE_DEPT: 'inventory:approve_dept',
  INVENTORY_VERIFY_ASSET: 'inventory:verify_asset',
  INVENTORY_CREATE_LOT: 'inventory:create_lot',

  // Domain LOA DocApproval
  LOA_READ: 'loa:read',
  LOA_CREATE: 'loa:create',
  LOA_ACT_MANAGER: 'loa:act_manager',
  LOA_ACT_GM: 'loa:act_gm',
  LOA_ACT_DIRECTOR: 'loa:act_director',

  // Domain Survei Lokasi GA
  SURVEY_BOOK: 'survey:book',
  SURVEY_MANAGE_GA: 'survey:manage_ga',

  // Domain Deposit & Bidding (Zero-Knowledge)
  DEPOSIT_SUBMIT: 'deposit:submit',
  DEPOSIT_VERIFY_FINANCE: 'deposit:verify_finance',
  DEPOSIT_REFUND_FINANCE: 'deposit:refund_finance',
  BID_SUBMIT_ENCRYPTED: 'bid:submit_encrypted',
  BID_CLOSE_LOT: 'bid:close_lot',
  BID_OPEN_JOINT_CEREMONY: 'bid:open_joint_ceremony',
  BID_DECIDE_WINNER: 'bid:decide_winner',

  // Domain Penyelesaian, Timbangan & Dokumen
  SETTLEMENT_READ: 'settlement:read',
  SETTLEMENT_WEIGHBRIDGE: 'settlement:weighbridge',
  SETTLEMENT_CONFIRM_PAYMENT: 'settlement:confirm_payment',
  SETTLEMENT_COMPLETE_BAST: 'settlement:complete_bast',
  SETTLEMENT_ISSUE_SURAT_JALAN: 'settlement:issue_surat_jalan',
  SETTLEMENT_MARK_DEFAULT: 'settlement:mark_default',
  DOC_PRINT_OFFICIAL: 'doc:print_official',

  // Domain Audit Trail & Laporan
  AUDIT_READ_IP_CHAIN: 'audit:read_ip_chain',
  REPORT_READ_MULTI_ENTITY: 'report:read_multi_entity'
};

const ROLE_DEFINITIONS = {
  AUCTION_ADMIN: {
    code: 'AUCTION_ADMIN',
    label: 'Admin & IT Security (Ketua Panitia)',
    user_type: 'INTERNAL',
    scope: 'GLOBAL',
    description:
      'Mengelola sesi lelang, KYC, blacklist, penutupan sesi, dan otorisasi Step-Up PIN untuk Pembukaan Harga Bersama.',
    permissions: [
      PERMISSIONS.VENDOR_READ_DIRECTORY,
      PERMISSIONS.VENDOR_VERIFY_KYC,
      PERMISSIONS.VENDOR_SCORE,
      PERMISSIONS.VENDOR_BLACKLIST,
      PERMISSIONS.INVENTORY_READ,
      PERMISSIONS.INVENTORY_CREATE_DISPOSAL,
      PERMISSIONS.INVENTORY_APPROVE_DEPT,
      PERMISSIONS.INVENTORY_VERIFY_ASSET,
      PERMISSIONS.INVENTORY_CREATE_LOT,
      PERMISSIONS.LOA_READ,
      PERMISSIONS.LOA_CREATE,
      PERMISSIONS.LOA_ACT_MANAGER,
      PERMISSIONS.LOA_ACT_GM,
      PERMISSIONS.LOA_ACT_DIRECTOR,
      PERMISSIONS.SURVEY_MANAGE_GA,
      PERMISSIONS.DEPOSIT_VERIFY_FINANCE,
      PERMISSIONS.DEPOSIT_REFUND_FINANCE,
      PERMISSIONS.BID_CLOSE_LOT,
      PERMISSIONS.BID_OPEN_JOINT_CEREMONY,
      PERMISSIONS.BID_DECIDE_WINNER,
      PERMISSIONS.SETTLEMENT_READ,
      PERMISSIONS.SETTLEMENT_WEIGHBRIDGE,
      PERMISSIONS.SETTLEMENT_CONFIRM_PAYMENT,
      PERMISSIONS.SETTLEMENT_COMPLETE_BAST,
      PERMISSIONS.SETTLEMENT_ISSUE_SURAT_JALAN,
      PERMISSIONS.SETTLEMENT_MARK_DEFAULT,
      PERMISSIONS.DOC_PRINT_OFFICIAL,
      PERMISSIONS.AUDIT_READ_IP_CHAIN,
      PERMISSIONS.REPORT_READ_MULTI_ENTITY
    ],
    hard_denies: [
      'Dilarang memasang penawaran (bid) eksternal.',
      'Dilarang mendekripsi/melihat nilai bid saat status lot masih BIDDING_OPEN (Zero-Knowledge Lock).'
    ]
  },

  SCM_COORDINATOR: {
    code: 'SCM_COORDINATOR',
    label: 'Inbound Logistic JM (SCM Koordinator)',
    user_type: 'INTERNAL',
    scope: 'GLOBAL',
    description:
      'Koordinator eksekusi Write-Off Deadstock 2026: sortir stok riil, kalkulator berat buku, CSR, rakit lot, HPS/LOA, & scoring vendor.',
    permissions: [
      PERMISSIONS.VENDOR_READ_DIRECTORY,
      PERMISSIONS.VENDOR_VERIFY_KYC,
      PERMISSIONS.VENDOR_SCORE,
      PERMISSIONS.VENDOR_BLACKLIST,
      PERMISSIONS.INVENTORY_READ,
      PERMISSIONS.INVENTORY_CREATE_DISPOSAL,
      PERMISSIONS.INVENTORY_APPROVE_DEPT,
      PERMISSIONS.INVENTORY_VERIFY_ASSET,
      PERMISSIONS.INVENTORY_CREATE_LOT,
      PERMISSIONS.LOA_READ,
      PERMISSIONS.LOA_CREATE,
      PERMISSIONS.SURVEY_MANAGE_GA,
      PERMISSIONS.SETTLEMENT_READ,
      PERMISSIONS.SETTLEMENT_WEIGHBRIDGE,
      PERMISSIONS.SETTLEMENT_COMPLETE_BAST,
      PERMISSIONS.SETTLEMENT_ISSUE_SURAT_JALAN,
      PERMISSIONS.SETTLEMENT_MARK_DEFAULT,
      PERMISSIONS.DOC_PRINT_OFFICIAL,
      PERMISSIONS.AUDIT_READ_IP_CHAIN,
      PERMISSIONS.REPORT_READ_MULTI_ENTITY
    ],
    hard_denies: [
      'Dilarang membuka kotak bid terenkripsi (hanya hadir sebagai saksi Pembukaan Bersama).',
      'Dilarang memasang penawaran lelang.'
    ]
  },

  GA_OFFICER: {
    code: 'GA_OFFICER',
    label: 'General Affairs (GA Survei & Timbangan)',
    user_type: 'INTERNAL',
    scope: 'ENTITY',
    description:
      'Konfirmasi & pendampingan booking survei lokasi, kontrol jembatan timbang, penerbitan BAST & Surat Jalan keluar barang.',
    permissions: [
      PERMISSIONS.VENDOR_READ_DIRECTORY,
      PERMISSIONS.VENDOR_SCORE,
      PERMISSIONS.INVENTORY_READ,
      PERMISSIONS.INVENTORY_CREATE_DISPOSAL,
      PERMISSIONS.LOA_READ,
      PERMISSIONS.SURVEY_MANAGE_GA,
      PERMISSIONS.SETTLEMENT_READ,
      PERMISSIONS.SETTLEMENT_WEIGHBRIDGE,
      PERMISSIONS.SETTLEMENT_COMPLETE_BAST,
      PERMISSIONS.SETTLEMENT_ISSUE_SURAT_JALAN,
      PERMISSIONS.DOC_PRINT_OFFICIAL,
      PERMISSIONS.REPORT_READ_MULTI_ENTITY
    ],
    hard_denies: [
      'Dilarang membuka kotak bid terenkripsi maupun mengubah HPS/LOA.'
    ]
  },

  FINANCE_OFFICER: {
    code: 'FINANCE_OFFICER',
    label: 'Finance & Accounting',
    user_type: 'INTERNAL',
    scope: 'GLOBAL',
    description:
      'Verifikasi deposit peserta, rekap target sales value multi-entity, konfirmasi pelunasan, batch refund, & penindakan wanprestasi.',
    permissions: [
      PERMISSIONS.VENDOR_READ_DIRECTORY,
      PERMISSIONS.VENDOR_SCORE,
      PERMISSIONS.VENDOR_BLACKLIST,
      PERMISSIONS.INVENTORY_READ,
      PERMISSIONS.LOA_READ,
      PERMISSIONS.LOA_CREATE,
      PERMISSIONS.DEPOSIT_VERIFY_FINANCE,
      PERMISSIONS.DEPOSIT_REFUND_FINANCE,
      PERMISSIONS.SETTLEMENT_READ,
      PERMISSIONS.SETTLEMENT_CONFIRM_PAYMENT,
      PERMISSIONS.SETTLEMENT_MARK_DEFAULT,
      PERMISSIONS.DOC_PRINT_OFFICIAL,
      PERMISSIONS.AUDIT_READ_IP_CHAIN,
      PERMISSIONS.REPORT_READ_MULTI_ENTITY
    ],
    hard_denies: [
      'Dilarang membuka kotak bid terenkripsi sebelum Pembukaan Harga Bersama.'
    ]
  },

  ASSET_OFFICER: {
    code: 'ASSET_OFFICER',
    label: 'Asset Management Officer',
    user_type: 'INTERNAL',
    scope: 'GLOBAL',
    description:
      'Verifikasi fisik aset tetap, validasi sertifikat Data-Wipe TI, dan perakitan Lot Lelang beserta harga pembuka.',
    permissions: [
      PERMISSIONS.INVENTORY_READ,
      PERMISSIONS.INVENTORY_CREATE_DISPOSAL,
      PERMISSIONS.INVENTORY_VERIFY_ASSET,
      PERMISSIONS.INVENTORY_CREATE_LOT,
      PERMISSIONS.LOA_READ,
      PERMISSIONS.LOA_CREATE,
      PERMISSIONS.SURVEY_MANAGE_GA,
      PERMISSIONS.SETTLEMENT_READ,
      PERMISSIONS.SETTLEMENT_WEIGHBRIDGE,
      PERMISSIONS.SETTLEMENT_COMPLETE_BAST,
      PERMISSIONS.SETTLEMENT_ISSUE_SURAT_JALAN,
      PERMISSIONS.DOC_PRINT_OFFICIAL,
      PERMISSIONS.REPORT_READ_MULTI_ENTITY
    ],
    hard_denies: [
      'Dilarang membuka kotak bid terenkripsi maupun menyetujui deposit keuangan.'
    ]
  },

  DEPT_USER: {
    code: 'DEPT_USER',
    label: 'PIC Departemen Internal',
    user_type: 'INTERNAL',
    scope: 'DEPARTMENT',
    description:
      'Mengajukan disposal aset/rosok departemennya, memantau status, dan mendampingi serah terima fisik.',
    permissions: [
      PERMISSIONS.INVENTORY_READ,
      PERMISSIONS.INVENTORY_CREATE_DISPOSAL,
      PERMISSIONS.LOA_READ,
      PERMISSIONS.SETTLEMENT_READ,
      PERMISSIONS.SETTLEMENT_WEIGHBRIDGE,
      PERMISSIONS.SETTLEMENT_COMPLETE_BAST,
      PERMISSIONS.SETTLEMENT_ISSUE_SURAT_JALAN,
      PERMISSIONS.DOC_PRINT_OFFICIAL,
      PERMISSIONS.REPORT_READ_MULTI_ENTITY
    ],
    hard_denies: [
      'Hanya mengakses data milik departemen sendiri (Isolasi Row-Level).',
      'Dilarang melihat nominal bid peserta lain & dilarang nge-bid.'
    ]
  },

  DEPT_APPROVER: {
    code: 'DEPT_APPROVER',
    label: 'Kepala Departemen Internal',
    user_type: 'INTERNAL',
    scope: 'DEPARTMENT',
    description:
      'Menyetujui pengajuan disposal aset/rosok di tingkat departemennya dan melihat laporan pelepasan departemen.',
    permissions: [
      PERMISSIONS.INVENTORY_READ,
      PERMISSIONS.INVENTORY_CREATE_DISPOSAL,
      PERMISSIONS.INVENTORY_APPROVE_DEPT,
      PERMISSIONS.LOA_READ,
      PERMISSIONS.LOA_CREATE,
      PERMISSIONS.SETTLEMENT_READ,
      PERMISSIONS.SETTLEMENT_WEIGHBRIDGE,
      PERMISSIONS.SETTLEMENT_COMPLETE_BAST,
      PERMISSIONS.SETTLEMENT_ISSUE_SURAT_JALAN,
      PERMISSIONS.DOC_PRINT_OFFICIAL,
      PERMISSIONS.REPORT_READ_MULTI_ENTITY
    ],
    hard_denies: [
      'Dilarang menyetujui aset lintas departemen dan dilarang membuka bid terenkripsi.'
    ]
  },

  LOA_MANAGER: {
    code: 'LOA_MANAGER',
    label: 'LOA Level 1 — Manager',
    user_type: 'INTERNAL',
    scope: 'GLOBAL',
    description: 'Pejabat persetujuan DocApproval tahap 1 (wajib untuk seluruh nilai & langkah awal HPS).',
    permissions: [
      PERMISSIONS.INVENTORY_READ,
      PERMISSIONS.LOA_READ,
      PERMISSIONS.LOA_ACT_MANAGER,
      PERMISSIONS.SETTLEMENT_READ,
      PERMISSIONS.REPORT_READ_MULTI_ENTITY
    ],
    hard_denies: ['Tidak dapat melompati ke persetujuan GM/Direksi maupun membuka kotak bid.']
  },

  LOA_GM: {
    code: 'LOA_GM',
    label: 'LOA Level 2 — General Manager (GM)',
    user_type: 'INTERNAL',
    scope: 'GLOBAL',
    description: 'Pejabat persetujuan DocApproval tahap 2 (nilai > Rp 50 Jt atau pengajuan HPS).',
    permissions: [
      PERMISSIONS.INVENTORY_READ,
      PERMISSIONS.LOA_READ,
      PERMISSIONS.LOA_ACT_GM,
      PERMISSIONS.SETTLEMENT_READ,
      PERMISSIONS.REPORT_READ_MULTI_ENTITY
    ],
    hard_denies: ['Hanya dapat menyetujui setelah tahap Manager selesai APPROVED.']
  },

  LOA_DIRECTOR: {
    code: 'LOA_DIRECTOR',
    label: 'LOA Level 3 — Direksi / Managing Director (MD)',
    user_type: 'INTERNAL',
    scope: 'GLOBAL',
    description: 'Pejabat persetujuan final DocApproval (> Rp 250 Jt & pengesahan HPS ke MD) serta peninjau Audit GCG.',
    permissions: [
      PERMISSIONS.INVENTORY_READ,
      PERMISSIONS.LOA_READ,
      PERMISSIONS.LOA_ACT_DIRECTOR,
      PERMISSIONS.SETTLEMENT_READ,
      PERMISSIONS.DOC_PRINT_OFFICIAL,
      PERMISSIONS.AUDIT_READ_IP_CHAIN,
      PERMISSIONS.REPORT_READ_MULTI_ENTITY
    ],
    hard_denies: ['Hanya menyetujui setelah tahap GM selesai APPROVED; tidak ikut bidding.']
  },

  BIDDER_CORPORATE: {
    code: 'BIDDER_CORPORATE',
    label: 'Buyer Badan Usaha (PT/CV/Pengepul Afval)',
    user_type: 'EXTERNAL',
    scope: 'SELF_ONLY',
    description:
      'Rekanan pembeli korporasi terverifikasi Google/Email + WhatsApp + KYC (mendukung izin Limbah B3 untuk lot khusus).',
    permissions: [
      PERMISSIONS.AUTH_VERIFY_EMAIL,
      PERMISSIONS.AUTH_VERIFY_WHATSAPP,
      PERMISSIONS.SURVEY_BOOK,
      PERMISSIONS.DEPOSIT_SUBMIT,
      PERMISSIONS.BID_SUBMIT_ENCRYPTED,
      PERMISSIONS.SETTLEMENT_READ,
      PERMISSIONS.DOC_PRINT_OFFICIAL
    ],
    hard_denies: [
      'Hanya dapat melihat penawaran pribadi (Zero-Leak Highest Bid).',
      'Wajib Email + WhatsApp + KYC terverifikasi sebelum setor deposit/bid.'
    ]
  },

  BIDDER_INDIVIDUAL: {
    code: 'BIDDER_INDIVIDUAL',
    label: 'Buyer Perorangan (Individu)',
    user_type: 'EXTERNAL',
    scope: 'SELF_ONLY',
    description: 'Pembeli perorangan untuk lot non-korporasi & non-B3 setelah terverifikasi Email + WhatsApp + KYC.',
    permissions: [
      PERMISSIONS.AUTH_VERIFY_EMAIL,
      PERMISSIONS.AUTH_VERIFY_WHATSAPP,
      PERMISSIONS.SURVEY_BOOK,
      PERMISSIONS.DEPOSIT_SUBMIT,
      PERMISSIONS.BID_SUBMIT_ENCRYPTED,
      PERMISSIONS.SETTLEMENT_READ,
      PERMISSIONS.DOC_PRINT_OFFICIAL
    ],
    hard_denies: [
      'Ditolak pada lot bertanda CORPORATE_ONLY atau Limbah B3.',
      'Tidak dapat melihat bid tertinggi peserta lain.'
    ]
  },

  SUPPLIER_CONTRACTOR: {
    code: 'SUPPLIER_CONTRACTOR',
    label: 'Supplier / Kontraktor (Tender Project Only)',
    user_type: 'EXTERNAL',
    scope: 'SELF_ONLY',
    description: 'Rekanan pengadaan barang/jasa tender project; hak akses terisolasi dari lelang penjualan aset/afval.',
    permissions: [
      PERMISSIONS.AUTH_VERIFY_EMAIL,
      PERMISSIONS.AUTH_VERIFY_WHATSAPP
    ],
    hard_denies: [
      'DIBLOKIR OTOMATIS (403 VENDOR_TYPE_NOT_BUYER) dari survei lelang jual, deposit, maupun submit bid penjualan aset/deadstock.'
    ]
  }
};

function getRolePermissions(role) {
  return ROLE_DEFINITIONS[role]?.permissions || [];
}

function hasPermission(actor, permission) {
  if (!actor || !actor.role) return false;
  return getRolePermissions(actor.role).includes(permission);
}

function getRbacMatrix() {
  return {
    version: '2.1',
    onboarding_requirements: [
      'Google OAuth 2.0 atau Registrasi Kredensial Lokal',
      'Verifikasi Email (OTP 6 Digit)',
      'Pengikatan & Verifikasi Nomor WhatsApp Aktif (Wajib)',
      'Verifikasi Dokumen KYC (KTP, NPWP, NIB, Rekening Bank)'
    ],
    permission_catalog: PERMISSIONS,
    roles: Object.values(ROLE_DEFINITIONS)
  };
}

module.exports = {
  PERMISSIONS,
  ROLE_DEFINITIONS,
  getRolePermissions,
  hasPermission,
  getRbacMatrix
};
