'use strict';

const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const {
  hashSecret,
  encryptBidAmount,
  computeBidReceiptHash,
  computeAuditChainHash
} = require('../security/cryptoVault');

const GENESIS_HASH = '0000000000000000000000000000000000000000000000000000000000000000';

function generateId(prefix) {
  return `${prefix}-${crypto.randomUUID().slice(0, 8)}`;
}

function buildInitialSeedData() {
  const now = new Date();
  const isoNow = now.toISOString();
  const futureClose = new Date(now.getTime() + 48 * 3600 * 1000).toISOString();
  const pastOpen = new Date(now.getTime() - 24 * 3600 * 1000).toISOString();
  const pastClose = new Date(now.getTime() - 1 * 3600 * 1000).toISOString();

  const departments = [
    { id: 'dept-it', code: 'DEPT-IT', name: 'Teknologi Informasi (IT)', cost_center: 'CC-101', is_active: 1 },
    { id: 'dept-prod', code: 'DEPT-PROD', name: 'Produksi & Pabrik', cost_center: 'CC-201', is_active: 1 },
    { id: 'dept-ga', code: 'DEPT-GA', name: 'General Affairs & Fleet', cost_center: 'CC-301', is_active: 1 },
    { id: 'dept-log', code: 'DEPT-LOG', name: 'Logistik & Gudang', cost_center: 'CC-401', is_active: 1 },
    { id: 'dept-fin', code: 'DEPT-FIN', name: 'Finance & Accounting', cost_center: 'CC-501', is_active: 1 }
  ];

  const internalPass = hashSecret('Internal123!');
  const adminPass = hashSecret('Admin123!');
  const adminPin = hashSecret('246810');
  const bidderPass = hashSecret('Bidder123!');

  const users = [
    {
      id: 'usr-admin-01',
      email: 'admin@lelang-corp.id',
      phone: '0811000001',
      password_hash: adminPass,
      full_name: 'Rendra Pratama (Ketua Panitia / Admin Lelang)',
      user_type: 'INTERNAL',
      role: 'AUCTION_ADMIN',
      department_id: 'dept-ga',
      mfa_pin_hash: adminPin,
      status: 'ACTIVE',
      created_at: isoNow
    },
    {
      id: 'usr-dept-it',
      email: 'staf.it@lelang-corp.id',
      phone: '0811000002',
      password_hash: internalPass,
      full_name: 'Dimas Aditya (PIC Aset Departemen IT)',
      user_type: 'INTERNAL',
      role: 'DEPT_USER',
      department_id: 'dept-it',
      mfa_pin_hash: null,
      status: 'ACTIVE',
      created_at: isoNow
    },
    {
      id: 'usr-head-prod',
      email: 'head.prod@lelang-corp.id',
      phone: '0811000003',
      password_hash: internalPass,
      full_name: 'Ir. Hendra Wijaya (Kepala Dept Produksi & Pabrik)',
      user_type: 'INTERNAL',
      role: 'DEPT_APPROVER',
      department_id: 'dept-prod',
      mfa_pin_hash: null,
      status: 'ACTIVE',
      created_at: isoNow
    },
    {
      id: 'usr-asset-01',
      email: 'asset@lelang-corp.id',
      phone: '0811000004',
      password_hash: internalPass,
      full_name: 'Siti Rahmawati (Asset Management Officer)',
      user_type: 'INTERNAL',
      role: 'ASSET_OFFICER',
      department_id: 'dept-ga',
      mfa_pin_hash: null,
      status: 'ACTIVE',
      created_at: isoNow
    },
    {
      id: 'usr-fin-01',
      email: 'finance@lelang-corp.id',
      phone: '0811000005',
      password_hash: internalPass,
      full_name: 'Arif Budiman (Finance & Deposit Verifier)',
      user_type: 'INTERNAL',
      role: 'FINANCE_OFFICER',
      department_id: 'dept-fin',
      mfa_pin_hash: null,
      status: 'ACTIVE',
      created_at: isoNow
    },
    {
      id: 'usr-bid-corp1',
      email: 'direktur@logamjaya.co.id',
      phone: '0812888801',
      password_hash: bidderPass,
      full_name: 'H. Surya Darma (PT Logam Jaya Abadi)',
      user_type: 'EXTERNAL',
      role: 'BIDDER_CORPORATE',
      department_id: null,
      mfa_pin_hash: null,
      status: 'ACTIVE',
      created_at: isoNow
    },
    {
      id: 'usr-bid-corp2',
      email: 'owner@majubersama.co.id',
      phone: '0812888802',
      password_hash: bidderPass,
      full_name: 'Antonius Halim (CV Maju Bersama Scrap)',
      user_type: 'EXTERNAL',
      role: 'BIDDER_CORPORATE',
      department_id: null,
      mfa_pin_hash: null,
      status: 'ACTIVE',
      created_at: isoNow
    },
    {
      id: 'usr-bid-ind1',
      email: 'budi.pelelang@gmail.com',
      phone: '0812888803',
      password_hash: bidderPass,
      full_name: 'Budi Santoso (Pelelang Perorangan)',
      user_type: 'EXTERNAL',
      role: 'BIDDER_INDIVIDUAL',
      department_id: null,
      mfa_pin_hash: null,
      status: 'ACTIVE',
      created_at: isoNow
    }
  ];

  const bidder_profiles = [
    {
      user_id: 'usr-bid-corp1',
      bidder_category: 'CORPORATE',
      identity_no: 'NIB-9120300451821',
      npwp: '01.345.678.9-412.000',
      company_name: 'PT Logam Jaya Abadi',
      bank_name: 'Bank Mandiri',
      bank_account_no: '1560098765432',
      bank_account_holder: 'PT Logam Jaya Abadi',
      kyc_status: 'VERIFIED',
      has_b3_license: 1,
      b3_license_no: 'SK-KLHK-B3-2025-8821',
      b3_license_valid_until: '2028-12-31',
      verified_by: 'usr-admin-01',
      verified_at: isoNow
    },
    {
      user_id: 'usr-bid-corp2',
      bidder_category: 'CORPORATE',
      identity_no: 'NIB-8120009912340',
      npwp: '02.998.112.4-405.000',
      company_name: 'CV Maju Bersama Scrap',
      bank_name: 'BCA',
      bank_account_no: '7310992817',
      bank_account_holder: 'CV Maju Bersama Scrap',
      kyc_status: 'VERIFIED',
      has_b3_license: 0,
      b3_license_no: null,
      b3_license_valid_until: null,
      verified_by: 'usr-admin-01',
      verified_at: isoNow
    },
    {
      user_id: 'usr-bid-ind1',
      bidder_category: 'INDIVIDUAL',
      identity_no: '3275011205880004',
      npwp: '44.122.901.2-432.000',
      company_name: null,
      bank_name: 'BRI',
      bank_account_no: '034101009988501',
      bank_account_holder: 'Budi Santoso',
      kyc_status: 'VERIFIED',
      has_b3_license: 0,
      b3_license_no: null,
      b3_license_valid_until: null,
      verified_by: 'usr-admin-01',
      verified_at: isoNow
    }
  ];

  const disposal_requests = [
    {
      id: 'req-001',
      request_no: 'DSP-2026-001',
      department_id: 'dept-ga',
      requested_by: 'usr-asset-01',
      approved_by_dept: 'usr-admin-01',
      verified_by_asset: 'usr-asset-01',
      status: 'APPROVED_READY',
      notes: 'Peremajaan kendaraan operasional kantor pusat',
      created_at: pastOpen
    },
    {
      id: 'req-002',
      request_no: 'DSP-2026-002',
      department_id: 'dept-prod',
      requested_by: 'usr-head-prod',
      approved_by_dept: 'usr-head-prod',
      verified_by_asset: 'usr-asset-01',
      status: 'APPROVED_READY',
      notes: 'Pelepasan barang rosok logam & limbah B3 terjadwal pabrik Cikarang',
      created_at: pastOpen
    },
    {
      id: 'req-003',
      request_no: 'DSP-2026-003',
      department_id: 'dept-it',
      requested_by: 'usr-dept-it',
      approved_by_dept: 'usr-admin-01',
      verified_by_asset: 'usr-asset-01',
      status: 'APPROVED_READY',
      notes: 'Disposal laptop eks-karyawan umur >5 tahun (telah lulus Blancco Data-Wipe)',
      created_at: pastOpen
    },
    {
      id: 'req-004',
      request_no: 'DSP-2026-004',
      department_id: 'dept-prod',
      requested_by: 'usr-head-prod',
      approved_by_dept: 'usr-head-prod',
      verified_by_asset: null,
      status: 'WAITING_ASSET_VERIFICATION',
      notes: 'Genset cadangan 150 KVA eks-gedung B siap diverifikasi Asset Officer',
      created_at: isoNow
    }
  ];

  const auction_items = [
    {
      id: 'itm-101',
      disposal_request_id: 'req-001',
      item_class: 'MANAGED_ASSET',
      sub_category_code: 'AST-VEH',
      asset_tag: 'FA-VEH-2019-014',
      title: 'Mobil Operasional Toyota Kijang Innova 2.0 G AT (2019)',
      description: 'Kondisi mesin hidup terawat, transmisi matic normal, AC dingin, BPKB & STNK lengkap pajak hidup.',
      quantity: 1,
      uom: 'UNIT',
      book_value_secret: 120000000,
      condition_grade: 'Layak Jalan - Grade B+',
      data_wipe_status: 'N_A',
      requires_b3_license: 0,
      specific_attributes: {
        nopol: 'B 1842 PQX',
        tahun: 2019,
        odometer_km: '118.400 KM',
        status_surat_bpkb_stnk: 'BPKB & STNK Asli Lengkap'
      },
      storage_location: 'Pool Kendaraan Head Office - Jakarta',
      status: 'ASSIGNED_TO_LOT'
    },
    {
      id: 'itm-102',
      disposal_request_id: 'req-002',
      item_class: 'SCRAP_ROSOK',
      sub_category_code: 'SCR-NFR',
      asset_tag: null,
      title: 'Barang Rosok Kabel & Kupasan Tembaga Eks-Panel Pabrik',
      description: 'Campuran potongan busbar & kabel tembaga eks-peremajaan panel distribusi line 1-3. Dijual satuan Rp/KG dengan penimbangan aktual jembatan timbang.',
      quantity: 1800,
      uom: 'KG',
      book_value_secret: 0,
      condition_grade: 'Scrap Tembaga Kemurnian ±85%',
      data_wipe_status: 'N_A',
      requires_b3_license: 0,
      specific_attributes: {
        jenis_logam: 'Tembaga (Copper Busbar & Peeled Cable)',
        kemurnian_kupasan: '±85% Tembaga, ±15% Isolator PVC',
        estimasi_berat_kg: '1.800 KG (±15%)'
      },
      storage_location: 'Gudang Scrap Pabrik Cikarang - Blok S2',
      status: 'ASSIGNED_TO_LOT'
    },
    {
      id: 'itm-103',
      disposal_request_id: 'req-003',
      item_class: 'MANAGED_ASSET',
      sub_category_code: 'AST-IT',
      asset_tag: 'FA-IT-BATCH-2020',
      title: 'Paket 12 Unit Laptop Bisnis Lenovo ThinkPad L14 & Dell Latitude',
      description: '10 unit nyala normal (baterai 60-75%), 2 unit minus LCD. Seluruh SSD telah di-sanitasi bersertifikat NIST 800-88.',
      quantity: 1,
      uom: 'LOT',
      book_value_secret: 18000000,
      condition_grade: 'Mixed Grade B/C (Data-Wiped)',
      data_wipe_status: 'WIPED_CERTIFIED',
      requires_b3_license: 0,
      specific_attributes: {
        spesifikasi_utama: 'Intel Core i5 Gen-10, RAM 8-16GB, SSD 256GB',
        serial_number_summary: '12 SN Terlampir di Berita Acara IT',
        sertifikat_data_wipe: 'CERT-WIPE-IT-2026-099'
      },
      storage_location: 'Ruang Staging IT Lt. 3 - Head Office',
      status: 'ASSIGNED_TO_LOT'
    },
    {
      id: 'itm-104',
      disposal_request_id: 'req-002',
      item_class: 'SCRAP_ROSOK',
      sub_category_code: 'SCR-B3',
      asset_tag: null,
      title: 'Barang Rosok Aki Bekas Forklift & Drum Oli Pelumas Bekas (Limbah B3)',
      description: 'Tumpukan aki timbal-asam bekas forklift & 8 drum oli hidrolik bekas. WAJIB memiliki Izin Resmi Pengumpul/Pemanfaat Limbah B3 KLHK.',
      quantity: 2400,
      uom: 'KG',
      book_value_secret: 0,
      condition_grade: 'Scrap B3 Terkemas Pallet & Drum Tertutup',
      data_wipe_status: 'N_A',
      requires_b3_license: 1,
      specific_attributes: {
        kode_limbah_b3: 'A102d (Aki Bekas) & B105d (Minya Pelumas Bekas)',
        jenis_izin_klhk_wajib: 'Izin Pengumpul / Pemanfaat Limbah B3 Aktif',
        kemasan_penyimpanan: 'TPS Limbah B3 Berizin Pabrik Cikarang'
      },
      storage_location: 'TPS Limbah B3 Pabrik Cikarang',
      status: 'ASSIGNED_TO_LOT'
    },
    {
      id: 'itm-105',
      disposal_request_id: 'req-002',
      item_class: 'SCRAP_ROSOK',
      sub_category_code: 'SCR-FER',
      asset_tag: null,
      title: 'Rosok Besi Konstruksi WF, Pipa Baja & Rak Gudang Rusak',
      description: 'Besi tua hasil bongkaran kanopi & rak heavy-duty rusak. Dijual per KG mengikuti hasil jembatan timbang.',
      quantity: 8500,
      uom: 'KG',
      book_value_secret: 0,
      condition_grade: 'Scrap Besi Tebal Campur',
      data_wipe_status: 'N_A',
      requires_b3_license: 0,
      specific_attributes: {
        estimasi_berat_kg: '8.500 KG',
        metode_timbang: 'Jembatan Timbang Pabrik (Gross - Tare)',
        tingkat_karat_campuran: 'Karat Permukaan Wajar, Non-Beton'
      },
      storage_location: 'Yard Terbuka Logistik Cikarang',
      status: 'ASSIGNED_TO_LOT'
    },
    {
      id: 'itm-106',
      disposal_request_id: 'req-004',
      item_class: 'MANAGED_ASSET',
      sub_category_code: 'AST-MCH',
      asset_tag: 'FA-MCH-2016-003',
      title: 'Genset Silent Perkins 150 KVA Eks-Gedung Produksi B',
      description: 'Mesin masih hidup perlu servis injektor, panel ATS termasuk. Pembongkaran dan crane ditanggung pemenang.',
      quantity: 1,
      uom: 'UNIT',
      book_value_secret: 65000000,
      condition_grade: 'Hidup Perlu Rekondisi Ringan',
      data_wipe_status: 'N_A',
      requires_b3_license: 0,
      specific_attributes: {
        kapasitas_daya: '150 KVA / 3 Phase',
        tahun_perolehan: 2016,
        kewajiban_bongkar_mandiri: 'Ya (Wajib APD & SIKA K3)'
      },
      storage_location: 'Power House Gedung B - Cikarang',
      status: 'PENDING_APPROVAL'
    }
  ];

  const auction_sessions = [
    {
      id: 'ses-2026-q4',
      session_code: 'AUC-2026-Q4',
      title: 'Lelang Terpadu Asset Manajemen & Barang Rosok Kuartal IV',
      description: 'Sesi lelang resmi dengan mekanisme Sealed/Blind Highest-Bid. Nilai tawaran tertinggi terenkripsi dan hanya dapat dibuka oleh Admin Lelang.',
      aanwijzing_schedule: 'Senin - Rabu, 09:00 - 15:00 WIB di Lokasi Gudang/Pool Masing-Masing Lot',
      bidding_open_at: pastOpen,
      bidding_close_at: futureClose,
      bid_revision_policy: 'ALLOW_BLIND_SELF_INCREASE',
      status: 'BIDDING_OPEN',
      created_by: 'usr-admin-01'
    }
  ];

  const auction_lots = [
    {
      id: 'lot-101',
      session_id: 'ses-2026-q4',
      lot_number: 'LOT-101',
      lot_title: 'Toyota Kijang Innova 2.0 G AT (2019) - Eks Operasional',
      description: auction_items[0].description,
      item_class: 'MANAGED_ASSET',
      sub_category_code: 'AST-VEH',
      item_ids: ['itm-101'],
      department_id: 'dept-ga',
      pricing_uom: 'UNIT',
      estimated_qty: 1,
      floor_price: 135000000,
      reserve_price_secret: 148000000,
      floor_price_visibility: 'SHOW_FLOOR_PRICE',
      deposit_amount: 10000000,
      eligible_bidder_type: 'ALL',
      requires_b3_license: 0,
      bid_revision_policy: 'ALLOW_BLIND_SELF_INCREASE',
      storage_location: auction_items[0].storage_location,
      specific_attributes: auction_items[0].specific_attributes,
      bidding_close_at: futureClose,
      status: 'BIDDING_OPEN'
    },
    {
      id: 'lot-102',
      session_id: 'ses-2026-q4',
      lot_number: 'LOT-102',
      lot_title: 'Rosok Kabel & Kupasan Tembaga Eks-Panel Pabrik (±1.800 KG)',
      description: auction_items[1].description,
      item_class: 'SCRAP_ROSOK',
      sub_category_code: 'SCR-NFR',
      item_ids: ['itm-102'],
      department_id: 'dept-prod',
      pricing_uom: 'KG',
      estimated_qty: 1800,
      floor_price: 85000,
      reserve_price_secret: 95000,
      floor_price_visibility: 'SHOW_FLOOR_PRICE',
      deposit_amount: 15000000,
      eligible_bidder_type: 'ALL',
      requires_b3_license: 0,
      bid_revision_policy: 'ALLOW_BLIND_SELF_INCREASE',
      storage_location: auction_items[1].storage_location,
      specific_attributes: auction_items[1].specific_attributes,
      bidding_close_at: futureClose,
      status: 'BIDDING_OPEN'
    },
    {
      id: 'lot-103',
      session_id: 'ses-2026-q4',
      lot_number: 'LOT-103',
      lot_title: 'Paket 12 Unit Laptop Bisnis ThinkPad & Dell (Certified Data-Wiped)',
      description: auction_items[2].description,
      item_class: 'MANAGED_ASSET',
      sub_category_code: 'AST-IT',
      item_ids: ['itm-103'],
      department_id: 'dept-it',
      pricing_uom: 'LOT',
      estimated_qty: 1,
      floor_price: 24000000,
      reserve_price_secret: 28000000,
      floor_price_visibility: 'HIDDEN_RESERVE_PRICE',
      deposit_amount: 2500000,
      eligible_bidder_type: 'ALL',
      requires_b3_license: 0,
      bid_revision_policy: 'ALLOW_BLIND_SELF_INCREASE',
      storage_location: auction_items[2].storage_location,
      specific_attributes: auction_items[2].specific_attributes,
      bidding_close_at: futureClose,
      status: 'BIDDING_OPEN'
    },
    {
      id: 'lot-104',
      session_id: 'ses-2026-q4',
      lot_number: 'LOT-104',
      lot_title: 'Rosok Aki Bekas Forklift & Oli Industri B3 (±2.400 KG - Wajib Izin B3)',
      description: auction_items[3].description,
      item_class: 'SCRAP_ROSOK',
      sub_category_code: 'SCR-B3',
      item_ids: ['itm-104'],
      department_id: 'dept-prod',
      pricing_uom: 'KG',
      estimated_qty: 2400,
      floor_price: 12500,
      reserve_price_secret: 14000,
      floor_price_visibility: 'SHOW_FLOOR_PRICE',
      deposit_amount: 5000000,
      eligible_bidder_type: 'CORPORATE_ONLY',
      requires_b3_license: 1,
      bid_revision_policy: 'SINGLE_FINAL_BID',
      storage_location: auction_items[3].storage_location,
      specific_attributes: auction_items[3].specific_attributes,
      bidding_close_at: futureClose,
      status: 'BIDDING_OPEN'
    },
    {
      id: 'lot-105',
      session_id: 'ses-2026-q4',
      lot_number: 'LOT-105',
      lot_title: 'Rosok Besi Konstruksi WF & Rak Gudang Rusak (±8.500 KG) [Siap Buka Bid Admin]',
      description: auction_items[4].description,
      item_class: 'SCRAP_ROSOK',
      sub_category_code: 'SCR-FER',
      item_ids: ['itm-105'],
      department_id: 'dept-prod',
      pricing_uom: 'KG',
      estimated_qty: 8500,
      floor_price: 5500,
      reserve_price_secret: 6200,
      floor_price_visibility: 'SHOW_FLOOR_PRICE',
      deposit_amount: 5000000,
      eligible_bidder_type: 'ALL',
      requires_b3_license: 0,
      bid_revision_policy: 'ALLOW_BLIND_SELF_INCREASE',
      storage_location: auction_items[4].storage_location,
      specific_attributes: auction_items[4].specific_attributes,
      bidding_close_at: pastClose,
      status: 'BIDDING_CLOSED'
    }
  ];

  const lot_registrations = [
    // Lot 101: Budi & PT Logam Jaya sudah deposit verified
    {
      id: 'reg-101-budi',
      lot_id: 'lot-101',
      bidder_user_id: 'usr-bid-ind1',
      va_number: '8801900101003',
      deposit_required: 10000000,
      deposit_paid: 10000000,
      payment_ref: 'TRF-BRI-99201',
      eligibility_status: 'ELIGIBLE',
      verified_by: 'usr-fin-01',
      verified_at: pastOpen
    },
    {
      id: 'reg-101-corp1',
      lot_id: 'lot-101',
      bidder_user_id: 'usr-bid-corp1',
      va_number: '8801900101001',
      deposit_required: 10000000,
      deposit_paid: 10000000,
      payment_ref: 'TRF-MDR-77102',
      eligibility_status: 'ELIGIBLE',
      verified_by: 'usr-fin-01',
      verified_at: pastOpen
    },
    // Lot 102: PT Logam Jaya & CV Maju Bersama sudah deposit verified
    {
      id: 'reg-102-corp1',
      lot_id: 'lot-102',
      bidder_user_id: 'usr-bid-corp1',
      va_number: '8801900102001',
      deposit_required: 15000000,
      deposit_paid: 15000000,
      payment_ref: 'TRF-MDR-77109',
      eligibility_status: 'ELIGIBLE',
      verified_by: 'usr-fin-01',
      verified_at: pastOpen
    },
    {
      id: 'reg-102-corp2',
      lot_id: 'lot-102',
      bidder_user_id: 'usr-bid-corp2',
      va_number: '8801900102002',
      deposit_required: 15000000,
      deposit_paid: 15000000,
      payment_ref: 'TRF-BCA-55210',
      eligibility_status: 'ELIGIBLE',
      verified_by: 'usr-fin-01',
      verified_at: pastOpen
    },
    // Lot 104 (B3): PT Logam Jaya sudah deposit verified
    {
      id: 'reg-104-corp1',
      lot_id: 'lot-104',
      bidder_user_id: 'usr-bid-corp1',
      va_number: '8801900104001',
      deposit_required: 5000000,
      deposit_paid: 5000000,
      payment_ref: 'TRF-MDR-77155',
      eligibility_status: 'ELIGIBLE',
      verified_by: 'usr-fin-01',
      verified_at: pastOpen
    },
    // Lot 105 (Closed, siap dibuka Admin): 3 peserta sudah menawar!
    {
      id: 'reg-105-corp1',
      lot_id: 'lot-105',
      bidder_user_id: 'usr-bid-corp1',
      va_number: '8801900105001',
      deposit_required: 5000000,
      deposit_paid: 5000000,
      payment_ref: 'TRF-MDR-60001',
      eligibility_status: 'ELIGIBLE',
      verified_by: 'usr-fin-01',
      verified_at: pastOpen
    },
    {
      id: 'reg-105-corp2',
      lot_id: 'lot-105',
      bidder_user_id: 'usr-bid-corp2',
      va_number: '8801900105002',
      deposit_required: 5000000,
      deposit_paid: 5000000,
      payment_ref: 'TRF-BCA-60002',
      eligibility_status: 'ELIGIBLE',
      verified_by: 'usr-fin-01',
      verified_at: pastOpen
    },
    {
      id: 'reg-105-budi',
      lot_id: 'lot-105',
      bidder_user_id: 'usr-bid-ind1',
      va_number: '8801900105003',
      deposit_required: 5000000,
      deposit_paid: 5000000,
      payment_ref: 'TRF-BRI-60003',
      eligibility_status: 'ELIGIBLE',
      verified_by: 'usr-fin-01',
      verified_at: pastOpen
    }
  ];

  // Buat Sealed Bids Terenkripsi AES-256-GCM (Tanpa Plaintext di DB!)
  function makeSeededBid(id, lotId, bidderId, amount, offsetMinutes, ip) {
    const ts = new Date(now.getTime() - offsetMinutes * 60 * 1000).toISOString();
    const enc = encryptBidAmount(amount, lotId, bidderId);
    const receipt = computeBidReceiptHash({
      lotId,
      bidderUserId: bidderId,
      amount,
      revisionNo: 1,
      serverReceivedAt: ts
    });
    return {
      id,
      lot_id: lotId,
      bidder_user_id: bidderId,
      revision_no: 1,
      bid_amount_ciphertext: enc.ciphertext,
      encryption_iv: enc.iv,
      encryption_auth_tag: enc.authTag,
      bid_receipt_hash: receipt,
      is_latest_for_bidder: 1,
      client_ip: ip,
      server_received_at: ts
    };
  }

  const sealed_bids = [
    // Lot 101 (Masih aktif): PT Logam Jaya sudah pasang Rp 154.000.000 (tersembunyi dari Budi!)
    makeSeededBid('bid-seed-101-a', 'lot-101', 'usr-bid-corp1', 154000000, 120, '203.142.77.10'),
    // Lot 105 (Sudah tutup, siap dibuka Admin dengan PIN 246810):
    // Budi: Rp 6.100/KG, CV Maju Bersama: Rp 6.850/KG, PT Logam Jaya: Rp 7.250/KG (Tertinggi!)
    makeSeededBid('bid-seed-105-a', 'lot-105', 'usr-bid-ind1', 6100, 180, '114.122.10.55'),
    makeSeededBid('bid-seed-105-b', 'lot-105', 'usr-bid-corp2', 6850, 150, '182.253.44.19'),
    makeSeededBid('bid-seed-105-c', 'lot-105', 'usr-bid-corp1', 7250, 95, '203.142.77.10')
  ];

  // Log Audit Awal (Hash-Chained)
  const genesisPayload = {
    event_category: 'SYSTEM',
    event_action: 'INITIALIZE_SEALED_AUCTION_VAULT',
    actor_user_id: 'usr-admin-01',
    actor_role: 'AUCTION_ADMIN',
    target_entity: 'AUCTION_SESSION',
    target_id: 'ses-2026-q4',
    metadata_json: JSON.stringify({ note: 'Inisiasi sesi lelang terenkripsi AES-256-GCM' }),
    ip_address: '127.0.0.1',
    created_at: isoNow
  };
  const firstHash = computeAuditChainHash(GENESIS_HASH, genesisPayload);

  return {
    departments,
    users,
    bidder_profiles,
    disposal_requests,
    auction_items,
    auction_sessions,
    auction_lots,
    aanwijzing_bookings: [],
    lot_registrations,
    sealed_bids,
    bid_opening_ceremonies: [],
    winner_awards: [],
    weighbridge_tickets: [],
    immutable_audit_logs: [
      {
        id: 1,
        ...genesisPayload,
        prev_log_hash: GENESIS_HASH,
        current_log_hash: firstHash
      }
    ]
  };
}

class AuctionStore {
  constructor(customFilePath) {
    this.filePath =
      customFilePath ||
      process.env.AUCTION_DB_PATH ||
      path.join(__dirname, '..', 'data', 'auction-store.json');
    this.state = null;
    this._init();
  }

  _init() {
    const dir = path.dirname(this.filePath);
    if (!fs.existsSync(dir)) {
      fs.mkdirSync(dir, { recursive: true });
    }
    if (fs.existsSync(this.filePath)) {
      try {
        const raw = fs.readFileSync(this.filePath, 'utf8');
        this.state = JSON.parse(raw);
        return;
      } catch {
        // Fallback re-seed jika korup
      }
    }
    this.state = buildInitialSeedData();
    this.persist();
  }

  persist() {
    const tempPath = `${this.filePath}.tmp`;
    fs.writeFileSync(tempPath, JSON.stringify(this.state, null, 2), 'utf8');
    fs.renameSync(tempPath, this.filePath);
  }

  appendAuditLog({
    eventCategory,
    eventAction,
    actorUserId = null,
    actorRole = null,
    targetEntity,
    targetId,
    metadata = {},
    ipAddress = '127.0.0.1'
  }) {
    const logs = this.state.immutable_audit_logs;
    const prevHash = logs.length > 0 ? logs[logs.length - 1].current_log_hash : GENESIS_HASH;
    const createdAt = new Date().toISOString();
    const payload = {
      event_category: eventCategory,
      event_action: eventAction,
      actor_user_id: actorUserId,
      actor_role: actorRole,
      target_entity: targetEntity,
      target_id: targetId,
      metadata_json: JSON.stringify(metadata),
      ip_address: ipAddress,
      created_at: createdAt
    };
    const currentHash = computeAuditChainHash(prevHash, payload);
    const entry = {
      id: logs.length + 1,
      ...payload,
      prev_log_hash: prevHash,
      current_log_hash: currentHash
    };
    logs.push(entry);
    this.persist();
    return entry;
  }

  verifyAuditChainIntegrity() {
    const logs = this.state.immutable_audit_logs;
    let expectedPrev = GENESIS_HASH;
    for (let i = 0; i < logs.length; i++) {
      const row = logs[i];
      if (row.prev_log_hash !== expectedPrev) {
        return { valid: false, brokenAtId: row.id, reason: 'PREV_HASH_MISMATCH' };
      }
      const recomputed = computeAuditChainHash(expectedPrev, row);
      if (recomputed !== row.current_log_hash) {
        return { valid: false, brokenAtId: row.id, reason: 'CONTENT_TAMPERED' };
      }
      expectedPrev = row.current_log_hash;
    }
    return {
      valid: true,
      totalRecords: logs.length,
      latestHash: expectedPrev
    };
  }
}

module.exports = {
  AuctionStore,
  generateId,
  GENESIS_HASH
};
