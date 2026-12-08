'use strict';

const state = {
  token: localStorage.getItem('auction_token') || null,
  user: null,
  taxonomy: null,
  lots: [],
  activeTab: 'catalog'
};

function fmtIDR(num) {
  if (num === null || num === undefined) return 'Rahasia (Blind Reserve)';
  return 'Rp ' + Number(num).toLocaleString('id-ID');
}

function escapeHtml(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function showToast(msg, type = 'info') {
  const container = document.getElementById('toastContainer');
  const el = document.createElement('div');
  el.className = `toast ${type}`;
  el.textContent = msg;
  container.appendChild(el);
  setTimeout(() => el.remove(), 4500);
}

async function api(path, options = {}) {
  const headers = { 'Content-Type': 'application/json', ...(options.headers || {}) };
  if (state.token) {
    headers.Authorization = `Bearer ${state.token}`;
  }
  const res = await fetch(path, { ...options, headers });
  const json = await res.json().catch(() => ({}));
  if (!res.ok) {
    const errMsg = json?.error?.message || `HTTP ${res.status}`;
    throw new Error(errMsg);
  }
  return json.data !== undefined ? json.data : json;
}

function openModal(html) {
  const overlay = document.getElementById('modalOverlay');
  const box = document.getElementById('modalContent');
  box.innerHTML = html;
  overlay.classList.remove('hidden');
}

function closeModal() {
  document.getElementById('modalOverlay').classList.add('hidden');
}

function switchTab(tabName) {
  state.activeTab = tabName;
  document.querySelectorAll('.tab-btn').forEach((btn) => {
    btn.classList.toggle('active', btn.dataset.tab === tabName);
  });
  document.querySelectorAll('.tab-pane').forEach((pane) => {
    pane.classList.toggle('active', pane.id === `tab-${tabName}`);
  });

  if (tabName === 'catalog') loadCatalog();
  if (tabName === 'taxonomy') renderTaxonomyView();
  if (tabName === 'internal') loadInternalWorkspace();
  if (tabName === 'settlement') loadSettlementWorkspace();
  if (tabName === 'admin') loadAdminWorkspace();
}

function updateRoleNavigation() {
  const u = state.user;
  const panel = document.getElementById('sessionPanel');
  const btnInternal = document.getElementById('tabBtnInternal');
  const btnSettlement = document.getElementById('tabBtnSettlement');
  const btnAdmin = document.getElementById('tabBtnAdmin');

  if (!u) {
    panel.innerHTML = `
      <div><strong>Status:</strong> Pengunjung Publik (Belum Login)</div>
      <div style="margin-top:4px;font-size:12px;color:#cbd5e1;">Klik tombol <em>Quick Switch Akun Uji</em> di atas atau masuk melalui tab Login.</div>
    `;
    btnInternal.classList.add('hidden');
    btnSettlement.classList.add('hidden');
    btnAdmin.classList.add('hidden');
    return;
  }

  const extraBadge =
    u.user_type === 'EXTERNAL' && u.bidder_profile
      ? `KYC: <strong>${escapeHtml(u.bidder_profile.kyc_status)}</strong> | Izin B3: <strong>${
          u.bidder_profile.has_b3_license ? 'AKTIF' : 'TIDAK'
        }</strong>`
      : `Dept: <strong>${escapeHtml(u.department ? u.department.name : 'Korporat')}</strong>`;

  panel.innerHTML = `
    <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;">
      <strong>${escapeHtml(u.full_name)}</strong>
      <button class="btn btn-sm btn-danger" id="btnLogout">Keluar</button>
    </div>
    <div style="font-size:12px;margin-top:4px;color:#bae6fd;">Role: <strong>${escapeHtml(u.role)}</strong></div>
    <div style="font-size:11.5px;color:#e2e8f0;margin-top:2px;">${extraBadge}</div>
  `;
  document.getElementById('btnLogout').onclick = () => {
    state.token = null;
    state.user = null;
    localStorage.removeItem('auction_token');
    updateRoleNavigation();
    switchTab('catalog');
    showToast('Berhasil keluar dari sesi.', 'info');
  };

  const isInternal = u.user_type === 'INTERNAL';
  const isAdmin = u.role === 'AUCTION_ADMIN';
  const canSettlement = isInternal || u.user_type === 'EXTERNAL';

  btnInternal.classList.toggle('hidden', !isInternal);
  btnSettlement.classList.toggle('hidden', !canSettlement);
  btnAdmin.classList.toggle('hidden', !isAdmin);
}

// ============================================================================
// TAB 1: KATALOG & SEALED / BLIND BIDDING
// ============================================================================

async function loadCatalog() {
  try {
    const itemClass = document.getElementById('filterClass').value;
    const subCat = document.getElementById('filterSubCat').value;
    const qs = new URLSearchParams();
    if (itemClass) qs.set('item_class', itemClass);
    if (subCat) qs.set('sub_category_code', subCat);

    const lots = await api(`/api/v1/catalog/lots?${qs.toString()}`);
    state.lots = lots;
    if (lots[0]?.server_time) {
      document.getElementById('serverClockBox').textContent =
        'Waktu Server: ' + new Date(lots[0].server_time).toLocaleString('id-ID');
    }
    renderLotsGrid(lots);
  } catch (err) {
    showToast(err.message, 'error');
  }
}

function renderLotsGrid(lots) {
  const grid = document.getElementById('lotsGrid');
  if (!lots.length) {
    grid.innerHTML = `<div class="card"><p class="muted">Tidak ada lot lelang pada filter ini.</p></div>`;
    return;
  }

  grid.innerHTML = lots
    .map((lot) => {
      const attrs = Object.entries(lot.specific_attributes || {})
        .map(([k, v]) => `<li><strong>${escapeHtml(k)}:</strong> ${escapeHtml(v)}</li>`)
        .join('');

      const uomSuffix = ['KG', 'TON', 'PCS'].includes(lot.pricing_uom)
        ? ` / ${lot.pricing_uom}`
        : ` (${lot.pricing_uom})`;

      return `
        <article class="card lot-card">
          <div>
            <div class="lot-header-badges">
              <span class="badge ${lot.item_class === 'MANAGED_ASSET' ? 'badge-asset' : 'badge-scrap'}">
                ${escapeHtml(lot.lot_number)} • ${escapeHtml(lot.item_class_label)}
              </span>
              <span class="badge ${lot.status === 'BIDDING_OPEN' ? 'badge-open' : 'badge-closed'}">
                ${escapeHtml(lot.status)}
              </span>
              ${lot.requires_b3_license ? `<span class="badge badge-b3">☣️ WAJIB IZIN LIMBAH B3</span>` : ''}
              ${lot.eligible_bidder_type === 'CORPORATE_ONLY' ? `<span class="badge badge-vault">🏢 KHUSUS VENDOR PT/CV</span>` : ''}
            </div>
            <h3 class="lot-title">${escapeHtml(lot.lot_title)}</h3>
            <div style="font-size:12px;color:#0f4c81;font-weight:600;margin-bottom:6px;">
              Sub-Modul: ${escapeHtml(lot.sub_category_label)} (${escapeHtml(lot.sub_category_code)}) • Asal: ${escapeHtml(lot.department_name)}
            </div>
            <p class="lot-desc">${escapeHtml(lot.description)}</p>

            <div class="meta-grid" style="margin-top:10px;">
              <div class="meta-item">
                <span>Harga Pembuka (Floor)</span>
                <strong>${lot.floor_price ? fmtIDR(lot.floor_price) + uomSuffix : '🔒 Pure Blind Reserve'}</strong>
              </div>
              <div class="meta-item">
                <span>Uang Jaminan (Deposit)</span>
                <strong>${fmtIDR(lot.deposit_amount)}</strong>
              </div>
              <div class="meta-item">
                <span>Estimasi Kuantitas / Berat</span>
                <strong>${Number(lot.estimated_qty).toLocaleString('id-ID')} ${escapeHtml(lot.pricing_uom)}</strong>
              </div>
              <div class="meta-item">
                <span>Kebijakan Revisi Bid</span>
                <strong>${lot.bid_revision_policy === 'SINGLE_FINAL_BID' ? '1x Tawar Final' : 'Boleh Naikkan Bid Pribadi'}</strong>
              </div>
            </div>

            ${
              attrs
                ? `<ul style="margin:8px 0 0 0;padding-left:18px;font-size:12px;color:#334155;">${attrs}</ul>`
                : ''
            }
            <div style="font-size:11.5px;color:#64748b;margin-top:6px;">
              📍 Lokasi: ${escapeHtml(lot.storage_location)} | ⏰ Tutup: ${new Date(lot.bidding_close_at).toLocaleString('id-ID')}
            </div>
          </div>

          <div>
            ${renderLotActionArea(lot)}
          </div>
        </article>
      `;
    })
    .join('');
}

function renderLotActionArea(lot) {
  const u = state.user;
  if (!u) {
    return `<div class="bid-form-box"><span class="muted">Login sebagai <strong>Calon Pelelang (Bidder)</strong> untuk setor deposit &amp; memasang harga terkunci.</span></div>`;
  }

  // Untuk Admin Lelang: arahkan ke Ruang Buka Bid Admin
  if (u.role === 'AUCTION_ADMIN') {
    const meta = lot.admin_meta || {};
    return `
      <div class="sealed-box" style="background:#f5f3ff;border-color:#c4b5fd;border-left-color:#6d28d9;">
        <div><strong>🔐 Kontrol Admin Lelang:</strong> Terdapat <strong>${meta.sealed_participants_count || 0}</strong> penawar tersegel (AES-256-GCM).</div>
        <div style="margin-top:6px;">
          <button class="btn btn-sm btn-vault" onclick="switchTab('admin')">Buka Panel Admin &amp; Reveal Highest Bid &rarr;</button>
        </div>
      </div>
    `;
  }

  // Untuk User Internal Departemen / Asset / Finance: Tampilkan bahwa nilai bid tertinggi TERSEGEL
  if (u.user_type === 'INTERNAL') {
    return `
      <div class="bid-form-box">
        <div style="font-size:12px;color:#334155;">
          🔒 <strong>Mode Internal (${escapeHtml(u.role)}):</strong> Nominal penawaran peserta &amp; bid tertinggi <strong>disembunyikan</strong> hingga dibuka dan ditetapkan resmi oleh Admin Lelang.
          ${lot.official_award ? `<div style="margin-top:6px;color:#15803d;"><strong>🏆 Pemenang Resmi:</strong> ${escapeHtml(lot.official_award.winner_name)} (${fmtIDR(lot.official_award.gross_amount)})</div>` : ''}
        </div>
      </div>
    `;
  }

  // Untuk Calon Pelelang Eksternal (BIDDER)
  const part = lot.my_participation || {};
  const reg = part.registration;
  const myBid = part.my_bid;
  const myResult = part.my_result;
  const aan = part.aanwijzing_booking;

  let html = '';

  // Hasil Akhir jika sudah diumumkan Admin
  if (myResult) {
    if (myResult.is_winner) {
      html += `<div class="sealed-box" style="margin-bottom:8px;"><strong>🏆 SELAMAT! Anda Ditetapkan Sebagai Pemenang Lot Ini.</strong><br/>Silakan buka tab <em>Deposit, Timbangan &amp; BAST</em> untuk detail pelunasan.</div>`;
    } else {
      html += `<div class="bid-form-box" style="margin-bottom:8px;"><strong>ℹ️ Lelang Selesai:</strong> ${escapeHtml(myResult.message)}</div>`;
    }
  }

  // Tampilan Bid Pribadi Terkunci (STRICT BLIND MODE: TANPA HIGHEST BID!)
  if (myBid && myBid.submitted) {
    html += `
      <div class="sealed-box" style="margin-bottom:8px;">
        <div><strong>🔒 Penawaran Pribadi Anda Terkunci (Revisi #${myBid.revision_no}):</strong></div>
        <div style="font-size:16px;font-weight:700;color:#15803d;margin:2px 0;">
          ${fmtIDR(myBid.amount)} ${['KG', 'TON', 'PCS'].includes(lot.pricing_uom) ? `/ ${lot.pricing_uom} (Est. Total: ${fmtIDR(myBid.estimated_total_value)})` : ''}
        </div>
        <div style="font-size:11.5px;color:#334155;">
          <em>Bid tertinggi peserta lain <strong>TIDAK DITAMPILKAN</strong> dan hanya dapat dibuka oleh Admin Lelang setelah penutupan.</em>
        </div>
        <span class="hash-code">Receipt SHA-256: ${escapeHtml(myBid.receipt_hash)}</span>
      </div>
    `;
  }

  if (lot.status !== 'BIDDING_OPEN') {
    return html || `<div class="bid-form-box"><span class="muted">Waktu penawaran lot ini telah ditutup (${escapeHtml(lot.status)}). Menunggu pembukaan oleh Admin Lelang.</span></div>`;
  }

  // Booking Aanwijzing
  const aanHtml = aan
    ? `<div style="font-size:11.5px;color:#0f766e;margin-bottom:6px;">✅ Pass Cek Fisik (Aanwijzing): <code>${escapeHtml(aan.qr_pass_token)}</code></div>`
    : `<button class="btn btn-sm btn-outline" style="margin-bottom:8px;" onclick="handleBookAanwijzing('${lot.id}')">📅 Ambil QR Pass Cek Fisik (Aanwijzing)</button>`;

  if (!reg) {
    return `
      ${html}
      <div class="bid-form-box">
        ${aanHtml}
        <button class="btn btn-primary" style="width:100%;" onclick="handleRegisterDeposit('${lot.id}', ${lot.deposit_amount})">
          💳 Daftar Lot &amp; Setor Uang Jaminan (${fmtIDR(lot.deposit_amount)})
        </button>
      </div>
    `;
  }

  if (reg.eligibility_status !== 'ELIGIBLE') {
    return `
      ${html}
      <div class="bid-form-box">
        ${aanHtml}
        <span class="badge badge-warning">Status Deposit: ${escapeHtml(reg.eligibility_status)}</span>
        <div style="font-size:12px;margin-top:4px;" class="muted">Menunggu verifikasi Finance Officer (VA: <code>${escapeHtml(reg.va_number)}</code>).</div>
      </div>
    `;
  }

  if (myBid && lot.bid_revision_policy === 'SINGLE_FINAL_BID') {
    return html;
  }

  const uomHint = ['KG', 'TON', 'PCS'].includes(lot.pricing_uom)
    ? `Masukkan Harga Tawaran per 1 ${lot.pricing_uom} (IDR)`
    : `Masukkan Total Harga Tawaran (${lot.pricing_uom} dalam IDR)`;

  return `
    ${html}
    <div class="bid-form-box">
      ${aanHtml}
      <div style="font-size:12px;font-weight:700;color:#15803d;margin-bottom:6px;">✅ Deposit Terverifikasi (ELIGIBLE) — Siap Pasang Sealed Bid</div>
      <div style="display:flex;gap:6px;">
        <input type="number" id="bidInput-${lot.id}" placeholder="${uomHint}" min="1" step="1" />
        <button class="btn btn-primary" onclick="handleSubmitSealedBid('${lot.id}', '${lot.lot_number}', '${lot.pricing_uom}', ${lot.estimated_qty})">
          ${myBid ? 'Naikkan Bid' : '🔒 Pasang Harga'}
        </button>
      </div>
    </div>
  `;
}

async function handleBookAanwijzing(lotId) {
  try {
    const res = await api(`/api/v1/bidder/lots/${lotId}/aanwijzing`, {
      method: 'POST',
      body: JSON.stringify({})
    });
    showToast(`QR Pass Aanwijzing terbit: ${res.qr_pass_token}`, 'success');
    loadCatalog();
  } catch (err) {
    showToast(err.message, 'error');
  }
}

async function handleRegisterDeposit(lotId, amount) {
  try {
    await api(`/api/v1/bidder/lots/${lotId}/register-deposit`, {
      method: 'POST',
      body: JSON.stringify({})
    });
    showToast(
      `Setoran deposit ${fmtIDR(amount)} terkirim! (Gunakan akun Finance untuk klik Verifikasi Deposit).`,
      'success'
    );
    loadCatalog();
  } catch (err) {
    showToast(err.message, 'error');
  }
}

function handleSubmitSealedBid(lotId, lotNumber, uom, estQty) {
  const input = document.getElementById(`bidInput-${lotId}`);
  const amount = Math.trunc(Number(input?.value || 0));
  if (!amount || amount <= 0) {
    return showToast('Masukkan nominal penawaran Rupiah yang valid.', 'error');
  }
  const estTotal = ['KG', 'TON', 'PCS'].includes(uom) ? Math.round(amount * estQty) : amount;

  openModal(`
    <h3>🔒 Konfirmasi Pemasangan Harga Terkunci (${escapeHtml(lotNumber)})</h3>
    <p class="muted">Penawaran Anda akan dienkripsi dengan <strong>AES-256-GCM</strong>. Sesuai aturan lelang tertutup, Anda tidak akan melihat bid tertinggi peserta lain.</p>
    <div class="meta-grid" style="margin:12px 0;">
      <div class="meta-item"><span>Nominal Tawaran Anda</span><strong>${fmtIDR(amount)} ${['KG', 'TON', 'PCS'].includes(uom) ? '/ ' + uom : ''}</strong></div>
      <div class="meta-item"><span>Estimasi Nilai Total (${estQty} ${uom})</span><strong>${fmtIDR(estTotal)}</strong></div>
    </div>
    <div style="display:flex;justify-content:flex-end;gap:8px;margin-top:16px;">
      <button class="btn btn-outline" onclick="closeModal()">Batal</button>
      <button class="btn btn-primary" id="btnConfirmSealedBid">Ya, Kunci &amp; Kirim Penawaran</button>
    </div>
  `);

  document.getElementById('btnConfirmSealedBid').onclick = async () => {
    try {
      await api(`/api/v1/bidder/lots/${lotId}/bids`, {
        method: 'POST',
        body: JSON.stringify({ amount })
      });
      closeModal();
      showToast('Penawaran berhasil dienkripsi & dikunci (Sealed)!', 'success');
      loadCatalog();
    } catch (err) {
      showToast(err.message, 'error');
    }
  };
}

// ============================================================================
// TAB 2: REFERENSI TAKSONOMI MODUL ASSET & ROSOK
// ============================================================================

function renderTaxonomyView() {
  if (!state.taxonomy) return;
  const container = document.getElementById('taxonomyContainer');
  container.innerHTML = Object.values(state.taxonomy)
    .map(
      (group) => `
      <div class="card">
        <h3>${escapeHtml(group.label)}</h3>
        <div class="table-wrap">
          <table>
            <thead>
              <tr>
                <th>Kode</th>
                <th>Sub-Modul Objek</th>
                <th>Contoh Barang</th>
                <th>Aturan Khusus</th>
              </tr>
            </thead>
            <tbody>
              ${group.subCategories
                .map(
                  (sc) => `
                <tr>
                  <td><code>${escapeHtml(sc.code)}</code></td>
                  <td><strong>${escapeHtml(sc.label)}</strong><br/><span class="muted">Satuan Default: ${escapeHtml(sc.defaultUom)}</span></td>
                  <td>${escapeHtml(sc.examples)}</td>
                  <td>
                    ${sc.requiresDataWipe ? '<span class="badge badge-asset">Wajib Data-Wipe TI</span> ' : ''}
                    ${sc.requiresB3License ? '<span class="badge badge-b3">Wajib Izin Limbah B3</span> ' : ''}
                    ${!sc.requiresDataWipe && !sc.requiresB3License ? '<span class="muted">Standar Katalog</span>' : ''}
                  </td>
                </tr>
              `
                )
                .join('')}
            </tbody>
          </table>
        </div>
      </div>
    `
    )
    .join('');
}

// ============================================================================
// TAB 3: PORTAL INTERNAL DEPARTMENT & ASSET MANAGEMENT
// ============================================================================

async function loadInternalWorkspace() {
  if (!state.user || state.user.user_type !== 'INTERNAL') return;
  try {
    const items = await api('/api/v1/internal/items');
    const role = state.user.role;
    const wrap = document.getElementById('internalItemsList');

    wrap.innerHTML = `
      <table>
        <thead>
          <tr>
            <th>No. Tiket &amp; Dept</th>
            <th>Kelas &amp; Nama Objek</th>
            <th>Nilai Buku &amp; Wipe</th>
            <th>Status Pipeline</th>
            <th>Aksi Role (${escapeHtml(role)})</th>
          </tr>
        </thead>
        <tbody>
          ${items
            .map((it) => {
              let actionBtn = '<span class="muted">-</span>';
              if (
                it.request_status === 'WAITING_DEPT_APPROVAL' &&
                ['DEPT_APPROVER', 'AUCTION_ADMIN'].includes(role)
              ) {
                actionBtn = `<button class="btn btn-sm btn-primary" onclick="handleApproveDept('${it.id}')">Approve Dept</button>`;
              } else if (
                it.request_status === 'WAITING_ASSET_VERIFICATION' &&
                ['ASSET_OFFICER', 'AUCTION_ADMIN'].includes(role)
              ) {
                actionBtn = `<button class="btn btn-sm btn-secondary" onclick="handleVerifyAsset('${it.id}', '${it.sub_category_code}')">Verifikasi Asset</button>`;
              } else if (
                it.status === 'READY_FOR_LOT' &&
                ['ASSET_OFFICER', 'AUCTION_ADMIN'].includes(role)
              ) {
                actionBtn = `<button class="btn btn-sm btn-vault" onclick="openCreateLotModal('${it.id}', '${escapeHtml(it.title)}', '${it.uom}')">📦 Rakit Jadi Lot</button>`;
              }
              return `
                <tr>
                  <td><strong>${escapeHtml(it.request_no)}</strong><br/><span class="muted">${escapeHtml(it.department_name)}</span></td>
                  <td>
                    <span class="badge ${it.item_class === 'MANAGED_ASSET' ? 'badge-asset' : 'badge-scrap'}">${escapeHtml(it.sub_category_code)}</span>
                    ${it.requires_b3_license ? '<span class="badge badge-b3">B3</span>' : ''}
                    <div style="font-weight:600;margin-top:3px;">${escapeHtml(it.title)}</div>
                    <span class="muted">${it.quantity} ${escapeHtml(it.uom)} • ${escapeHtml(it.storage_location)}</span>
                  </td>
                  <td>
                    Buku: ${fmtIDR(it.book_value_secret)}<br/>
                    Wipe: <code>${escapeHtml(it.data_wipe_status)}</code>
                  </td>
                  <td><span class="badge badge-closed">${escapeHtml(it.status)}</span><br/><span class="muted">${escapeHtml(it.request_status)}</span></td>
                  <td>${actionBtn}</td>
                </tr>
              `;
            })
            .join('')}
        </tbody>
      </table>
    `;
  } catch (err) {
    showToast(err.message, 'error');
  }
}

async function handleApproveDept(itemId) {
  try {
    await api(`/api/v1/internal/items/${itemId}/approve-dept`, { method: 'POST' });
    showToast('Pengajuan disetujui Kepala Departemen.', 'success');
    loadInternalWorkspace();
  } catch (err) {
    showToast(err.message, 'error');
  }
}

async function handleVerifyAsset(itemId, subCatCode) {
  try {
    const body = subCatCode === 'AST-IT' ? { data_wipe_status: 'WIPED_CERTIFIED' } : {};
    await api(`/api/v1/internal/items/${itemId}/verify-asset`, {
      method: 'POST',
      body: JSON.stringify(body)
    });
    showToast('Item terverifikasi Asset Management & siap dirakit menjadi Lot Lelang!', 'success');
    loadInternalWorkspace();
  } catch (err) {
    showToast(err.message, 'error');
  }
}

function openCreateLotModal(itemId, itemTitle, defaultUom) {
  openModal(`
    <h3>📦 Rakit &amp; Tayangkan Lot Lelang Baru</h3>
    <p class="muted">Objek: <strong>${itemTitle}</strong></p>
    <div class="stack-form">
      <label>Judul Tayang Lot
        <input type="text" id="lotModalTitle" value="${itemTitle}" />
      </label>
      <div class="row-2">
        <label>Harga Pembuka (Floor Price IDR / ${defaultUom})
          <input type="number" id="lotModalFloor" value="10000000" min="1" />
        </label>
        <label>Harga Limit Rahasia (Reserve IDR / ${defaultUom})
          <input type="number" id="lotModalReserve" value="12500000" min="1" />
        </label>
      </div>
      <div class="row-2">
        <label>Uang Jaminan Wajib (Deposit IDR)
          <input type="number" id="lotModalDeposit" value="2000000" min="1" />
        </label>
        <label>Visibilitas Harga Pembuka
          <select id="lotModalVis">
            <option value="SHOW_FLOOR_PRICE">Tampilkan Floor Price</option>
            <option value="HIDDEN_RESERVE_PRICE">Sembunyikan (Pure Blind Reserve)</option>
          </select>
        </label>
      </div>
      <div style="display:flex;justify-content:flex-end;gap:8px;margin-top:10px;">
        <button class="btn btn-outline" onclick="closeModal()">Batal</button>
        <button class="btn btn-primary" id="btnConfirmCreateLot">Tayangkan ke Katalog Lelang</button>
      </div>
    </div>
  `);

  document.getElementById('btnConfirmCreateLot').onclick = async () => {
    try {
      await api('/api/v1/internal/lots', {
        method: 'POST',
        body: JSON.stringify({
          item_id: itemId,
          lot_title: document.getElementById('lotModalTitle').value,
          pricing_uom: defaultUom,
          floor_price: Number(document.getElementById('lotModalFloor').value),
          reserve_price_secret: Number(document.getElementById('lotModalReserve').value),
          deposit_amount: Number(document.getElementById('lotModalDeposit').value),
          floor_price_visibility: document.getElementById('lotModalVis').value
        })
      });
      closeModal();
      showToast('Lot Lelang baru berhasil ditayangkan!', 'success');
      loadInternalWorkspace();
    } catch (err) {
      showToast(err.message, 'error');
    }
  };
}

// ============================================================================
// TAB 4: DEPOSIT, TIMBANGAN JEMBATAN ROSOK & BAST
// ============================================================================

async function loadSettlementWorkspace() {
  if (!state.user) return;
  const role = state.user.role;
  const depWrap = document.getElementById('depositsTableWrap');
  const btnRefund = document.getElementById('btnBatchRefund');

  if (['FINANCE_OFFICER', 'AUCTION_ADMIN'].includes(role)) {
    btnRefund.classList.remove('hidden');
    try {
      const deposits = await api('/api/v1/finance/deposits');
      depWrap.innerHTML = `
        <table>
          <thead>
            <tr>
              <th>Lot</th>
              <th>Calon Pelelang</th>
              <th>Rekening Refund</th>
              <th>Nominal Deposit</th>
              <th>Status</th>
              <th>Aksi Finance</th>
            </tr>
          </thead>
          <tbody>
            ${deposits
              .map(
                (d) => `
              <tr>
                <td><strong>${escapeHtml(d.lot_number)}</strong><br/><span class="muted">${escapeHtml(d.lot_title)}</span></td>
                <td>${escapeHtml(d.bidder_name)}</td>
                <td>${escapeHtml(d.bank_info)}</td>
                <td>${fmtIDR(d.deposit_paid)}</td>
                <td><span class="badge ${d.eligibility_status === 'ELIGIBLE' ? 'badge-success' : 'badge-warning'}">${escapeHtml(d.eligibility_status)}</span></td>
                <td>
                  ${
                    d.eligibility_status === 'WAITING_VERIFICATION'
                      ? `<button class="btn btn-sm btn-primary" onclick="handleVerifyDeposit('${d.id}')">✅ Verifikasi ELIGIBLE</button>`
                      : '<span class="muted">Selesai</span>'
                  }
                </td>
              </tr>
            `
              )
              .join('')}
          </tbody>
        </table>
      `;
    } catch (err) {
      depWrap.innerHTML = `<p class="muted">${escapeHtml(err.message)}</p>`;
    }
  } else {
    btnRefund.classList.add('hidden');
    depWrap.innerHTML = `<p class="muted">Tabel verifikasi deposit dikelola oleh <strong>Finance Officer</strong> atau <strong>Admin Lelang</strong>.</p>`;
  }

  // Load Winner Awards & Weighbridge / BAST
  const awdWrap = document.getElementById('awardsTableWrap');
  try {
    const awards = await api('/api/v1/awards');
    if (!awards.length) {
      awdWrap.innerHTML = `<p class="muted">Belum ada pemenang lot yang ditetapkan (Admin dapat membuka bid tertinggi pada LOT-105 di Ruang Admin untuk menetapkan pemenang).</p>`;
      return;
    }

    awdWrap.innerHTML = `
      <table>
        <thead>
          <tr>
            <th>Lot &amp; Pemenang</th>
            <th>Harga Menang &amp; Kuantitas/Berat</th>
            <th>Perhitungan Tagihan Akhir</th>
            <th>Status &amp; BAST</th>
            <th>Aksi Operasional</th>
          </tr>
        </thead>
        <tbody>
          ${awards
            .map((a) => {
              const actions = [];
              if (
                ['KG', 'TON'].includes(a.pricing_uom) &&
                ['WAITING_PAYMENT', 'WEIGHING_RECONCILED'].includes(a.settlement_status) &&
                ['DEPT_USER', 'DEPT_APPROVER', 'ASSET_OFFICER', 'AUCTION_ADMIN'].includes(role)
              ) {
                actions.push(
                  `<button class="btn btn-sm btn-outline" onclick="openWeighbridgeModal('${a.id}', '${a.lot_number}')">⚖️ Input Timbangan</button>`
                );
              }
              if (
                ['WAITING_PAYMENT', 'WEIGHING_RECONCILED'].includes(a.settlement_status) &&
                ['FINANCE_OFFICER', 'AUCTION_ADMIN'].includes(role)
              ) {
                actions.push(
                  `<button class="btn btn-sm btn-primary" onclick="handleConfirmPayment('${a.id}')">💳 Konfirmasi Lunas</button>`
                );
              }
              if (
                a.settlement_status === 'PAID_CLEARED' &&
                ['DEPT_USER', 'DEPT_APPROVER', 'ASSET_OFFICER', 'AUCTION_ADMIN'].includes(role)
              ) {
                actions.push(
                  `<button class="btn btn-sm btn-secondary" onclick="handleCompleteBast('${a.id}')">📄 Terbitkan BAST</button>`
                );
              }
              return `
                <tr>
                  <td><strong>${escapeHtml(a.lot_number)}</strong> — ${escapeHtml(a.lot_title)}<br/>🏆 <strong>${escapeHtml(a.winner_name)}</strong></td>
                  <td>
                    Harga Satuan: <strong>${fmtIDR(a.unit_win_price)} / ${escapeHtml(a.pricing_uom)}</strong><br/>
                    Estimasi Awal: ${a.estimated_qty} ${escapeHtml(a.pricing_uom)}<br/>
                    Timbangan Aktual: <strong>${a.actual_weighed_qty !== null ? a.actual_weighed_qty + ' ' + a.pricing_uom : 'Menunggu Timbang'}</strong>
                  </td>
                  <td>
                    Bruto: ${fmtIDR(a.gross_amount)}<br/>
                    Potong Deposit: -${fmtIDR(a.deposit_applied)}<br/>
                    <strong>Sisa Tagihan: ${fmtIDR(a.final_payable_amount)}</strong>
                  </td>
                  <td>
                    <span class="badge badge-success">${escapeHtml(a.settlement_status)}</span>
                    ${a.bast_number ? `<br/><code>${escapeHtml(a.bast_number)}</code>` : ''}
                  </td>
                  <td style="display:flex;flex-direction:column;gap:5px;">${actions.join('') || '<span class="muted">-</span>'}</td>
                </tr>
              `;
            })
            .join('')}
        </tbody>
      </table>
    `;
  } catch (err) {
    awdWrap.innerHTML = `<p class="muted">${escapeHtml(err.message)}</p>`;
  }
}

async function handleVerifyDeposit(regId) {
  try {
    await api(`/api/v1/finance/deposits/${regId}/verify`, { method: 'PATCH' });
    showToast('Deposit diverifikasi ELIGIBLE! Bidder kini dapat memasang harga.', 'success');
    loadSettlementWorkspace();
  } catch (err) {
    showToast(err.message, 'error');
  }
}

function openWeighbridgeModal(awardId, lotNumber) {
  openModal(`
    <h3>⚖️ Input Tiket Jembatan Timbang Aktual (${escapeHtml(lotNumber)})</h3>
    <p class="muted">Tagihan barang rosok akan otomatis dihitung ulang berdasarkan berat bersih (<code>Gross - Tare</code>).</p>
    <div class="stack-form">
      <label>Nomor Polisi Truk Pengangkut
        <input type="text" id="wbPlate" value="B 9482 UYT" />
      </label>
      <div class="row-2">
        <label>Berat Kosong Truk / Tare (KG)
          <input type="number" id="wbTare" value="4200" min="1" />
        </label>
        <label>Berat Isi Truk / Gross (KG)
          <input type="number" id="wbGross" value="12950" min="2" />
        </label>
      </div>
      <div style="display:flex;justify-content:flex-end;gap:8px;margin-top:10px;">
        <button class="btn btn-outline" onclick="closeModal()">Batal</button>
        <button class="btn btn-primary" id="btnSaveWeigh">Simpan Tiket Timbangan</button>
      </div>
    </div>
  `);

  document.getElementById('btnSaveWeigh').onclick = async () => {
    try {
      const res = await api(`/api/v1/awards/${awardId}/weighbridge`, {
        method: 'POST',
        body: JSON.stringify({
          vehicle_plate_no: document.getElementById('wbPlate').value,
          tare_weight_kg: Number(document.getElementById('wbTare').value),
          gross_weight_kg: Number(document.getElementById('wbGross').value)
        })
      });
      closeModal();
      showToast(
        `Timbangan bersih ${res.ticket.net_weight_kg} KG tercatat! Tagihan akhir diperbarui.`,
        'success'
      );
      loadSettlementWorkspace();
    } catch (err) {
      showToast(err.message, 'error');
    }
  };
}

async function handleConfirmPayment(awardId) {
  try {
    await api(`/api/v1/awards/${awardId}/confirm-payment`, { method: 'PATCH' });
    showToast('Pelunasan pemenang dikonfirmasi (PAID_CLEARED). Siap terbitkan BAST!', 'success');
    loadSettlementWorkspace();
  } catch (err) {
    showToast(err.message, 'error');
  }
}

async function handleCompleteBast(awardId) {
  try {
    const res = await api(`/api/v1/awards/${awardId}/complete-bast`, { method: 'POST' });
    showToast(`Serah terima selesai! Nomor BAST: ${res.award.bast_number}`, 'success');
    loadSettlementWorkspace();
  } catch (err) {
    showToast(err.message, 'error');
  }
}

// ============================================================================
// TAB 5: RUANG EKSKLUSIF ADMIN LELANG (BUKA BID TERTINGGI, KYC & AUDIT LOG)
// ============================================================================

async function loadAdminWorkspace() {
  if (!state.user || state.user.role !== 'AUCTION_ADMIN') return;
  try {
    const [lots, bidders, summary, audit] = await Promise.all([
      api('/api/v1/catalog/lots'),
      api('/api/v1/admin/bidders'),
      api('/api/v1/internal/reports/summary'),
      api('/api/v1/admin/audit-logs')
    ]);

    // 1. Tabel Kotak Penawaran Terenkripsi
    document.getElementById('adminLotsVaultWrap').innerHTML = `
      <table>
        <thead>
          <tr>
            <th>Lot &amp; Kategori</th>
            <th>Harga Limit Rahasia</th>
            <th>Jumlah Sealed Bids</th>
            <th>Status Lot</th>
            <th>Kontrol Eksklusif Admin Lelang</th>
          </tr>
        </thead>
        <tbody>
          ${lots
            .map((l) => {
              const meta = l.admin_meta || {};
              const actions = [];
              if (l.status === 'BIDDING_OPEN') {
                actions.push(
                  `<button class="btn btn-sm btn-outline" onclick="handleCloseLotBidding('${l.id}')">⏹️ Akhiri Waktu Bidding</button>`
                );
              }
              if (l.status !== 'BIDDING_OPEN') {
                actions.push(
                  `<button class="btn btn-sm btn-vault" onclick="openRevealHighestBidModal('${l.id}', '${l.lot_number}')">🔐 Buka Bid Tertinggi (PIN)</button>`
                );
              }
              return `
                <tr>
                  <td><strong>${escapeHtml(l.lot_number)}</strong> — ${escapeHtml(l.lot_title)}<br/><span class="muted">${escapeHtml(l.item_class_label)} (${escapeHtml(l.pricing_uom)})</span></td>
                  <td><strong>${fmtIDR(meta.reserve_price_secret)}</strong> / ${escapeHtml(l.pricing_uom)}</td>
                  <td><span class="badge badge-vault">🔒 ${meta.sealed_participants_count || 0} Penawar Tersegel</span></td>
                  <td><span class="badge ${l.status === 'BIDDING_OPEN' ? 'badge-open' : 'badge-closed'}">${escapeHtml(l.status)}</span></td>
                  <td style="display:flex;gap:6px;flex-wrap:wrap;">${actions.join('')}</td>
                </tr>
              `;
            })
            .join('')}
        </tbody>
      </table>
    `;

    // 2. Tabel KYC Calon Pelelang
    document.getElementById('adminBiddersWrap').innerHTML = `
      <table>
        <thead>
          <tr>
            <th>Calon Pelelang</th>
            <th>Kategori &amp; Identitas</th>
            <th>Status KYC &amp; B3</th>
            <th>Aksi Admin</th>
          </tr>
        </thead>
        <tbody>
          ${bidders
            .map((b) => {
              const bp = b.bidder_profile || {};
              return `
                <tr>
                  <td><strong>${escapeHtml(b.full_name)}</strong><br/><span class="muted">${escapeHtml(b.email)}</span></td>
                  <td>${escapeHtml(bp.bidder_category)}<br/><code>${escapeHtml(bp.identity_no)}</code></td>
                  <td>
                    <span class="badge ${bp.kyc_status === 'VERIFIED' ? 'badge-success' : 'badge-warning'}">${escapeHtml(bp.kyc_status)}</span>
                    ${bp.has_b3_license ? '<span class="badge badge-b3">B3 Aktif</span>' : ''}
                  </td>
                  <td>
                    <button class="btn btn-sm btn-primary" onclick="handleVerifyKyc('${b.id}', false)">Verify Umum</button>
                    ${
                      bp.bidder_category === 'CORPORATE'
                        ? `<button class="btn btn-sm btn-secondary" onclick="handleVerifyKyc('${b.id}', true)">+ Izin B3</button>`
                        : ''
                    }
                  </td>
                </tr>
              `;
            })
            .join('')}
        </tbody>
      </table>
    `;

    // 3. Laporan Realisasi Departemen
    document.getElementById('execReportWrap').innerHTML = `
      <div class="meta-grid" style="margin-bottom:10px;">
        <div class="meta-item"><span>Total Lot Terdaftar</span><strong>${summary.totals.total_lots} (${summary.totals.managed_asset_lots} Aset / ${summary.totals.scrap_rosok_lots} Rosok)</strong></div>
        <div class="meta-item"><span>Total Nilai Realisasi Bruto</span><strong>${fmtIDR(summary.totals.total_gross_realization_idr)}</strong></div>
      </div>
      <table>
        <thead>
          <tr>
            <th>Departemen</th>
            <th>Jumlah Lot</th>
            <th>Terjual/Awarded</th>
            <th>Nilai Realisasi (IDR)</th>
          </tr>
        </thead>
        <tbody>
          ${summary.by_department
            .map(
              (d) => `
            <tr>
              <td><strong>${escapeHtml(d.department_code)}</strong> — ${escapeHtml(d.department_name)}</td>
              <td>${d.total_lots}</td>
              <td>${d.awarded_or_completed_lots}</td>
              <td><strong>${fmtIDR(d.total_realized_idr)}</strong></td>
            </tr>
          `
            )
            .join('')}
        </tbody>
      </table>
    `;

    // 4. Immutable Hash-Chain Audit Log
    const badge = document.getElementById('auditIntegrityBadge');
    if (audit.integrity.valid) {
      badge.className = 'badge badge-success';
      badge.textContent = `✅ SHA-256 Hash-Chain Valid (${audit.integrity.totalRecords} Blok)`;
    } else {
      badge.className = 'badge badge-danger';
      badge.textContent = `❌ Integritas Log Rusak pada ID #${audit.integrity.brokenAtId}`;
    }

    document.getElementById('auditLogsWrap').innerHTML = `
      <table>
        <thead>
          <tr>
            <th>#</th>
            <th>Waktu</th>
            <th>Kategori &amp; Aksi</th>
            <th>Aktor</th>
            <th>Target</th>
            <th>Hash Blok SHA-256</th>
          </tr>
        </thead>
        <tbody>
          ${audit.logs
            .slice(0, 20)
            .map(
              (lg) => `
            <tr>
              <td>${lg.id}</td>
              <td>${new Date(lg.created_at).toLocaleTimeString('id-ID')}</td>
              <td><strong>${escapeHtml(lg.event_category)}</strong><br/><code>${escapeHtml(lg.event_action)}</code></td>
              <td>${escapeHtml(lg.actor_role || '-')}<br/><span class="muted">${escapeHtml(lg.actor_user_id || '-')}</span></td>
              <td>${escapeHtml(lg.target_entity)}: <code>${escapeHtml(lg.target_id)}</code></td>
              <td><code style="font-size:10.5px;">${escapeHtml(lg.current_log_hash.slice(0, 20))}...</code></td>
            </tr>
          `
            )
            .join('')}
        </tbody>
      </table>
    `;
  } catch (err) {
    showToast(err.message, 'error');
  }
}

async function handleCloseLotBidding(lotId) {
  try {
    await api(`/api/v1/admin/lots/${lotId}/close-bidding`, { method: 'POST' });
    showToast('Jendela waktu penawaran lot ditutup. Kini Admin dapat membuka Bid Tertinggi.', 'success');
    loadAdminWorkspace();
  } catch (err) {
    showToast(err.message, 'error');
  }
}

function openRevealHighestBidModal(lotId, lotNumber) {
  openModal(`
    <h3>🔐 Otorisasi Pembukaan Bid Tertinggi (${escapeHtml(lotNumber)})</h3>
    <p class="muted">Masukkan <strong>PIN Step-Up Admin Lelang</strong> untuk mendekripsi brankas penawaran <code>AES-256-GCM</code>. Aksi ini tercatat permanen pada Immutable Audit Log.</p>
    <div class="stack-form">
      <label>PIN Step-Up Admin (Demo Default: 246810)
        <input type="password" id="adminStepUpPin" value="246810" placeholder="6 Digit PIN Otorisasi" />
      </label>
      <label>Catatan Berita Acara Pembukaan
        <input type="text" id="adminOpenNotes" value="Pembukaan resmi panitia lelang sesuai jadwal penutupan" />
      </label>
      <div style="display:flex;justify-content:flex-end;gap:8px;margin-top:12px;">
        <button class="btn btn-outline" onclick="closeModal()">Batal</button>
        <button class="btn btn-vault" id="btnConfirmReveal">🔓 Dekripsi &amp; Buka Bid Tertinggi</button>
      </div>
    </div>
  `);

  document.getElementById('btnConfirmReveal').onclick = async () => {
    try {
      const result = await api(`/api/v1/admin/lots/${lotId}/open-bids`, {
        method: 'POST',
        body: JSON.stringify({
          step_up_pin: document.getElementById('adminStepUpPin').value,
          notes: document.getElementById('adminOpenNotes').value
        })
      });
      closeModal();
      renderOpenedBidResult(result);
      loadAdminWorkspace();
      showToast(`Bid Tertinggi ${result.lot_number} berhasil dibuka oleh Admin!`, 'success');
    } catch (err) {
      showToast(err.message, 'error');
    }
  };
}

function renderOpenedBidResult(res) {
  const box = document.getElementById('openedBidResultCard');
  box.classList.remove('hidden');
  const top = res.highest_bid;

  box.innerHTML = `
    <div class="flex-between">
      <div>
        <span class="badge badge-vault">HASIL DEKRIPSI EKSKLUSIF ADMIN • LOG AUDIT #${res.audit_log_id}</span>
        <h3 style="margin:6px 0;">${escapeHtml(res.lot_number)} — ${escapeHtml(res.lot_title)}</h3>
      </div>
      <button class="btn btn-sm btn-outline" onclick="document.getElementById('openedBidResultCard').classList.add('hidden')">Tutup Panel Hasil</button>
    </div>

    ${
      !top
        ? `<p class="muted">Tidak ada penawaran masuk pada lot ini.</p>`
        : `
      <div class="meta-grid" style="margin:12px 0;background:#fff;">
        <div class="meta-item">
          <span>🏆 PENAWAR TERTINGGI (#1 HIGHEST BID)</span>
          <strong style="font-size:18px;color:#15803d;">${fmtIDR(top.unit_bid_amount)} / ${escapeHtml(res.pricing_uom)}</strong>
          <span style="margin-top:2px;">Oleh: <strong>${escapeHtml(top.bidder_name)}</strong> (Est. Total: ${fmtIDR(top.estimated_total_amount)})</span>
        </div>
        <div class="meta-item">
          <span>Evaluasi Terhadap Harga Limit Rahasia (${fmtIDR(res.reserve_price_secret)})</span>
          <strong style="color:${res.meets_reserve_price ? '#15803d' : '#b91c1c'};">
            ${res.meets_reserve_price ? '✅ MEMENUHI / MELAMPAUI HARGA LIMIT' : '⚠️ DI BAWAH HARGA LIMIT INTERNAL'}
          </strong>
          <span style="margin-top:2px;">Hash Audit: <code>${escapeHtml(res.audit_log_hash.slice(0, 24))}...</code></span>
        </div>
      </div>

      ${
        res.anti_collusion_alerts.length > 0
          ? `<div class="badge badge-danger" style="padding:8px 12px;margin-bottom:10px;">⚠️ Peringatan Anti-Kolusi: Terdeteksi kesamaan IP antar peserta pada lot ini!</div>`
          : ''
      }

      <div class="table-wrap">
        <table>
          <thead>
            <tr>
              <th>Peringkat</th>
              <th>Nama Pelelang</th>
              <th>Nominal Tawaran / ${escapeHtml(res.pricing_uom)}</th>
              <th>Estimasi Nilai Total</th>
              <th>Waktu Masuk (Tie-Breaker)</th>
              <th>Receipt Hash</th>
            </tr>
          </thead>
          <tbody>
            ${res.ranked_bids
              .map(
                (rb) => `
              <tr style="${rb.rank === 1 ? 'background:#dcfce7;font-weight:600;' : ''}">
                <td>#${rb.rank} ${rb.is_tie_on_top ? '(SERI - Kalah Cepat)' : ''}</td>
                <td>${escapeHtml(rb.bidder_name)}</td>
                <td>${fmtIDR(rb.unit_bid_amount)}</td>
                <td>${fmtIDR(rb.estimated_total_amount)}</td>
                <td>${new Date(rb.submitted_at).toLocaleString('id-ID')}</td>
                <td><code style="font-size:10.5px;">${escapeHtml(rb.receipt_hash.slice(0, 16))}...</code></td>
              </tr>
            `
              )
              .join('')}
          </tbody>
        </table>
      </div>

      ${
        ['BIDS_OPENED', 'BIDDING_CLOSED'].includes(res.status)
          ? `
        <div style="display:flex;gap:10px;margin-top:14px;">
          <button class="btn btn-primary" onclick="handleDecideWinner('${res.lot_id}', 'AWARD_WINNER')">🏆 Tetapkan Peringkat #1 Sebagai Pemenang Resmi</button>
          <button class="btn btn-danger" onclick="handleDecideWinner('${res.lot_id}', 'RE_AUCTION')">🔄 Nyatakan Gagal / Lelang Ulang (Refund Semua Deposit)</button>
        </div>
      `
          : `<div style="margin-top:10px;font-weight:700;color:#0f4c81;">Status Keputusan Lot: ${escapeHtml(res.status)}</div>`
      }
    `
    }
  `;
  box.scrollIntoView({ behavior: 'smooth', block: 'center' });
}

async function handleDecideWinner(lotId, decision) {
  try {
    await api(`/api/v1/admin/lots/${lotId}/decide`, {
      method: 'POST',
      body: JSON.stringify({ decision })
    });
    showToast(
      decision === 'AWARD_WINNER'
        ? 'Pemenang resmi ditetapkan! Peserta kalah otomatis masuk antrean refund deposit.'
        : 'Lot ditetapkan Lelang Ulang & seluruh deposit diantrekan refund.',
      'success'
    );
    document.getElementById('openedBidResultCard').classList.add('hidden');
    loadAdminWorkspace();
  } catch (err) {
    showToast(err.message, 'error');
  }
}

async function handleVerifyKyc(userId, withB3) {
  try {
    await api(`/api/v1/admin/bidders/${userId}/kyc`, {
      method: 'PATCH',
      body: JSON.stringify({
        kyc_status: 'VERIFIED',
        has_b3_license: withB3,
        b3_license_valid_until: withB3 ? '2028-12-31' : null
      })
    });
    showToast(`KYC Bidder diverifikasi${withB3 ? ' + Lisensi B3 Aktif' : ''}!`, 'success');
    loadAdminWorkspace();
  } catch (err) {
    showToast(err.message, 'error');
  }
}

// ============================================================================
// INISIALISASI EVENT & BOOTSTRAP APLIKASI
// ============================================================================

async function performLogin(email, password) {
  try {
    const res = await api('/api/v1/auth/login', {
      method: 'POST',
      body: JSON.stringify({ email, password })
    });
    state.token = res.token;
    state.user = res.user;
    localStorage.setItem('auction_token', res.token);
    updateRoleNavigation();

    if (res.user.role === 'AUCTION_ADMIN') {
      switchTab('admin');
    } else if (['DEPT_USER', 'DEPT_APPROVER', 'ASSET_OFFICER'].includes(res.user.role)) {
      switchTab('internal');
    } else if (res.user.role === 'FINANCE_OFFICER') {
      switchTab('settlement');
    } else {
      switchTab('catalog');
    }
    showToast(`Login berhasil sebagai ${res.user.full_name} (${res.user.role})`, 'success');
  } catch (err) {
    showToast(err.message, 'error');
  }
}

async function initApp() {
  // Tab Navigation
  document.querySelectorAll('.tab-btn').forEach((btn) => {
    btn.addEventListener('click', () => switchTab(btn.dataset.tab));
  });

  // Quick Switch Demo Accounts
  document.querySelectorAll('[data-quick-login]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const [email, pass] = btn.dataset.quickLogin.split('|');
      performLogin(email, pass);
    });
  });

  // Close modal on background click
  document.getElementById('modalOverlay').addEventListener('click', (e) => {
    if (e.target.id === 'modalOverlay') closeModal();
  });

  // Load Taxonomy & Populate Dropdowns
  try {
    state.taxonomy = await api('/api/v1/taxonomy');
    const filterSub = document.getElementById('filterSubCat');
    const dispSub = document.getElementById('dispSubCat');
    for (const group of Object.values(state.taxonomy)) {
      for (const sc of group.subCategories) {
        const opt1 = new Option(`[${sc.code}] ${sc.label}`, sc.code);
        const opt2 = new Option(`[${group.code === 'MANAGED_ASSET' ? 'ASET' : 'ROSOK'}] ${sc.code} — ${sc.label}`, sc.code);
        filterSub.add(opt1);
        dispSub.add(opt2);
      }
    }
  } catch (err) {
    showToast('Gagal memuat taksonomi: ' + err.message, 'error');
  }

  // Filter Events
  document.getElementById('filterClass').addEventListener('change', loadCatalog);
  document.getElementById('filterSubCat').addEventListener('change', loadCatalog);
  document.getElementById('btnRefreshCatalog').addEventListener('click', loadCatalog);

  // Form Login
  document.getElementById('formLogin').addEventListener('submit', (e) => {
    e.preventDefault();
    performLogin(
      document.getElementById('loginEmail').value,
      document.getElementById('loginPassword').value
    );
  });

  // Form Register Bidder
  document.getElementById('formRegisterBidder').addEventListener('submit', async (e) => {
    e.preventDefault();
    try {
      const res = await api('/api/v1/auth/register-bidder', {
        method: 'POST',
        body: JSON.stringify({
          bidder_category: document.getElementById('regCategory').value,
          full_name: document.getElementById('regName').value,
          email: document.getElementById('regEmail').value,
          phone: document.getElementById('regPhone').value,
          password: document.getElementById('regPassword').value,
          company_name: document.getElementById('regCompany').value,
          identity_no: document.getElementById('regIdentity').value,
          b3_license_no: document.getElementById('regB3No').value,
          bank_name: document.getElementById('regBankName').value,
          bank_account_no: document.getElementById('regBankNo').value
        })
      });
      state.token = res.token;
      state.user = res.user;
      localStorage.setItem('auction_token', res.token);
      updateRoleNavigation();
      switchTab('catalog');
      showToast('Pendaftaran berhasil! Status akun menunggu verifikasi KYC Admin Lelang.', 'success');
    } catch (err) {
      showToast(err.message, 'error');
    }
  });

  // Form Create Disposal Internal Dept
  document.getElementById('formCreateDisposal').addEventListener('submit', async (e) => {
    e.preventDefault();
    try {
      await api('/api/v1/internal/disposals', {
        method: 'POST',
        body: JSON.stringify({
          sub_category_code: document.getElementById('dispSubCat').value,
          title: document.getElementById('dispTitle').value,
          asset_tag: document.getElementById('dispAssetTag').value,
          book_value_secret: Number(document.getElementById('dispBookValue').value),
          quantity: Number(document.getElementById('dispQty').value),
          uom: document.getElementById('dispUom').value,
          data_wipe_status: document.getElementById('dispDataWipe').value,
          condition_grade: document.getElementById('dispGrade').value,
          storage_location: document.getElementById('dispLocation').value,
          description: document.getElementById('dispDesc').value
        })
      });
      e.target.reset();
      showToast('Pengajuan disposal berhasil dikirim ke pipeline internal!', 'success');
      loadInternalWorkspace();
    } catch (err) {
      showToast(err.message, 'error');
    }
  });

  // Batch Refund Finance
  document.getElementById('btnBatchRefund').addEventListener('click', async () => {
    try {
      const res = await api('/api/v1/finance/deposits/batch-refund', { method: 'POST' });
      showToast(`Batch refund berhasil diproses untuk ${res.refunded_count} deposit peserta.`, 'success');
      loadSettlementWorkspace();
    } catch (err) {
      showToast(err.message, 'error');
    }
  });

  // Restore Session if Token Exists
  if (state.token) {
    try {
      state.user = await api('/api/v1/auth/me');
    } catch {
      state.token = null;
      localStorage.removeItem('auction_token');
    }
  }

  updateRoleNavigation();
  loadCatalog();
}

window.switchTab = switchTab;
window.closeModal = closeModal;
window.handleBookAanwijzing = handleBookAanwijzing;
window.handleRegisterDeposit = handleRegisterDeposit;
window.handleSubmitSealedBid = handleSubmitSealedBid;
window.handleApproveDept = handleApproveDept;
window.handleVerifyAsset = handleVerifyAsset;
window.openCreateLotModal = openCreateLotModal;
window.handleVerifyDeposit = handleVerifyDeposit;
window.openWeighbridgeModal = openWeighbridgeModal;
window.handleConfirmPayment = handleConfirmPayment;
window.handleCompleteBast = handleCompleteBast;
window.handleCloseLotBidding = handleCloseLotBidding;
window.openRevealHighestBidModal = openRevealHighestBidModal;
window.handleDecideWinner = handleDecideWinner;
window.handleVerifyKyc = handleVerifyKyc;

document.addEventListener('DOMContentLoaded', initApp);
