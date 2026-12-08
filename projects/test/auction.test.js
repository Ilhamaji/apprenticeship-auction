'use strict';

const { describe, it, before, after } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { createAppServer } = require('../src/server');

describe('E-Lelang Asset Manajemen & Barang Rosok — End-to-End & Blind Highest-Bid Security Suite', () => {
  let server;
  let baseUrl;
  let tempDbPath;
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
    const app = createAppServer({ dbPath: tempDbPath });
    server = app.server;
    await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
    const addr = server.address();
    baseUrl = `http://127.0.0.1:${addr.port}`;

    // Login semua peran utama
    const logins = [
      ['admin', 'admin@lelang-corp.id', 'Admin123!'],
      ['deptIt', 'staf.it@lelang-corp.id', 'Internal123!'],
      ['headProd', 'head.prod@lelang-corp.id', 'Internal123!'],
      ['asset', 'asset@lelang-corp.id', 'Internal123!'],
      ['finance', 'finance@lelang-corp.id', 'Internal123!'],
      ['corpB3', 'direktur@logamjaya.co.id', 'Bidder123!'],
      ['corpGeneral', 'owner@majubersama.co.id', 'Bidder123!'],
      ['budi', 'budi.pelelang@gmail.com', 'Bidder123!']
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

    // Coba setor deposit sebelum KYC verified -> harus 403
    const depTry = await request('POST', '/api/v1/bidder/lots/lot-103/register-deposit', {
      token: rinaToken,
      body: {}
    });
    assert.equal(depTry.status, 403);
    assert.equal(depTry.json.error.code, 'KYC_NOT_VERIFIED');

    // Admin verifikasi KYC Rina -> setelah itu boleh daftar deposit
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
    // Budi (Individu) ditolak karena CORPORATE_ONLY + B3
    const budiTry = await request('POST', '/api/v1/bidder/lots/lot-104/register-deposit', {
      token: tokens.budi
    });
    assert.equal(budiTry.status, 403);

    // CV Maju Bersama (Corporate tapi tidak punya izin B3) ditolak B3_LICENSE_REQUIRED
    const cvTry = await request('POST', '/api/v1/bidder/lots/lot-104/register-deposit', {
      token: tokens.corpGeneral
    });
    assert.equal(cvTry.status, 403);
    assert.equal(cvTry.json.error.code, 'B3_LICENSE_REQUIRED');

    // PT Logam Jaya (Corporate + Izin B3 Aktif & Deposit Eligible) sukses pasang bid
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
    // Staf IT ajukan Server Bekas tetapi data_wipe_status masih PENDING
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

    // Approve tingkat departemen (oleh Admin)
    const appRes = await request('POST', `/api/v1/internal/items/${itemId}/approve-dept`, {
      token: tokens.admin
    });
    assert.equal(appRes.status, 200);

    // Asset Officer coba verifikasi TANPA Data-Wipe -> harus ditolak 400 IT_DATA_WIPE_REQUIRED!
    const failVerify = await request('POST', `/api/v1/internal/items/${itemId}/verify-asset`, {
      token: tokens.asset,
      body: { data_wipe_status: 'PENDING' }
    });
    assert.equal(failVerify.status, 400);
    assert.equal(failVerify.json.error.code, 'IT_DATA_WIPE_REQUIRED');

    // Asset Officer sertakan WIPED_CERTIFIED -> lolos READY_FOR_LOT
    const okVerify = await request('POST', `/api/v1/internal/items/${itemId}/verify-asset`, {
      token: tokens.asset,
      body: { data_wipe_status: 'WIPED_CERTIFIED' }
    });
    assert.equal(okVerify.status, 200);

    // Rakit menjadi Lot baru dengan Pure Blind Reserve (HIDDEN_RESERVE_PRICE)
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

    // Verifikasi Bidder tidak bisa melihat book_value_secret maupun reserve_price_secret
    const bidderView = await request('GET', `/api/v1/catalog/lots/${newLotId}`, {
      token: tokens.budi
    });
    const rawStr = JSON.stringify(bidderView.json);
    assert.equal(bidderView.json.data.floor_price, null);
    assert.equal(rawStr.includes('35000000'), false, 'Reserve price rahasia bocor ke Bidder!');
    assert.equal(rawStr.includes('32000000'), false, 'Book value rahasia bocor ke Bidder!');
  });

  it('TC-07 & TC-08 (KRITIS): Bid Tertinggi TIDAK TERLIHAT oleh Bidder yang sudah pasang harga & terenkripsi AES-256-GCM di DB', async () => {
    // Pada LOT-101, PT Logam Jaya menaikkan tawaran ke angka unik Rp 167.890.000
    const highBidRes = await request('POST', '/api/v1/bidder/lots/lot-101/bids', {
      token: tokens.corpB3,
      body: { amount: 167890000 }
    });
    assert.equal(highBidRes.status, 201);

    // Budi memasang harga lebih rendah Rp 143.210.000 pada LOT-101
    const budiBidRes = await request('POST', '/api/v1/bidder/lots/lot-101/bids', {
      token: tokens.budi,
      body: { amount: 143210000 }
    });
    assert.equal(budiBidRes.status, 201);
    assert.equal(budiBidRes.json.data.my_bid.amount, 143210000);

    // 1. Cek dari sisi Budi (yang SUDAH memasang harga): TIDAK BOLEH ada angka 167890000 di endpoint detail maupun list!
    const budiLotDetail = await request('GET', '/api/v1/catalog/lots/lot-101', {
      token: tokens.budi
    });
    const budiPayloadStr = JSON.stringify(budiLotDetail.json);
    assert.equal(
      budiPayloadStr.includes('167890000'),
      false,
      'FATAL: Bid tertinggi bocor ke Bidder lain yang sudah memasang harga!'
    );
    assert.equal(budiPayloadStr.includes('highest_bid'), false);
    assert.equal(budiPayloadStr.includes('ranked_bids'), false);
    assert.equal(budiLotDetail.json.data.my_participation.my_bid.amount, 143210000);

    // 2. Cek dari sisi PT Logam Jaya: TIDAK BOLEH melihat bid Budi (143210000)
    const corpLotDetail = await request('GET', '/api/v1/catalog/lots/lot-101', {
      token: tokens.corpB3
    });
    assert.equal(JSON.stringify(corpLotDetail.json).includes('143210000'), false);

    // 3. Cek dari sisi User Internal Dept & Asset Officer: TIDAK BOLEH melihat bid peserta mana pun!
    const deptLotDetail = await request('GET', '/api/v1/catalog/lots/lot-101', {
      token: tokens.deptIt
    });
    const deptStr = JSON.stringify(deptLotDetail.json);
    assert.equal(deptStr.includes('167890000'), false);
    assert.equal(deptStr.includes('143210000'), false);

    // 4. Cek langsung file database di disk: TIDAK BOLEH ada angka plaintext 167890000 atau 143210000!
    const rawDbOnDisk = fs.readFileSync(tempDbPath, 'utf8');
    assert.equal(
      rawDbOnDisk.includes('167890000'),
      false,
      'FATAL: Nominal bid tersimpan plaintext di database!'
    );
    assert.equal(
      rawDbOnDisk.includes('143210000'),
      false,
      'FATAL: Nominal bid tersimpan plaintext di database!'
    );
  });

  it('TC-09 (KRITIS): Seluruh non-Admin ditolak keras membuka Bid Tertinggi & tercatat sebagai Security Alert', async () => {
    for (const unauthorizedRole of ['budi', 'corpB3', 'deptIt', 'headProd', 'asset', 'finance']) {
      const res = await request('POST', '/api/v1/admin/lots/lot-105/open-bids', {
        token: tokens[unauthorizedRole],
        body: { step_up_pin: '246810' }
      });
      assert.equal(
        res.status,
        403,
        `Role ${unauthorizedRole} seharusnya ditolak 403 saat mencoba membuka Bid Tertinggi!`
      );
      assert.equal(res.json.error.code, 'ADMIN_ONLY_BID_OPENING');
    }

    // Admin dengan PIN Step-Up salah juga ditolak 401
    const wrongPin = await request('POST', '/api/v1/admin/lots/lot-105/open-bids', {
      token: tokens.admin,
      body: { step_up_pin: '999999' }
    });
    assert.equal(wrongPin.status, 401);
    assert.equal(wrongPin.json.error.code, 'INVALID_STEP_UP_PIN');
  });

  it('TC-10, TC-11 & TC-12: Admin Buka Bid Tertinggi LOT-105, Tetapkan Pemenang, Timbangan Aktual Rosok, Refund, BAST & Verifikasi Hash-Chain Audit', async () => {
    // 1. Admin Lelang membuka Bid Tertinggi LOT-105 (Rosok Besi Konstruksi ±8.500 KG) dengan PIN benar
    const openRes = await request('POST', '/api/v1/admin/lots/lot-105/open-bids', {
      token: tokens.admin,
      body: { step_up_pin: '246810', notes: 'Pembukaan resmi panitia UAT' }
    });
    assert.equal(openRes.status, 200);
    const revealed = openRes.json.data;
    assert.equal(revealed.highest_bid.unit_bid_amount, 7250);
    assert.equal(revealed.ranked_bids.length, 3);
    assert.equal(revealed.ranked_bids[0].unit_bid_amount, 7250);
    assert.equal(revealed.ranked_bids[1].unit_bid_amount, 6850);
    assert.equal(revealed.ranked_bids[2].unit_bid_amount, 6100);
    assert.equal(revealed.meets_reserve_price, true);

    // 2. Admin menetapkan Peringkat #1 sebagai Pemenang Resmi
    const decideRes = await request('POST', '/api/v1/admin/lots/lot-105/decide', {
      token: tokens.admin,
      body: { decision: 'AWARD_WINNER' }
    });
    assert.equal(decideRes.status, 200);
    const awardId = decideRes.json.data.award.id;

    // 3. Kepala Dept Produksi menginput Tiket Timbangan Jembatan Aktual:
    // Tare = 4.200 KG, Gross = 13.000 KG -> Net Aktual = 8.800 KG (lebih berat dari estimasi 8.500 KG)
    // Tagihan Bruto Aktual = 8.800 KG * Rp 7.250 = Rp 63.800.000; Potong Deposit Rp 5.000.000 = Rp 58.800.000
    const wbRes = await request('POST', `/api/v1/awards/${awardId}/weighbridge`, {
      token: tokens.headProd,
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

    // 4. Finance mengonfirmasi pelunasan & memproses Batch Refund untuk 2 peserta kalah pada LOT-105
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

    // 5. Kepala Dept Produksi menyelesaikan BAST Serah Terima
    const bastRes = await request('POST', `/api/v1/awards/${awardId}/complete-bast`, {
      token: tokens.headProd
    });
    assert.equal(bastRes.status, 200);
    assert.ok(bastRes.json.data.award.bast_number.startsWith('BAST/LOT-105/'));
    assert.equal(bastRes.json.data.lot_status, 'COMPLETED');

    // 6. Verifikasi Integritas Rantai Hash SHA-256 pada Immutable Audit Log
    const auditRes = await request('GET', '/api/v1/admin/audit-logs', {
      token: tokens.admin
    });
    assert.equal(auditRes.status, 200);
    assert.equal(auditRes.json.data.integrity.valid, true);
    assert.ok(auditRes.json.data.integrity.totalRecords >= 15);
  });
});
