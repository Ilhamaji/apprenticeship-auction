'use strict';

const { describe, it, before, after } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { createAppServer } = require('../src/server');

describe('E-Lelang Write-Off Deadstock 2026, Asset Manajemen & Barang Rosok — Full Suite & Security', () => {
  let server;
  let baseUrl;
  let tempDbPath;
  let appRef;
  const tokens = {};

  async function request(method, route, { token, body } = {}) {
    const headers = { 'Content-Type': 'application/json' };
    if (token) headers.Authorization = `Bearer ${token}`;
    const res = await fetch(`${baseUrl}${route}`, {
      method,
      headers,
      body: body !== undefined ? JSON.stringify(body) : undefined
    });
    const json = await res.json();
    return { status: res.status, json };
  }

  before(async () => {
    tempDbPath = path.join(
      os.tmpdir(),
      `agy-auction-test-${Date.now()}-${Math.random().toString(16).slice(2)}.json`
    );
    appRef = createAppServer({ dbPath: tempDbPath });
    server = appRef.server;
    await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
    const addr = server.address();
    baseUrl = `http://127.0.0.1:${addr.port}`;

    // Login semua peran utama (v1 + v2.0)
    const logins = [
      ['admin', 'admin@lelang-corp.id', 'Admin123!'],
      ['scm', 'scm@lelang-corp.id', 'Internal123!'],
      ['ga', 'ga@lelang-corp.id', 'Internal123!'],
      ['loaMgr', 'manager@lelang-corp.id', 'Internal123!'],
      ['loaGm', 'gm@lelang-corp.id', 'Internal123!'],
      ['loaDir', 'direksi@lelang-corp.id', 'Internal123!'],
      ['deptIt', 'staf.it@lelang-corp.id', 'Internal123!'],
      ['headProd', 'head.prod@lelang-corp.id', 'Internal123!'],
      ['asset', 'asset@lelang-corp.id', 'Internal123!'],
      ['finance', 'finance@lelang-corp.id', 'Internal123!'],
      ['corpB3', 'direktur@logamjaya.co.id', 'Bidder123!'],
      ['corpGeneral', 'owner@majubersama.co.id', 'Bidder123!'],
      ['budi', 'budi.pelelang@gmail.com', 'Bidder123!'],
      ['supplier', 'kontraktor@bangunprima.co.id', 'Bidder123!']
    ];

    for (const [key, email, password] of logins) {
      const { status, json } = await request('POST', '/api/v1/auth/login', {
        body: { email, password }
      });
      assert.equal(status, 200, `Login gagal untuk ${email}`);
      tokens[key] = json.data.token;
    }
  });

  after(async () => {
    if (server) {
      await new Promise((resolve) => server.close(resolve));
    }
    if (tempDbPath && fs.existsSync(tempDbPath)) {
      fs.unlinkSync(tempDbPath);
    }
  });

  it('TC-01: Calon Pelelang baru berstatus PENDING_KYC ditolak sebelum diverifikasi Admin', async () => {
    const regRes = await request('POST', '/api/v1/auth/register-bidder', {
      body: {
        bidder_category: 'INDIVIDUAL',
        full_name: 'Rina Calon Pelelang Baru',
        email: 'rina.baru@test.id',
        phone: '081399990000',
        password: 'Password123!',
        identity_no: '3201019988770001',
        bank_name: 'BCA',
        bank_account_no: '1234567890'
      }
    });
    assert.equal(regRes.status, 201);
    const rinaToken = regRes.json.data.token;
    const rinaId = regRes.json.data.user.id;

    const depTry = await request('POST', '/api/v1/bidder/lots/lot-103/register-deposit', {
      token: rinaToken,
      body: {}
    });
    assert.equal(depTry.status, 403);
    assert.equal(depTry.json.error.code, 'KYC_NOT_VERIFIED');

    const kycVerify = await request('PATCH', `/api/v1/admin/bidders/${rinaId}/kyc`, {
      token: tokens.admin,
      body: { kyc_status: 'VERIFIED', has_b3_license: false }
    });
    assert.equal(kycVerify.status, 200);

    const depOk = await request('POST', '/api/v1/bidder/lots/lot-103/register-deposit', {
      token: rinaToken,
      body: {}
    });
    assert.equal(depOk.status, 201);
  });

  it('TC-02: Lot Barang Rosok Limbah B3 (LOT-104) menolak Bidder tanpa Izin Limbah B3 KLHK', async () => {
    const budiTry = await request('POST', '/api/v1/bidder/lots/lot-104/register-deposit', {
      token: tokens.budi
    });
    assert.equal(budiTry.status, 403);

    const cvTry = await request('POST', '/api/v1/bidder/lots/lot-104/register-deposit', {
      token: tokens.corpGeneral
    });
    assert.equal(cvTry.status, 403);
    assert.equal(cvTry.json.error.code, 'B3_LICENSE_REQUIRED');

    const b3Bid = await request('POST', '/api/v1/bidder/lots/lot-104/bids', {
      token: tokens.corpB3,
      body: { amount: 15200 }
    });
    assert.equal(b3Bid.status, 201);
  });

  it('TC-03: User Internal Department diblokir keras dari pemasangan harga lelang', async () => {
    const internalBidTry = await request('POST', '/api/v1/bidder/lots/lot-101/bids', {
      token: tokens.deptIt,
      body: { amount: 150000000 }
    });
    assert.equal(internalBidTry.status, 403);
    assert.equal(internalBidTry.json.error.code, 'EXTERNAL_BIDDER_ONLY');
  });

  it('TC-04 & TC-05: Pipeline Disposal Internal Dept + Wajib Data-Wipe untuk Perangkat TI (AST-IT)', async () => {
    const createRes = await request('POST', '/api/v1/internal/disposals', {
      token: tokens.deptIt,
      body: {
        sub_category_code: 'AST-IT',
        title: 'Server Rack Dell PowerEdge R740 Eks-Data Center',
        asset_tag: 'FA-IT-SRV-09',
        book_value_secret: 32000000,
        quantity: 1,
        uom: 'UNIT',
        data_wipe_status: 'PENDING',
        storage_location: 'Staging Data Center Lt. 4'
      }
    });
    assert.equal(createRes.status, 201);
    const itemId = createRes.json.data.item.id;

    const appRes = await request('POST', `/api/v1/internal/items/${itemId}/approve-dept`, {
      token: tokens.admin
    });
    assert.equal(appRes.status, 200);

    const failVerify = await request('POST', `/api/v1/internal/items/${itemId}/verify-asset`, {
      token: tokens.asset,
      body: { data_wipe_status: 'PENDING' }
    });
    assert.equal(failVerify.status, 400);
    assert.equal(failVerify.json.error.code, 'IT_DATA_WIPE_REQUIRED');

    const okVerify = await request('POST', `/api/v1/internal/items/${itemId}/verify-asset`, {
      token: tokens.asset,
      body: { data_wipe_status: 'WIPED_CERTIFIED' }
    });
    assert.equal(okVerify.status, 200);

    const lotRes = await request('POST', '/api/v1/internal/lots', {
      token: tokens.asset,
      body: {
        item_id: itemId,
        floor_price: 25000000,
        reserve_price_secret: 35000000,
        deposit_amount: 3000000,
        floor_price_visibility: 'HIDDEN_RESERVE_PRICE'
      }
    });
    assert.equal(lotRes.status, 201);
    const newLotId = lotRes.json.data.id;

    const bidderView = await request('GET', `/api/v1/catalog/lots/${newLotId}`, {
      token: tokens.budi
    });
    const rawStr = JSON.stringify(bidderView.json);
    assert.equal(bidderView.json.data.floor_price, null);
    assert.equal(rawStr.includes('35000000'), false, 'Reserve price rahasia bocor ke Bidder!');
    assert.equal(rawStr.includes('32000000'), false, 'Book value rahasia bocor ke Bidder!');
  });

  it('TC-07 & TC-08 (KRITIS): Bid Tertinggi TIDAK TERLIHAT oleh Bidder & terenkripsi AES-256-GCM di DB', async () => {
    const highBidRes = await request('POST', '/api/v1/bidder/lots/lot-101/bids', {
      token: tokens.corpB3,
      body: { amount: 167890000 }
    });
    assert.equal(highBidRes.status, 201);

    const budiBidRes = await request('POST', '/api/v1/bidder/lots/lot-101/bids', {
      token: tokens.budi,
      body: { amount: 143210000 }
    });
    assert.equal(budiBidRes.status, 201);
    assert.equal(budiBidRes.json.data.my_bid.amount, 143210000);

    const budiLotDetail = await request('GET', '/api/v1/catalog/lots/lot-101', {
      token: tokens.budi
    });
    const budiPayloadStr = JSON.stringify(budiLotDetail.json);
    assert.equal(budiPayloadStr.includes('167890000'), false);
    assert.equal(budiPayloadStr.includes('highest_bid'), false);
    assert.equal(budiPayloadStr.includes('ranked_bids'), false);
    assert.equal(budiLotDetail.json.data.my_participation.my_bid.amount, 143210000);

    const corpLotDetail = await request('GET', '/api/v1/catalog/lots/lot-101', {
      token: tokens.corpB3
    });
    assert.equal(JSON.stringify(corpLotDetail.json).includes('143210000'), false);

    const deptLotDetail = await request('GET', '/api/v1/catalog/lots/lot-101', {
      token: tokens.deptIt
    });
    const deptStr = JSON.stringify(deptLotDetail.json);
    assert.equal(deptStr.includes('167890000'), false);
    assert.equal(deptStr.includes('143210000'), false);

    const rawDbOnDisk = fs.readFileSync(tempDbPath, 'utf8');
    assert.equal(rawDbOnDisk.includes('167890000'), false);
    assert.equal(rawDbOnDisk.includes('143210000'), false);
  });

  it('TC-09 (KRITIS): Seluruh non-Admin ditolak keras membuka Bid Tertinggi & tercatat Security Alert', async () => {
    for (const unauthorizedRole of ['budi', 'corpB3', 'deptIt', 'headProd', 'asset', 'finance', 'scm', 'ga']) {
      const res = await request('POST', '/api/v1/admin/lots/lot-105/open-bids', {
        token: tokens[unauthorizedRole],
        body: { step_up_pin: '246810' }
      });
      assert.equal(res.status, 403, `Role ${unauthorizedRole} seharusnya ditolak 403!`);
      assert.equal(res.json.error.code, 'ADMIN_ONLY_BID_OPENING');
    }

    const wrongPin = await request('POST', '/api/v1/admin/lots/lot-105/open-bids', {
      token: tokens.admin,
      body: { step_up_pin: '999999' }
    });
    assert.equal(wrongPin.status, 401);
    assert.equal(wrongPin.json.error.code, 'INVALID_STEP_UP_PIN');
  });

  it('TC-10, TC-11 & TC-12: Admin Buka Bid LOT-105, Pemenang, Timbangan Aktual, Refund, BAST & Hash-Chain', async () => {
    const openRes = await request('POST', '/api/v1/admin/lots/lot-105/open-bids', {
      token: tokens.admin,
      body: { step_up_pin: '246810', notes: 'Pembukaan resmi panitia UAT' }
    });
    assert.equal(openRes.status, 200);
    const revealed = openRes.json.data;
    assert.equal(revealed.highest_bid.unit_bid_amount, 7250);
    assert.equal(revealed.ranked_bids.length, 3);
    assert.equal(revealed.meets_reserve_price, true);

    const decideRes = await request('POST', '/api/v1/admin/lots/lot-105/decide', {
      token: tokens.admin,
      body: { decision: 'AWARD_WINNER' }
    });
    assert.equal(decideRes.status, 200);
    const awardId = decideRes.json.data.award.id;
    assert.ok(decideRes.json.data.award.spk_number.startsWith('SPK/LOT-105/'));

    const wbRes = await request('POST', `/api/v1/awards/${awardId}/weighbridge`, {
      token: tokens.ga,
      body: {
        vehicle_plate_no: 'B 9551 SCR',
        tare_weight_kg: 4200,
        gross_weight_kg: 13000
      }
    });
    assert.equal(wbRes.status, 201);
    assert.equal(wbRes.json.data.ticket.net_weight_kg, 8800);
    assert.equal(wbRes.json.data.award.gross_amount, 63800000);
    assert.equal(wbRes.json.data.award.final_payable_amount, 58800000);

    const payRes = await request('PATCH', `/api/v1/awards/${awardId}/confirm-payment`, {
      token: tokens.finance
    });
    assert.equal(payRes.status, 200);
    assert.equal(payRes.json.data.settlement_status, 'PAID_CLEARED');

    const refundRes = await request('POST', '/api/v1/finance/deposits/batch-refund', {
      token: tokens.finance
    });
    assert.equal(refundRes.status, 200);
    assert.equal(refundRes.json.data.refunded_count, 2);

    const bastRes = await request('POST', `/api/v1/awards/${awardId}/complete-bast`, {
      token: tokens.headProd
    });
    assert.equal(bastRes.status, 200);
    assert.ok(bastRes.json.data.award.bast_number.startsWith('BAST/LOT-105/'));
    assert.equal(bastRes.json.data.lot_status, 'COMPLETED');

    const auditRes = await request('GET', '/api/v1/admin/audit-logs', {
      token: tokens.admin
    });
    assert.equal(auditRes.status, 200);
    assert.equal(auditRes.json.data.integrity.valid, true);
  });

  // =========================================================================
  // TEST CASES BARU v2.0 (TC-13 s/d TC-20) — WRITE-OFF DEADSTOCK 2026
  // =========================================================================

  it('TC-13: Registrasi Rekanan (NPWP/NIB/KTP/Rekening) & Isolasi Otomatis Buyer vs Supplier/Kontraktor', async () => {
    const regBuyer = await request('POST', '/api/v1/auth/register-bidder', {
      body: {
        vendor_type: 'BUYER',
        bidder_category: 'CORPORATE',
        full_name: 'Ahmad Pengepul Solo',
        company_name: 'CV Solo Kertas Jaya',
        email: 'ahmad@solokertas.co.id',
        phone: '0812777001',
        password: 'Password123!',
        identity_no: 'NIB-7712009911',
        npwp: '09.112.334.5-526.000',
        bank_name: 'Mandiri',
        bank_account_no: '13800991122',
        kyc_documents: {
          ktp_file: 'ktp-ahmad.jpg',
          npwp_file: 'npwp-cv-solo.pdf',
          nib_file: 'nib-cv-solo.pdf',
          bank_book_file: 'rek-mandiri.pdf'
        }
      }
    });
    assert.equal(regBuyer.status, 201);
    assert.equal(regBuyer.json.data.user.role, 'BIDDER_CORPORATE');
    assert.equal(regBuyer.json.data.user.bidder_profile.vendor_type, 'BUYER');
    assert.equal(regBuyer.json.data.user.bidder_profile.kyc_documents.nib_file, 'nib-cv-solo.pdf');

    // Supplier/Kontraktor (Tender Project) ditolak 403 saat mencoba ikut lelang penjualan aset/afval
    const supTryDeposit = await request('POST', '/api/v1/bidder/lots/lot-201/register-deposit', {
      token: tokens.supplier,
      body: {}
    });
    assert.equal(supTryDeposit.status, 403);
    assert.equal(supTryDeposit.json.error.code, 'VENDOR_TYPE_NOT_BUYER');

    const supTryBid = await request('POST', '/api/v1/bidder/lots/lot-201/bids', {
      token: tokens.supplier,
      body: { amount: 5000 }
    });
    assert.equal(supTryBid.status, 403);
    assert.equal(supTryBid.json.error.code, 'VENDOR_TYPE_NOT_BUYER');
  });

  it('TC-14: Kalkulator Berat Buku WDS-BOOK (Stok Minus Dinolkan) & Blokir Item CSR_ALL dari Lelang Komersial', async () => {
    // 1. Uji API Kalkulator dengan stok minus -> dinolkan otomatis
    const minusCalc = await request('POST', '/api/v1/tools/book-weight-calc', {
      body: { length_cm: 25, width_cm: 17.6, pages: 200, paper_gsm: 70, stock_qty: -25 }
    });
    assert.equal(minusCalc.status, 200);
    assert.equal(minusCalc.json.data.stock_minus_zeroed, true);
    assert.equal(minusCalc.json.data.real_stock_qty, 0);
    assert.equal(minusCalc.json.data.total_weight_kg, 0);

    // 2. Uji Kalkulator stok riil positif
    const posCalc = await request('POST', '/api/v1/tools/book-weight-calc', {
      body: { length_cm: 25, width_cm: 17.6, pages: 200, paper_gsm: 70, stock_qty: 10000 }
    });
    assert.equal(posCalc.status, 200);
    assert.ok(posCalc.json.data.total_weight_kg > 3000);

    // 3. SCM ajukan Deadstock Buku bertanda CSR_ALL -> sistem blokir saat dirakit ke Lot Komersial
    const csrSub = await request('POST', '/api/v1/internal/disposals', {
      token: tokens.scm,
      body: {
        entity_id: 'ent-solo-hq',
        sub_category_code: 'WDS-BOOK',
        title: 'Buku Paket SD untuk Donasi CSR Penuh',
        storage_location: 'Gudang Solo Blok A2',
        auction_model: 'MANDIRI',
        csr_allocation: 'CSR_ALL',
        book_weight_calc: { length_cm: 25, width_cm: 17.6, pages: 160, paper_gsm: 70, stock_qty: 500 }
      }
    });
    assert.equal(csrSub.status, 201);
    const csrItemId = csrSub.json.data.item.id;
    assert.equal(csrSub.json.data.item.status, 'CSR_ALLOCATED');

    const tryMakeLot = await request('POST', '/api/v1/internal/lots', {
      token: tokens.scm,
      body: {
        item_id: csrItemId,
        floor_price: 3000,
        reserve_price_secret: 3500,
        deposit_amount: 1000000
      }
    });
    assert.equal(tryMakeLot.status, 400);
    assert.equal(tryMakeLot.json.error.code, 'CSR_ALL_BLOCKED_FROM_AUCTION');
  });

  it('TC-15: Approval Berjenjang LOA (Manager -> GM -> Direksi/MD) & DocApproval Sync', async () => {
    const createApv = await request('POST', '/api/v1/internal/doc-approvals', {
      token: tokens.scm,
      body: {
        doc_type: 'HPS_PROPOSAL',
        target_id: 'lot-202',
        title: 'Pengajuan HPS Write-Off Non-Buku PT A Semarang (WO-202)',
        amount_idr: 300000000
      }
    });
    assert.equal(createApv.status, 201);
    const apvId = createApv.json.data.id;
    assert.equal(createApv.json.data.required_steps.length, 3);
    assert.equal(createApv.json.data.external_sync_status, 'SYNCED_DOCAPPROVAL');

    // Step 1 harus LOA_MANAGER (jika GM mencoba duluan harus ditolak 403 LOA_STEP_ROLE_MISMATCH)
    const skipStep = await request('POST', `/api/v1/internal/doc-approvals/${apvId}/action`, {
      token: tokens.loaGm,
      body: { action: 'APPROVE' }
    });
    assert.equal(skipStep.status, 403);
    assert.equal(skipStep.json.error.code, 'LOA_STEP_ROLE_MISMATCH');

    // Manager -> GM -> Direksi/MD berurutan
    const s1 = await request('POST', `/api/v1/internal/doc-approvals/${apvId}/action`, {
      token: tokens.loaMgr,
      body: { action: 'APPROVE', notes: 'OK Manager' }
    });
    assert.equal(s1.status, 200);
    assert.equal(s1.json.data.current_step_index, 1);

    const s2 = await request('POST', `/api/v1/internal/doc-approvals/${apvId}/action`, {
      token: tokens.loaGm,
      body: { action: 'APPROVE', notes: 'OK GM' }
    });
    assert.equal(s2.status, 200);
    assert.equal(s2.json.data.current_step_index, 2);

    const s3 = await request('POST', `/api/v1/internal/doc-approvals/${apvId}/action`, {
      token: tokens.loaDir,
      body: { action: 'APPROVE', notes: 'Approved MD' }
    });
    assert.equal(s3.status, 200);
    assert.equal(s3.json.data.overall_status, 'APPROVED');
  });

  it('TC-16: Booking Jadwal Survei Lokasi oleh Buyer & Konfirmasi GA Officer', async () => {
    const bookRes = await request('POST', '/api/v1/bidder/lots/lot-201/aanwijzing', {
      token: tokens.corpGeneral,
      body: {
        visit_date: '2026-12-15',
        visit_slot: '13:00 - 15:00 WIB',
        visitor_name: 'Antonius Halim',
        visitor_phone: '0812888802',
        notes: 'Cek fisik tumpukan buku Gudang Solo'
      }
    });
    assert.equal(bookRes.status, 201);
    assert.equal(bookRes.json.data.ga_status, 'SCHEDULED');
    const bookingId = bookRes.json.data.id;

    const gaList = await request('GET', '/api/v1/internal/surveys', { token: tokens.ga });
    assert.equal(gaList.status, 200);
    assert.ok(gaList.json.data.some((s) => s.id === bookingId));

    const gaConfirm = await request('PATCH', `/api/v1/internal/surveys/${bookingId}/status`, {
      token: tokens.ga,
      body: { ga_status: 'ATTENDED', notes: 'Tamu didampingi GA melihat sampel Rak D3' }
    });
    assert.equal(gaConfirm.status, 200);
    assert.equal(gaConfirm.json.data.ga_status, 'ATTENDED');
  });

  it('TC-17: Kelipatan Bid, Anti-Sniping Auto-Extend & Zero-Knowledge Lock Admin Saat BIDDING_OPEN', async () => {
    // Set close time WO-201 menjadi 45 detik lagi untuk menguji Auto-Extend!
    const woLot = appRef.store.state.auction_lots.find((l) => l.id === 'lot-201');
    const prevCloseMs = Date.now() + 45 * 1000;
    woLot.bidding_close_at = new Date(prevCloseMs).toISOString();

    // 1. Kelipatan tidak sesuai (increment = 250, floor = 3500) -> 4100 harus ditolak 400 INVALID_BID_INCREMENT
    const badIncrement = await request('POST', '/api/v1/bidder/lots/lot-201/bids', {
      token: tokens.corpGeneral,
      body: { amount: 4100 }
    });
    assert.equal(badIncrement.status, 400);
    assert.equal(badIncrement.json.error.code, 'INVALID_BID_INCREMENT');

    // 2. Bid valid Rp 4.750/KG di detik terakhir -> memicu Auto-Extend (+180 detik)!
    const goodBid = await request('POST', '/api/v1/bidder/lots/lot-201/bids', {
      token: tokens.corpGeneral,
      body: { amount: 4750 }
    });
    assert.equal(goodBid.status, 201);
    assert.equal(goodBid.json.data.auto_extended, true);
    assert.ok(new Date(goodBid.json.data.new_bidding_close_at).getTime() > prevCloseMs);

    // 3. Zero-Knowledge Lock: Admin Lelang sekalipun DILARANG mengintip saat status BIDDING_OPEN (409 LOT_STILL_OPEN)
    const adminPeekTry = await request('POST', '/api/v1/admin/lots/lot-201/open-bids', {
      token: tokens.admin,
      body: { step_up_pin: '246810' }
    });
    assert.equal(adminPeekTry.status, 409);
    assert.equal(adminPeekTry.json.error.code, 'LOT_STILL_OPEN');
  });

  it('TC-18: Pembukaan Harga Bersama Multi-Saksi & Generator Dokumen Otomatis (SPK, BAST, Surat Jalan)', async () => {
    // Tutup sesi WO-201 lalu buka bersama saksi SCM, Finance, GA
    const closeRes = await request('POST', '/api/v1/admin/lots/lot-201/close-bidding', {
      token: tokens.admin
    });
    assert.equal(closeRes.status, 200);

    const openRes = await request('POST', '/api/v1/admin/lots/lot-201/open-bids', {
      token: tokens.admin,
      body: {
        step_up_pin: '246810',
        witnesses: ['Bagus Santosa (SCM)', 'Arif Budiman (Finance)', 'Ratna Kusuma (GA)'],
        notes: 'Pembukaan Harga Bersama Lelang Terpusat Write-Off Solo'
      }
    });
    assert.equal(openRes.status, 200);
    assert.equal(openRes.json.data.highest_bid.unit_bid_amount, 4750);
    assert.equal(openRes.json.data.witnesses.length, 3);

    const decideRes = await request('POST', '/api/v1/admin/lots/lot-201/decide', {
      token: tokens.admin,
      body: { decision: 'AWARD_WINNER' }
    });
    assert.equal(decideRes.status, 200);
    const awardId = decideRes.json.data.award.id;

    // SPK langsung tersedia untuk dicetak/diunduh
    const spkDoc = await request('GET', `/api/v1/awards/${awardId}/documents/spk`, {
      token: tokens.corpGeneral
    });
    assert.equal(spkDoc.status, 200);
    assert.ok(spkDoc.json.data.doc_number.startsWith('SPK/WO-201/'));

    // Konfirmasi lunas + Terbitkan BAST + Terbitkan Surat Jalan GA
    await request('PATCH', `/api/v1/awards/${awardId}/confirm-payment`, { token: tokens.finance });
    await request('POST', `/api/v1/awards/${awardId}/complete-bast`, { token: tokens.ga });
    const sjRes = await request('POST', `/api/v1/awards/${awardId}/issue-surat-jalan`, {
      token: tokens.ga,
      body: { vehicle_plate_no: 'AD 8812 XA', driver_name: 'Slamet Widodo' }
    });
    assert.equal(sjRes.status, 200);
    assert.ok(sjRes.json.data.surat_jalan_number.startsWith('SJ/WO-201/'));

    const sjDoc = await request('GET', `/api/v1/awards/${awardId}/documents/surat-jalan`, {
      token: tokens.ga
    });
    assert.equal(sjDoc.status, 200);
    assert.ok(sjDoc.json.data.printable_html.includes('AD 8812 XA'));
  });

  it('TC-19: Vendor Scoring Pasca-Transaksi & Wanprestasi (Default Deposit Hangus + Blacklist Blokir Login)', async () => {
    // 1. Beri skor performa kepada CV Maju Bersama
    const scoreRes = await request('POST', '/api/v1/admin/bidders/usr-bid-corp2/score', {
      token: tokens.scm,
      body: { score_value: 96, notes: 'Pengambilan deadstock buku Solo sangat rapi & tepat waktu.' }
    });
    assert.equal(scoreRes.status, 200);
    assert.ok(scoreRes.json.data.user.bidder_profile.performance_score >= 90);

    // 2. Simulasikan wanprestasi & blacklist terhadap akun uji sementara
    const regWan = await request('POST', '/api/v1/auth/register-bidder', {
      body: {
        vendor_type: 'BUYER',
        bidder_category: 'INDIVIDUAL',
        full_name: 'Peserta Wanprestasi Test',
        email: 'wanprestasi@test.id',
        phone: '0819000011',
        password: 'Password123!',
        identity_no: '3301010101900009',
        bank_name: 'BRI',
        bank_account_no: '0099112233'
      }
    });
    const wanUserId = regWan.json.data.user.id;
    const blRes = await request('POST', `/api/v1/admin/bidders/${wanUserId}/blacklist`, {
      token: tokens.admin,
      body: { reason: 'Gagal bayar pelunasan lewat batas H+3' }
    });
    assert.equal(blRes.status, 200);
    assert.equal(blRes.json.data.status, 'BLACKLISTED');

    const blockedLogin = await request('POST', '/api/v1/auth/login', {
      body: { email: 'wanprestasi@test.id', password: 'Password123!' }
    });
    assert.equal(blockedLogin.status, 403);
    assert.equal(blockedLogin.json.error.code, 'ACCOUNT_BLOCKED');
  });

  it('TC-20: Monitoring Multi-Entity Finance (Solo, PT A, PT B, PT C) & Audit Trail IP Address Valid', async () => {
    const entRes = await request('GET', '/api/v1/entities');
    assert.equal(entRes.status, 200);
    assert.ok(entRes.json.data.some((e) => e.id === 'ent-solo-hq'));

    const sumRes = await request('GET', '/api/v1/internal/reports/summary', {
      token: tokens.finance
    });
    assert.equal(sumRes.status, 200);
    assert.ok(Array.isArray(sumRes.json.data.by_entity));
    const soloSummary = sumRes.json.data.by_entity.find((e) => e.entity_id === 'ent-solo-hq');
    assert.ok(soloSummary && soloSummary.realized_value_idr > 0);

    const auditRes = await request('GET', '/api/v1/admin/audit-logs', {
      token: tokens.finance
    });
    assert.equal(auditRes.status, 200);
    assert.equal(auditRes.json.data.integrity.valid, true);
    assert.ok(auditRes.json.data.logs.every((lg) => typeof lg.ip_address === 'string' && lg.ip_address.length > 0));
  });

  // =========================================================================
  // TEST CASES v2.1 (TC-21 s/d TC-23) — RBAC MATRIX & GOOGLE OAUTH ONBOARDING
  // =========================================================================

  it('TC-21: Endpoint Matriks RBAC Terpusat Memuat 13 Role Lengkap beserta Hard Denies', async () => {
    const res = await request('GET', '/api/v1/rbac/matrix');
    assert.equal(res.status, 200);
    assert.equal(res.json.data.version, '2.1');
    assert.equal(res.json.data.roles.length, 13);
    const adminRole = res.json.data.roles.find((r) => r.code === 'AUCTION_ADMIN');
    const supplierRole = res.json.data.roles.find((r) => r.code === 'SUPPLIER_CONTRACTOR');
    assert.ok(adminRole.permissions.includes('bid:open_joint_ceremony'));
    assert.ok(adminRole.hard_denies.some((d) => d.includes('BIDDING_OPEN')));
    assert.ok(!supplierRole.permissions.includes('bid:submit_encrypted'));
  });

  it('TC-22: Alur Penuh Google OAuth -> Verifikasi Email OTP -> Wajib WhatsApp OTP -> Verifikasi KYC', async () => {
    // 1. Login/daftar via Google OAuth
    const oauthRes = await request('POST', '/api/v1/auth/google-oauth', {
      body: {
        google_sub: 'google-sub-solo-9921',
        email: 'pt.berkah.solo@gmail.com',
        full_name: 'PT Berkah Pulp Solo',
        vendor_type: 'BUYER',
        bidder_category: 'CORPORATE'
      }
    });
    assert.equal(oauthRes.status, 200);
    assert.equal(oauthRes.json.data.is_new_user, true);
    const gToken = oauthRes.json.data.token;
    const gUserId = oauthRes.json.data.user.id;
    const emailOtp = oauthRes.json.data.demo_email_otp;
    assert.equal(oauthRes.json.data.user.onboarding_stage, 'GOOGLE_LINKED');

    // 2. Sebelum email verified -> daftar deposit ditolak 403 EMAIL_NOT_VERIFIED
    const blockEmail = await request('POST', '/api/v1/bidder/lots/lot-202/register-deposit', {
      token: gToken,
      body: {}
    });
    assert.equal(blockEmail.status, 403);
    assert.equal(blockEmail.json.error.code, 'EMAIL_NOT_VERIFIED');

    // 3. Verifikasi Email OTP
    const verEmail = await request('POST', '/api/v1/auth/verify-email', {
      token: gToken,
      body: { otp_code: emailOtp }
    });
    assert.equal(verEmail.status, 200);
    assert.equal(verEmail.json.data.user.email_verified, true);
    assert.equal(verEmail.json.data.user.onboarding_stage, 'EMAIL_VERIFIED');

    // 4. Sebelum WhatsApp terverifikasi -> daftar deposit ditolak 403 WHATSAPP_REQUIRED
    const blockWa = await request('POST', '/api/v1/bidder/lots/lot-202/register-deposit', {
      token: gToken,
      body: {}
    });
    assert.equal(blockWa.status, 403);
    assert.equal(blockWa.json.error.code, 'WHATSAPP_REQUIRED');

    // 5. Request & Verifikasi OTP WhatsApp (+ normalisasi ke +62)
    const reqWa = await request('POST', '/api/v1/auth/whatsapp/request-otp', {
      token: gToken,
      body: { whatsapp_number: '081234567890' }
    });
    assert.equal(reqWa.status, 200);
    assert.equal(reqWa.json.data.whatsapp_number, '+6281234567890');
    const waOtp = reqWa.json.data.demo_whatsapp_otp;

    const verWa = await request('POST', '/api/v1/auth/whatsapp/verify-otp', {
      token: gToken,
      body: {
        otp_code: waOtp,
        identity_no: 'NIB-9988776655',
        npwp: '08.555.666.7-526.000',
        bank_name: 'BCA',
        bank_account_no: '8822119900'
      }
    });
    assert.equal(verWa.status, 200);
    assert.equal(verWa.json.data.user.whatsapp_verified, true);
    assert.equal(verWa.json.data.user.onboarding_stage, 'WHATSAPP_VERIFIED');

    // 6. Admin verifikasi KYC -> barulah user boleh daftar deposit & pasang bid!
    const kycOk = await request('PATCH', `/api/v1/admin/bidders/${gUserId}/kyc`, {
      token: tokens.admin,
      body: { kyc_status: 'VERIFIED', has_b3_license: false }
    });
    assert.equal(kycOk.status, 200);
    assert.equal(kycOk.json.data.onboarding_stage, 'ACTIVE');

    const depOk = await request('POST', '/api/v1/bidder/lots/lot-202/register-deposit', {
      token: gToken,
      body: {}
    });
    assert.equal(depOk.status, 201);
  });

  it('TC-23: Validasi Format Nomor WhatsApp Tidak Valid & Penolakan OTP Salah', async () => {
    const oauthRes = await request('POST', '/api/v1/auth/google-oauth', {
      body: {
        google_sub: 'google-sub-badwa-001',
        email: 'badwa@test.id',
        full_name: 'Tester Bad WA'
      }
    });
    const t = oauthRes.json.data.token;

    const badEmailOtp = await request('POST', '/api/v1/auth/verify-email', {
      token: t,
      body: { otp_code: '000000' }
    });
    assert.equal(badEmailOtp.status, 400);
    assert.equal(badEmailOtp.json.error.code, 'INVALID_OTP');

    await request('POST', '/api/v1/auth/verify-email', {
      token: t,
      body: { otp_code: oauthRes.json.data.demo_email_otp }
    });

    const badWaFmt = await request('POST', '/api/v1/auth/whatsapp/request-otp', {
      token: t,
      body: { whatsapp_number: '12345' }
    });
    assert.equal(badWaFmt.status, 400);
    assert.equal(badWaFmt.json.error.code, 'INVALID_WHATSAPP_NUMBER');

    const goodWa = await request('POST', '/api/v1/auth/whatsapp/request-otp', {
      token: t,
      body: { whatsapp_number: '081399887766' }
    });
    assert.equal(goodWa.status, 200);

    const badWaOtp = await request('POST', '/api/v1/auth/whatsapp/verify-otp', {
      token: t,
      body: { otp_code: '999999' }
    });
    assert.equal(badWaOtp.status, 400);
    assert.equal(badWaOtp.json.error.code, 'INVALID_OTP');
  });
});
