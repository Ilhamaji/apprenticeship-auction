'use strict';

const state = {
  token: localStorage.getItem('auction_token') || null,
  user: null,
  taxonomy: null,
  rbacMatrix: null,
  entities: [],
  lots: [],
  lastBookCalc: null,
  activeTab: 'catalog'
};

const SVG_ICONS = {
  lock: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="3" y="11" width="18" height="11" rx="2"/><path d="M7 11V7a5 5 0 0 1 10 0v4"/></svg>',
  check: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5"><polyline points="20 6 9 17 4 12"/></svg>',
  cross: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5"><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></svg>',
  star: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2"/></svg>',
  shield: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"/></svg>',
  printer: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polyline points="6 9 6 2 18 2 18 9"/><path d="M6 18H4a2 2 0 0 1-2-2v-5a2 2 0 0 1 2-2h16a2 2 0 0 1 2 2v5a2 2 0 0 1-2 2h-2"/><rect x="6" y="14" width="12" height="8"/></svg>',
  scale: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><line x1="12" y1="3" x2="12" y2="21"/><path d="M5 7h14"/><path d="M3 14h4l-2-7z"/><path d="M17 14h4l-2-7z"/></svg>',
  calendar: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="3" y="4" width="18" height="18" rx="2"/><line x1="16" y1="2" x2="16" y2="6"/><line x1="8" y1="2" x2="8" y2="6"/><line x1="3" y1="10" x2="21" y2="10"/></svg>',
  camera: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M23 19a2 2 0 0 1-2 2H3a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h4l2-3h6l2 3h4a2 2 0 0 1 2 2z"/><circle cx="12" cy="13" r="4"/></svg>',
  alert: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M10.29 3.86L1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0z"/><line x1="12" y1="9" x2="12" y2="13"/><line x1="12" y1="17" x2="12.01" y2="17"/></svg>'
};

function initHoverToasts() {
  const tip = document.getElementById('hoverToastFloat');
  if (!tip) return;
  let activeTarget = null;

  const positionTip = (el) => {
    const rect = el.getBoundingClientRect();
    const tipRect = tip.getBoundingClientRect();
    let left = rect.left + rect.width / 2 - tipRect.width / 2;
    let top = rect.top - tipRect.height - 8;
    if (top < 8) top = rect.bottom + 8;
    if (left < 8) left = 8;
    if (left + tipRect.width > window.innerWidth - 8) {
      left = window.innerWidth - tipRect.width - 8;
    }
    tip.style.left = `${Math.round(left)}px`;
    tip.style.top = `${Math.round(top)}px`;
  };

  const showFor = (el) => {
    const msg = el?.getAttribute('data-hover-toast');
    if (!msg) return;
    activeTarget = el;
    tip.textContent = msg;
    tip.classList.remove('hidden');
    positionTip(el);
  };

  const hideTip = () => {
    activeTarget = null;
    tip.classList.add('hidden');
  };

  document.addEventListener('mouseover', (e) => {
    const target = e.target.closest('[data-hover-toast]');
    if (target && target !== activeTarget) showFor(target);
  });
  document.addEventListener('mouseout', (e) => {
    if (!activeTarget) return;
    const next = e.relatedTarget?.closest?.('[data-hover-toast]');
    if (next !== activeTarget) {
      if (next) showFor(next);
      else hideTip();
    }
  });
  document.addEventListener('focusin', (e) => {
    const target = e.target.closest('[data-hover-toast]');
    if (target) showFor(target);
  });
  document.addEventListener('focusout', hideTip);
  window.addEventListener('scroll', hideTip, { passive: true });
}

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
      <div style="margin-top:4px;font-size:11.5px;color:#475569;">Pilih akun simulasi pada bar atas atau login pada tab <em>Login &amp; Registrasi</em>.</div>
    `;
    btnInternal.classList.add('hidden');
    btnSettlement.classList.add('hidden');
    btnAdmin.classList.add('hidden');
    return;
  }

  const bp = u.bidder_profile;
  const verBadges =
    u.user_type === 'EXTERNAL'
      ? ` <span class="badge ${u.email_verified ? 'badge-success' : 'badge-warning'}" data-hover-toast="Status verifikasi OTP Email (${u.email_verified ? 'Terverifikasi' : 'Belum OTP'})">${u.email_verified ? 'Email ✓' : 'Email Pending'}</span> <span class="badge ${u.whatsapp_verified ? 'badge-success' : 'badge-warning'}" data-hover-toast="Status verifikasi WhatsApp aktif (${escapeHtml(u.whatsapp_number || u.phone || '-')})">${u.whatsapp_verified ? 'WA ✓' : 'WA Wajib'}</span>`
      : '';
  const extraBadge =
    u.user_type === 'EXTERNAL' && bp
      ? `Tipe: <strong>${escapeHtml(bp.vendor_type)}</strong> | KYC: <strong>${escapeHtml(bp.kyc_status)}</strong> | Skor: <strong>${bp.performance_score ?? 100}</strong>${verBadges}`
      : `Unit: <strong>${escapeHtml(u.department ? u.department.name : 'Korporat')}</strong>`;

  panel.innerHTML = `
    <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;">
      <strong>${escapeHtml(u.full_name)}</strong>
      <button class="btn btn-sm btn-danger" id="btnLogout">Keluar</button>
    </div>
    <div style="font-size:11.5px;margin-top:3px;color:#097174;">Role: <strong>${escapeHtml(u.role)}</strong></div>
    <div style="font-size:11.5px;color:#475569;margin-top:2px;">${extraBadge}</div>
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
  const canOpenAdminTab = ['AUCTION_ADMIN', 'SCM_COORDINATOR', 'LOA_DIRECTOR', 'FINANCE_OFFICER'].includes(u.role);
  const canSettlement = isInternal || u.user_type === 'EXTERNAL';

  btnInternal.classList.toggle('hidden', !isInternal);
  btnSettlement.classList.toggle('hidden', !canSettlement);
  btnAdmin.classList.toggle('hidden', !canOpenAdminTab);
  syncOAuthPanel();
}

// ============================================================================
// TAB 1: KATALOG WRITE-OFF DEADSTOCK, ASSET & BARANG ROSOK
// ============================================================================

async function loadCatalog() {
  try {
    const qs = new URLSearchParams();
    const itemClass = document.getElementById('filterClass')?.value;
    const subCat = document.getElementById('filterSubCat')?.value;
    const entityId = document.getElementById('filterEntity')?.value;
    const auctionModel = document.getElementById('filterModel')?.value;
    const status = document.getElementById('filterStatus')?.value;
    const search = document.getElementById('filterSearch')?.value;

    if (itemClass) qs.set('item_class', itemClass);
    if (subCat) qs.set('sub_category_code', subCat);
    if (entityId) qs.set('entity_id', entityId);
    if (auctionModel) qs.set('auction_model', auctionModel);
    if (status) qs.set('status', status);
    if (search) qs.set('search', search);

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

function getClassBadgeClass(itemClass) {
  if (itemClass === 'WRITE_OFF_DEADSTOCK') return 'badge-writeoff';
  if (itemClass === 'MANAGED_ASSET') return 'badge-asset';
  return 'badge-scrap';
}

function renderLotsGrid(lots) {
  const grid = document.getElementById('lotsGrid');
  if (!lots.length) {
    grid.innerHTML = `<div class="card" style="grid-column:1/-1;"><p class="muted">Tidak ada lot lelang pada filter ini.</p></div>`;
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

      const photos = lot.media_gallery?.photos || [];
      const videoUrl = lot.media_gallery?.video_url;

      return `
        <article class="card lot-card">
          <div>
            <div class="lot-header-badges">
              <span class="badge ${getClassBadgeClass(lot.item_class)}">
                ${escapeHtml(lot.lot_number)} • ${escapeHtml(lot.item_class_label)}
              </span>
              <span class="badge ${lot.status === 'BIDDING_OPEN' ? 'badge-open' : 'badge-closed'}" data-hover-toast="Status lelang: Open (bisa kirim bid terenkripsi) / Closed (menunggu pembukaan bersama)">
                ${lot.status === 'BIDDING_OPEN' ? 'OPEN' : escapeHtml(lot.status)}
              </span>
              <span class="badge badge-vault icon-badge" data-hover-toast="Zero-Knowledge AES-256-GCM: Nominal bid tersembunyi dari admin/internal saat Open">${SVG_ICONS.lock}<span>${escapeHtml(lot.auction_model)}</span></span>
              ${lot.csr_allocation === 'CSR_SEBAGIAN' ? `<span class="badge badge-csr" data-hover-toast="Sebagian stok disalurkan CSR dan sisanya dilelang komersial">CSR SEBAGIAN</span>` : ''}
              ${lot.requires_b3_license ? `<span class="badge badge-b3 icon-badge" data-hover-toast="Khusus pengumpul berizin Limbah B3 KLHK aktif">${SVG_ICONS.alert}<span>IZIN B3</span></span>` : ''}
              ${lot.auto_extend_enabled ? `<span class="badge badge-asset" data-hover-toast="Auto-Extend Anti-Sniping: otomatis perpanjang waktu jika ada bid di menit akhir">AUTO-EXTEND</span>` : ''}
            </div>

            <h3 class="lot-title">${escapeHtml(lot.lot_title)}</h3>
            <div class="lot-subline">
              ${escapeHtml(lot.entity_name)} • ${escapeHtml(lot.sub_category_label)}
            </div>
            <p class="lot-desc">${escapeHtml(lot.description)}</p>

            <div class="meta-grid" style="margin-top:10px;">
              <div class="meta-item">
                <span>Harga Pembuka (HPS / Floor)</span>
                <strong>${lot.floor_price ? fmtIDR(lot.floor_price) + uomSuffix : 'Blind Reserve'}</strong>
              </div>
              <div class="meta-item">
                <span>Kelipatan Penawaran</span>
                <strong>${lot.bid_increment > 1 ? fmtIDR(lot.bid_increment) + uomSuffix : 'Bebas (>= Floor)'}</strong>
              </div>
              <div class="meta-item">
                <span>Estimasi Kuantitas / Berat</span>
                <strong>${Number(lot.estimated_qty).toLocaleString('id-ID')} ${escapeHtml(lot.pricing_uom)}</strong>
              </div>
              <div class="meta-item">
                <span>Uang Jaminan (Deposit)</span>
                <strong>${fmtIDR(lot.deposit_amount)}</strong>
              </div>
            </div>

            <div style="font-size:11.5px;color:#334155;margin-top:8px;">
              <strong>Kelayakan:</strong> ${escapeHtml(lot.condition_status || 'As-Is Where-Is')}
            </div>

            ${
              photos.length || videoUrl
                ? `<div class="media-pill-row">
                    ${photos.length ? `<span class="media-pill icon-badge" data-hover-toast="Tersedia ${photos.length} foto inspeksi kondisi lot aktual">${SVG_ICONS.camera}<span>${photos.length} Foto</span></span>` : ''}
                    ${videoUrl ? `<span class="media-pill icon-badge" data-hover-toast="Video walkthrough barang tersedia sebelum survei">${SVG_ICONS.check}<span>Video</span></span>` : ''}
                  </div>`
                : ''
            }

            ${
              attrs
                ? `<ul style="margin:8px 0 0 0;padding-left:18px;font-size:11.5px;color:#475569;">${attrs}</ul>`
                : ''
            }
            <div style="font-size:11.5px;color:#475569;margin-top:8px;">
              Lokasi: ${escapeHtml(lot.storage_location)} | Tutup: ${new Date(lot.bidding_close_at).toLocaleString('id-ID')}
              ${lot.auto_extend_count > 0 ? ` (Diperpanjang ${lot.auto_extend_count}x)` : ''}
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
    return `<div class="bid-form-box"><span class="muted">Login sebagai <strong>Buyer</strong> untuk booking survei lokasi, setor deposit, dan memasang penawaran terenkripsi.</span></div>`;
  }

  if (u.role === 'AUCTION_ADMIN') {
    const meta = lot.admin_meta || {};
    return `
      <div class="sealed-box" style="background:#eef2ff;border-color:#c7d2fe;border-left-color:#4338ca;">
        <div><strong>Zero-Knowledge Lock (${escapeHtml(meta.encryption_status || 'LOCKED')}):</strong> <strong>${meta.sealed_participants_count || 0}</strong> penawaran terenkripsi. Nilai bid tidak terlihat hingga Pembukaan Bersama.</div>
        <div style="margin-top:6px;">
          <button class="btn btn-sm btn-vault" onclick="switchTab('admin')">Panel Pembukaan Harga Bersama &rarr;</button>
        </div>
      </div>
    `;
  }

  if (u.user_type === 'INTERNAL') {
    return `
      <div class="bid-form-box">
        <div style="font-size:12px;color:#334155;">
          <strong>Mode Internal (${escapeHtml(u.role)}):</strong> Nilai penawaran peserta terenkripsi (Zero-Knowledge) dan tidak dapat dilihat hingga Pembukaan Harga Bersama.
          ${lot.official_award ? `<div style="margin-top:6px;color:#15803d;"><strong>Pemenang Resmi:</strong> ${escapeHtml(lot.official_award.winner_name)} (${fmtIDR(lot.official_award.gross_amount)})</div>` : ''}
        </div>
      </div>
    `;
  }

  if (u.bidder_profile?.vendor_type === 'SUPPLIER') {
    return `
      <div class="bid-form-box">
        <div style="font-size:12px;color:#92400e;">
          <strong>Akun Supplier / Kontraktor:</strong> Hak akses akun Anda dipisahkan khusus untuk <em>Tender Project</em>. Pemasangan penawaran lelang jual aset/deadstock dibatasi hanya untuk akun bertipe <strong>Buyer</strong>.
        </div>
      </div>
    `;
  }

  const part = lot.my_participation || {};
  const reg = part.registration;
  const myBid = part.my_bid;
  const myResult = part.my_result;
  const aan = part.aanwijzing_booking;

  let html = '';

  if (myResult) {
    if (myResult.is_winner) {
      html += `<div class="sealed-box" style="margin-bottom:8px;"><strong>SELAMAT! Anda Ditetapkan Sebagai Pemenang Lot Ini.</strong><br/>Buka tab <em>GA Survei, Deposit Finance &amp; SPK/BAST/SJ</em> untuk cetak SPK &amp; pelunasan.</div>`;
    } else {
      html += `<div class="bid-form-box" style="margin-bottom:8px;"><strong>Lelang Selesai:</strong> ${escapeHtml(myResult.message)}</div>`;
    }
  }

  if (myBid && myBid.submitted) {
    html += `
      <div class="sealed-box" style="margin-bottom:8px;">
        <div><strong>Penawaran Pribadi Terenkripsi (Revisi #${myBid.revision_no}):</strong></div>
        <div style="font-size:15px;font-weight:700;color:#097174;margin:2px 0;">
          ${fmtIDR(myBid.amount)} ${['KG', 'TON', 'PCS'].includes(lot.pricing_uom) ? `/ ${lot.pricing_uom} (Est. Total: ${fmtIDR(myBid.estimated_total_value)})` : ''}
        </div>
        <div style="font-size:11px;color:#334155;">
          Nilai bid peserta lain disembunyikan (Zero-Knowledge AES-256-GCM) hingga pembukaan bersama.
        </div>
        <span class="hash-code">Receipt SHA-256: ${escapeHtml(myBid.receipt_hash)}</span>
      </div>
    `;
  }

  if (lot.status !== 'BIDDING_OPEN') {
    return html || `<div class="bid-form-box"><span class="muted">Status Lot: ${escapeHtml(lot.status)}. Menunggu Pembukaan Harga Bersama.</span></div>`;
  }

  const aanHtml = aan
    ? `<div style="font-size:11.5px;color:#097174;margin-bottom:8px;" data-hover-toast="Jadwal pendampingan General Affairs untuk meninjau contoh barang di gudang">Survei GA (${escapeHtml(aan.ga_status)}): <strong>${escapeHtml(aan.visit_date)}</strong> • <code>${escapeHtml(aan.qr_pass_token)}</code></div>`
    : `<button class="icon-btn" style="margin-bottom:8px;width:100%;justify-content:center;" data-hover-toast="Booking slot survei fisik gudang bersama petugas General Affairs sebelum menawar" onclick="openSurveyBookingModal('${lot.id}', '${escapeHtml(lot.lot_number)}', '${escapeHtml(lot.storage_location)}')">${SVG_ICONS.calendar}<span>Booking Survei GA</span></button>`;

  if (!reg) {
    return `
      ${html}
      <div class="bid-form-box">
        ${aanHtml}
        <button class="btn btn-primary" style="width:100%;" onclick="handleRegisterDeposit('${lot.id}', ${lot.deposit_amount})">
          Daftar Lot &amp; Setor Jaminan (${fmtIDR(lot.deposit_amount)})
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
        <div style="font-size:11.5px;margin-top:4px;" class="muted">Menunggu verifikasi Finance (VA: <code>${escapeHtml(reg.va_number)}</code>).</div>
      </div>
    `;
  }

  if (myBid && lot.bid_revision_policy === 'SINGLE_FINAL_BID') {
    return html;
  }

  const uomHint = ['KG', 'TON', 'PCS'].includes(lot.pricing_uom)
    ? `Nominal / ${lot.pricing_uom} (Kelipatan ${fmtIDR(lot.bid_increment)})`
    : `Total Bid (${lot.pricing_uom}, kelipatan ${fmtIDR(lot.bid_increment)})`;

  return `
    ${html}
    <div class="bid-form-box">
      ${aanHtml}
      <div style="font-size:11.5px;font-weight:700;color:#15803d;margin-bottom:6px;">Deposit ELIGIBLE — Pasang Penawaran Terenkripsi</div>
      <div style="display:flex;gap:6px;">
        <input type="number" id="bidInput-${lot.id}" placeholder="${uomHint}" min="1" step="${lot.bid_increment > 1 ? lot.bid_increment : 1}" />
        <button class="btn btn-primary" onclick="handleSubmitSealedBid('${lot.id}', '${lot.lot_number}', '${lot.pricing_uom}', ${lot.estimated_qty}, ${lot.bid_increment})">
          ${myBid ? 'Naikkan Bid' : 'Kirim Bid'}
        </button>
      </div>
    </div>
  `;
}

function openSurveyBookingModal(lotId, lotNumber, locationText) {
  const tomorrow = new Date(Date.now() + 24 * 3600 * 1000).toISOString().slice(0, 10);
  openModal(`
    <h3>Booking Jadwal Survei Lokasi (${escapeHtml(lotNumber)})</h3>
    <p class="muted">Lokasi: <strong>${escapeHtml(locationText)}</strong> (akan didampingi petugas General Affairs).</p>
    <div class="stack-form">
      <div class="row-2">
        <label>Tanggal Kunjungan Survei
          <input type="date" id="surDate" value="${tomorrow}" required />
        </label>
        <label>Slot Jam Kunjungan
          <select id="surSlot">
            <option value="09:00 - 11:00 WIB">09:00 - 11:00 WIB</option>
            <option value="13:00 - 15:00 WIB">13:00 - 15:00 WIB</option>
          </select>
        </label>
      </div>
      <div class="row-2">
        <label>Nama Perwakilan Survei
          <input type="text" id="surVisitor" value="${escapeHtml(state.user?.full_name || '')}" required />
        </label>
        <label>No. HP / WhatsApp
          <input type="text" id="surPhone" value="${escapeHtml(state.user?.phone || '')}" required />
        </label>
      </div>
      <label>Catatan Keperluan Survei
        <input type="text" id="surNotes" value="Cek produk contoh & akses muat armada" />
      </label>
      <div style="display:flex;justify-content:flex-end;gap:8px;margin-top:10px;">
        <button class="btn btn-outline" onclick="closeModal()">Batal</button>
        <button class="btn btn-primary" id="btnConfirmSurvey">Konfirmasi Jadwal Survei GA</button>
      </div>
    </div>
  `);

  document.getElementById('btnConfirmSurvey').onclick = async () => {
    try {
      const res = await api(`/api/v1/bidder/lots/${lotId}/aanwijzing`, {
        method: 'POST',
        body: JSON.stringify({
          visit_date: document.getElementById('surDate').value,
          visit_slot: document.getElementById('surSlot').value,
          visitor_name: document.getElementById('surVisitor').value,
          visitor_phone: document.getElementById('surPhone').value,
          notes: document.getElementById('surNotes').value
        })
      });
      closeModal();
      showToast(`Jadwal survei terdaftar! Pass GA: ${res.qr_pass_token}`, 'success');
      loadCatalog();
    } catch (err) {
      showToast(err.message, 'error');
    }
  };
}

async function handleRegisterDeposit(lotId, amount) {
  try {
    await api(`/api/v1/bidder/lots/${lotId}/register-deposit`, {
      method: 'POST',
      body: JSON.stringify({})
    });
    showToast(`Deposit ${fmtIDR(amount)} dikirim! Verifikasi via akun Finance untuk mengaktifkan bidding.`, 'success');
    loadCatalog();
  } catch (err) {
    showToast(err.message, 'error');
  }
}

function handleSubmitSealedBid(lotId, lotNumber, uom, estQty, bidIncrement) {
  const input = document.getElementById(`bidInput-${lotId}`);
  const amount = Math.trunc(Number(input?.value || 0));
  if (!amount || amount <= 0) {
    return showToast('Masukkan nominal penawaran Rupiah yang valid.', 'error');
  }
  const estTotal = ['KG', 'TON', 'PCS'].includes(uom) ? Math.round(amount * estQty) : amount;

  openModal(`
    <h3>Konfirmasi Penawaran Terenkripsi (${escapeHtml(lotNumber)})</h3>
    <p class="muted">Penawaran dienkripsi <strong>AES-256-GCM Zero-Knowledge</strong>. Jika dikirim di detik akhir, timer lot otomatis diperpanjang (anti-sniping).</p>
    <div class="meta-grid" style="margin:12px 0;">
      <div class="meta-item"><span>Nominal Tawaran</span><strong>${fmtIDR(amount)} ${['KG', 'TON', 'PCS'].includes(uom) ? '/ ' + uom : ''}</strong></div>
      <div class="meta-item"><span>Estimasi Nilai Total (${estQty} ${uom})</span><strong>${fmtIDR(estTotal)}</strong></div>
      <div class="meta-item"><span>Kelipatan Lot</span><strong>${bidIncrement > 1 ? fmtIDR(bidIncrement) : 'Bebas'}</strong></div>
      <div class="meta-item"><span>Proteksi</span><strong>Zero-Knowledge Lock</strong></div>
    </div>
    <div style="display:flex;justify-content:flex-end;gap:8px;margin-top:16px;">
      <button class="btn btn-outline" onclick="closeModal()">Batal</button>
      <button class="btn btn-primary" id="btnConfirmSealedBid">Kunci &amp; Kirim Bid</button>
    </div>
  `);

  document.getElementById('btnConfirmSealedBid').onclick = async () => {
    try {
      const res = await api(`/api/v1/bidder/lots/${lotId}/bids`, {
        method: 'POST',
        body: JSON.stringify({ amount })
      });
      closeModal();
      showToast(
        res.auto_extended
          ? 'Penawaran terkunci & timer lot otomatis diperpanjang (Auto-Extend)!'
          : 'Penawaran berhasil dienkripsi & dikunci!',
        'success'
      );
      loadCatalog();
    } catch (err) {
      showToast(err.message, 'error');
    }
  };
}

// ============================================================================
// TAB 2: TAKSONOMI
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
                    ${sc.requiresBookWeightCalc ? '<span class="badge badge-writeoff">Kalkulasi Berat by Kg</span> ' : ''}
                    ${sc.requiresDataWipe ? '<span class="badge badge-asset">Wajib Data-Wipe TI</span> ' : ''}
                    ${sc.requiresB3License ? '<span class="badge badge-b3">Wajib Izin Limbah B3</span> ' : ''}
                    ${!sc.requiresDataWipe && !sc.requiresB3License && !sc.requiresBookWeightCalc ? '<span class="muted">Standar Katalog</span>' : ''}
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

  renderRbacMatrixView();
}

async function renderRbacMatrixView() {
  const wrap = document.getElementById('rbacMatrixWrap');
  if (!wrap) return;
  try {
    if (!state.rbacMatrix) {
      state.rbacMatrix = await api('/api/v1/rbac/matrix');
    }
    const matrix = state.rbacMatrix;
    const cols = [
      { keys: ['inventory:create_disposal'], label: 'Write-Off' },
      { keys: ['loa:create', 'loa:act_manager', 'loa:act_gm', 'loa:act_director'], label: 'LOA' },
      { keys: ['survey:book', 'survey:manage_ga'], label: 'Survei' },
      { keys: ['bid:submit_encrypted'], label: 'Bid' },
      { keys: ['bid:open_joint_ceremony'], label: 'Buka Bid' },
      { keys: ['audit:read_ip_chain'], label: 'Audit IP' }
    ];

    const renderCell = (roleObj, col) => {
      const matched = col.keys.filter((k) => roleObj.permissions.includes(k));
      const allowed = matched.length > 0;
      const isZeroKnowledge =
        col.keys.includes('bid:open_joint_ceremony') &&
        (roleObj.code === 'AUCTION_ADMIN' || roleObj.hard_denies.some((d) => d.includes('BIDDING_OPEN')));
      if (isZeroKnowledge && allowed) {
        return `<span class="rbac-chip lock" data-hover-toast="${escapeHtml(roleObj.code)}: Zero-Knowledge Gate — buka bid hanya saat BIDDING_CLOSED + PIN Step-Up &amp; 2 Saksi">${SVG_ICONS.lock}</span>`;
      }
      if (allowed) {
        const permDesc = matched
          .map((k) => `${k} (${matrix.permission_catalog[k] || k})`)
          .join('; ');
        return `<span class="rbac-chip allow" data-hover-toast="Diizinkan: ${escapeHtml(permDesc)}">${SVG_ICONS.check}</span>`;
      }
      const denyNote = roleObj.hard_denies?.length ? roleObj.hard_denies[0] : 'Di luar scope role ini (HTTP 403)';
      return `<span class="rbac-chip deny" data-hover-toast="Ditolak RBAC (${escapeHtml(col.label)}): ${escapeHtml(denyNote)}">${SVG_ICONS.cross}</span>`;
    };

    wrap.innerHTML = `
      <table class="rbac-matrix-table">
        <thead>
          <tr>
            <th>Role &amp; Scope</th>
            ${cols.map((c) => `<th>${escapeHtml(c.label)}</th>`).join('')}
          </tr>
        </thead>
        <tbody>
          ${matrix.roles
            .map(
              (r) => `
            <tr>
              <td>
                <strong data-hover-toast="${escapeHtml(r.description)}">${escapeHtml(r.code)}</strong>
                <span class="badge ${r.user_type === 'EXTERNAL' ? 'badge-writeoff' : 'badge-closed'}" style="margin-left:4px;">${escapeHtml(r.scope)}</span><br/>
                <span class="muted">${escapeHtml(r.label)}</span>
              </td>
              ${cols.map((c) => `<td>${renderCell(r, c)}</td>`).join('')}
            </tr>
          `
            )
            .join('')}
        </tbody>
      </table>
      <div style="margin-top:10px;font-size:11.5px;color:#475569;">
        <strong>Syarat Onboarding Eksternal:</strong> ${matrix.onboarding_requirements.map((req) => `<code>${escapeHtml(req)}</code>`).join(' &rarr; ')}
      </div>
    `;
  } catch (err) {
    wrap.innerHTML = `<p class="muted">${escapeHtml(err.message)}</p>`;
  }
}

// ============================================================================
// TAB 3: SCM WRITE-OFF, KALKULATOR BERAT BUKU & LOA DOCAPPROVAL
// ============================================================================

async function runBookWeightCalculator() {
  try {
    const res = await api('/api/v1/tools/book-weight-calc', {
      method: 'POST',
      body: JSON.stringify({
        length_cm: Number(document.getElementById('calcLen').value),
        width_cm: Number(document.getElementById('calcWid').value),
        pages: Number(document.getElementById('calcPages').value),
        paper_gsm: Number(document.getElementById('calcPaperGsm').value),
        cover_gsm: Number(document.getElementById('calcCoverGsm').value),
        stock_qty: Number(document.getElementById('calcStock').value)
      })
    });
    state.lastBookCalc = res;
    document.getElementById('bookCalcResultText').innerHTML = `
      <strong>Hasil Kalkulasi:</strong> Berat/buku = <strong>${res.per_book_kg} KG</strong> | Stok Riil = <strong>${res.real_stock_qty.toLocaleString('id-ID')} eks</strong> ${
        res.stock_minus_zeroed ? '<span class="badge badge-warning">Stok Minus Dinolkan</span>' : ''
      } | Total Berat = <strong style="color:#097174;font-size:15px;">${res.total_weight_kg.toLocaleString('id-ID')} KG</strong>
    `;
  } catch (err) {
    showToast(err.message, 'error');
  }
}

function applyCalcToDisposalForm() {
  if (!state.lastBookCalc) {
    return showToast('Klik Hitung Berat KG terlebih dahulu.', 'error');
  }
  document.getElementById('dispSubCat').value = 'WDS-BOOK';
  document.getElementById('dispQty').value = state.lastBookCalc.total_weight_kg;
  document.getElementById('dispUom').value = 'KG';
  showToast('Hasil kalkulasi berat buku disalin ke form Pengajuan Write-Off!', 'success');
}

async function loadInternalWorkspace() {
  if (!state.user || state.user.user_type !== 'INTERNAL') return;
  try {
    const [items, approvals] = await Promise.all([
      api('/api/v1/internal/items'),
      api('/api/v1/internal/doc-approvals')
    ]);
    const role = state.user.role;
    const wrap = document.getElementById('internalItemsList');

    wrap.innerHTML = `
      <table>
        <thead>
          <tr>
            <th>No. Tiket &amp; Entity</th>
            <th>Kategori &amp; Nama Objek</th>
            <th>Model &amp; CSR</th>
            <th>Status Pipeline</th>
            <th>Aksi (${escapeHtml(role)})</th>
          </tr>
        </thead>
        <tbody>
          ${items
            .map((it) => {
              let actionBtn = '<span class="muted">-</span>';
              if (it.status === 'CSR_ALLOCATED') {
                actionBtn = '<span class="badge badge-csr">Dialokasikan CSR Penuh</span>';
              } else if (
                it.request_status === 'WAITING_DEPT_APPROVAL' &&
                ['DEPT_APPROVER', 'SCM_COORDINATOR', 'AUCTION_ADMIN'].includes(role)
              ) {
                actionBtn = `<button class="btn btn-sm btn-primary" onclick="handleApproveDept('${it.id}')">Approve Dept</button>`;
              } else if (
                it.request_status === 'WAITING_ASSET_VERIFICATION' &&
                ['ASSET_OFFICER', 'SCM_COORDINATOR', 'AUCTION_ADMIN'].includes(role)
              ) {
                actionBtn = `<button class="btn btn-sm btn-secondary" onclick="handleVerifyAsset('${it.id}', '${it.sub_category_code}')">Verifikasi Fisik</button>`;
              } else if (
                it.status === 'READY_FOR_LOT' &&
                ['ASSET_OFFICER', 'SCM_COORDINATOR', 'AUCTION_ADMIN'].includes(role)
              ) {
                actionBtn = `<button class="btn btn-sm btn-vault" onclick="openCreateLotModal('${it.id}', '${escapeHtml(it.title)}', '${it.uom}')">Rakit Lot &amp; HPS</button>`;
              }
              return `
                <tr>
                  <td><strong>${escapeHtml(it.request_no)}</strong><br/><span class="muted">${escapeHtml(it.entity_name)}</span></td>
                  <td>
                    <span class="badge ${getClassBadgeClass(it.item_class)}">${escapeHtml(it.sub_category_code)}</span>
                    ${it.requires_b3_license ? '<span class="badge badge-b3">B3</span>' : ''}
                    <div style="font-weight:600;margin-top:3px;">${escapeHtml(it.title)}</div>
                    <span class="muted">${Number(it.quantity).toLocaleString('id-ID')} ${escapeHtml(it.uom)} • ${escapeHtml(it.storage_location)}</span>
                  </td>
                  <td>
                    <span class="badge badge-vault">${escapeHtml(it.auction_model || 'TERPUSAT')}</span><br/>
                    <span class="muted">CSR: ${escapeHtml(it.csr_allocation || 'NONE')}</span>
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

    // Render DocApprovals LOA
    const apvWrap = document.getElementById('docApprovalsWrap');
    apvWrap.innerHTML = `
      <table>
        <thead>
          <tr>
            <th>Ref DocApproval</th>
            <th>Dokumen &amp; Jenis</th>
            <th>Nilai Estimasi / HPS</th>
            <th>Alur LOA (Manager &rarr; GM &rarr; Direksi/MD)</th>
            <th>Status &amp; Aksi</th>
          </tr>
        </thead>
        <tbody>
          ${approvals
            .map((a) => {
              const currentStep = a.required_steps[a.current_step_index];
              const canAct =
                a.overall_status === 'PENDING' &&
                currentStep &&
                (role === currentStep.role || role === 'AUCTION_ADMIN');

              const stepperHtml = a.required_steps
                .map((st, idx) => {
                  const cls =
                    st.status === 'APPROVED'
                      ? 'done'
                      : st.status === 'REJECTED'
                        ? 'rejected'
                        : idx === a.current_step_index && a.overall_status === 'PENDING'
                          ? 'current'
                          : '';
                  return `<span class="loa-step-pill ${cls}">${escapeHtml(st.label)}: ${escapeHtml(st.status)}</span>`;
                })
                .join(' &rarr; ');

              return `
                <tr>
                  <td><code>${escapeHtml(a.doc_approval_ref)}</code><br/><span class="badge badge-open">${escapeHtml(a.external_sync_status)}</span></td>
                  <td><strong>${escapeHtml(a.title)}</strong><br/><span class="muted">${escapeHtml(a.doc_type)} • Target: ${escapeHtml(a.target_id)}</span></td>
                  <td><strong>${fmtIDR(a.amount_idr)}</strong></td>
                  <td><div class="loa-stepper">${stepperHtml}</div></td>
                  <td>
                    <span class="badge ${a.overall_status === 'APPROVED' ? 'badge-success' : a.overall_status === 'REJECTED' ? 'badge-danger' : 'badge-warning'}">${escapeHtml(a.overall_status)}</span>
                    ${
                      canAct
                        ? `<div style="display:flex;gap:4px;margin-top:6px;">
                            <button class="btn btn-sm btn-primary" onclick="handleDocApprovalAction('${a.id}', 'APPROVE')">Setujui</button>
                            <button class="btn btn-sm btn-danger" onclick="handleDocApprovalAction('${a.id}', 'REJECT')">Tolak</button>
                          </div>`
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
  } catch (err) {
    showToast(err.message, 'error');
  }
}

async function handleDocApprovalAction(approvalId, action) {
  try {
    await api(`/api/v1/internal/doc-approvals/${approvalId}/action`, {
      method: 'POST',
      body: JSON.stringify({ action })
    });
    showToast(`Aksi ${action} pada DocApproval LOA berhasil dicatat.`, 'success');
    loadInternalWorkspace();
  } catch (err) {
    showToast(err.message, 'error');
  }
}

function openNewDocApprovalModal() {
  const firstLot = state.lots[0];
  openModal(`
    <h3>Ajukan Approval Berjenjang LOA (DocApproval)</h3>
    <p class="muted">Menentukan tingkat LOA otomatis: &le;50 Jt (Manager), &le;250 Jt (Manager &rarr; GM), &gt;250 Jt atau Pengajuan HPS (Manager &rarr; GM &rarr; Direksi/MD).</p>
    <div class="stack-form">
      <label>Jenis Dokumen LOA
        <select id="apvDocType">
          <option value="HPS_PROPOSAL">Pengajuan HPS ke MD (HPS_PROPOSAL)</option>
          <option value="AUCTION_TERMS">Ketentuan Lelang Write-Off</option>
          <option value="WINNER_AWARD_LOA">Penetapan Pemenang LOA</option>
        </select>
      </label>
      <label>Target ID Lot / Referensi
        <input type="text" id="apvTargetId" value="${escapeHtml(firstLot?.id || 'lot-201')}" required />
      </label>
      <label>Judul Pengajuan Approval
        <input type="text" id="apvTitle" value="Pengajuan HPS Write-Off Deadstock Tambahan" required />
      </label>
      <label>Nilai Transaksi / HPS Total (IDR)
        <input type="number" id="apvAmount" value="300000000" min="1" required />
      </label>
      <div style="display:flex;justify-content:flex-end;gap:8px;margin-top:10px;">
        <button class="btn btn-outline" onclick="closeModal()">Batal</button>
        <button class="btn btn-primary" id="btnSubmitDocApproval">Kirim ke DocApproval LOA</button>
      </div>
    </div>
  `);

  document.getElementById('btnSubmitDocApproval').onclick = async () => {
    try {
      await api('/api/v1/internal/doc-approvals', {
        method: 'POST',
        body: JSON.stringify({
          doc_type: document.getElementById('apvDocType').value,
          target_id: document.getElementById('apvTargetId').value,
          title: document.getElementById('apvTitle').value,
          amount_idr: Number(document.getElementById('apvAmount').value)
        })
      });
      closeModal();
      showToast('Dokumen LOA berhasil dibuat & disinkronkan ke DocApproval!', 'success');
      loadInternalWorkspace();
    } catch (err) {
      showToast(err.message, 'error');
    }
  };
}

async function handleApproveDept(itemId) {
  try {
    await api(`/api/v1/internal/items/${itemId}/approve-dept`, { method: 'POST' });
    showToast('Pengajuan disetujui.', 'success');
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
    showToast('Item terverifikasi & siap dirakit menjadi Lot Lelang!', 'success');
    loadInternalWorkspace();
  } catch (err) {
    showToast(err.message, 'error');
  }
}

function openCreateLotModal(itemId, itemTitle, defaultUom) {
  openModal(`
    <h3>Rakit &amp; Tayangkan Lot Lelang Baru</h3>
    <p class="muted">Objek: <strong>${itemTitle}</strong></p>
    <div class="stack-form">
      <label>Judul Tayang Lot
        <input type="text" id="lotModalTitle" value="${itemTitle}" />
      </label>
      <div class="row-2">
        <label>Harga Pembuka / Floor (IDR / ${defaultUom})
          <input type="number" id="lotModalFloor" value="4000" min="1" />
        </label>
        <label>Harga Limit Rahasia / HPS (IDR / ${defaultUom})
          <input type="number" id="lotModalReserve" value="4800" min="1" />
        </label>
      </div>
      <div class="row-2">
        <label>Kelipatan Penawaran (Increment IDR)
          <input type="number" id="lotModalIncrement" value="250" min="1" />
        </label>
        <label>Uang Jaminan Wajib (Deposit IDR)
          <input type="number" id="lotModalDeposit" value="2000000" min="1" />
        </label>
      </div>
      <div class="row-2">
        <label>Visibilitas Harga Pembuka
          <select id="lotModalVis">
            <option value="SHOW_FLOOR_PRICE">Tampilkan Floor Price</option>
            <option value="HIDDEN_RESERVE_PRICE">Sembunyikan (Pure Blind Reserve)</option>
          </select>
        </label>
        <label>Anti-Sniping Auto-Extend
          <select id="lotModalAutoExt">
            <option value="true">Aktif (+3 menit di detik akhir)</option>
            <option value="false">Nonaktif</option>
          </select>
        </label>
      </div>
      <div style="display:flex;justify-content:flex-end;gap:8px;margin-top:10px;">
        <button class="btn btn-outline" onclick="closeModal()">Batal</button>
        <button class="btn btn-primary" id="btnConfirmCreateLot">Tayangkan ke Katalog</button>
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
          bid_increment: Number(document.getElementById('lotModalIncrement').value),
          deposit_amount: Number(document.getElementById('lotModalDeposit').value),
          floor_price_visibility: document.getElementById('lotModalVis').value,
          auto_extend_enabled: document.getElementById('lotModalAutoExt').value === 'true'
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
// TAB 4: GA SURVEI LOKASI, FINANCE MULTI-ENTITY, TIMBANGAN & SPK/BAST/SURAT JALAN
// ============================================================================

async function loadSettlementWorkspace() {
  if (!state.user) return;
  const role = state.user.role;
  const isInternal = state.user.user_type === 'INTERNAL';

  // 1. Survei Lokasi GA
  const surveyWrap = document.getElementById('surveysTableWrap');
  if (['GA_OFFICER', 'SCM_COORDINATOR', 'AUCTION_ADMIN', 'ASSET_OFFICER'].includes(role)) {
    try {
      const surveys = await api('/api/v1/internal/surveys');
      surveyWrap.innerHTML = surveys.length
        ? `<table>
            <thead><tr><th>Lot &amp; Entity</th><th>Calon Pembeli &amp; Pengunjung</th><th>Jadwal Survei</th><th>Pass QR</th><th>Status GA</th><th>Aksi</th></tr></thead>
            <tbody>
              ${surveys
                .map(
                  (s) => `<tr>
                    <td><strong>${escapeHtml(s.lot_number)}</strong><br/><span class="muted">${escapeHtml(s.entity_name)}</span></td>
                    <td>${escapeHtml(s.visitor_name)}<br/><span class="muted">${escapeHtml(s.visitor_phone || '-')}</span></td>
                    <td><strong>${escapeHtml(s.visit_date)}</strong><br/><span class="muted">${escapeHtml(s.visit_slot)}</span></td>
                    <td><code>${escapeHtml(s.qr_pass_token)}</code></td>
                    <td><span class="badge ${s.ga_status === 'ATTENDED' ? 'badge-success' : s.ga_status === 'CONFIRMED_GA' ? 'badge-open' : 'badge-warning'}">${escapeHtml(s.ga_status)}</span></td>
                    <td style="display:flex;gap:4px;flex-wrap:wrap;">
                      <button class="btn btn-sm btn-outline" onclick="handleSurveyStatus('${s.id}', 'CONFIRMED_GA')">Konfirmasi GA</button>
                      <button class="btn btn-sm btn-primary" onclick="handleSurveyStatus('${s.id}', 'ATTENDED')">Tandai Hadir</button>
                    </td>
                  </tr>`
                )
                .join('')}
            </tbody>
          </table>`
        : '<p class="muted">Belum ada booking jadwal survei lokasi.</p>';
    } catch (err) {
      surveyWrap.innerHTML = `<p class="muted">${escapeHtml(err.message)}</p>`;
    }
  } else {
    surveyWrap.innerHTML = `<p class="muted">Daftar kunjungan survei lokasi dikelola oleh tim <strong>General Affairs (GA)</strong> &amp; <strong>SCM</strong>.</p>`;
  }

  // 2. Monitoring Multi-Entity Finance
  const entWrap = document.getElementById('entityMonitorWrap');
  if (isInternal) {
    try {
      const summary = await api('/api/v1/internal/reports/summary');
      entWrap.innerHTML = `
        <table>
          <thead><tr><th>Entity / Cabang</th><th>Model Default</th><th>Total Lot</th><th>Open / Selesai</th><th>Target HPS</th><th>Realisasi Terjual</th><th>Progres</th></tr></thead>
          <tbody>
            ${(summary.by_entity || [])
              .map(
                (e) => `<tr>
                  <td><strong>${escapeHtml(e.entity_code)}</strong> — ${escapeHtml(e.entity_name)}</td>
                  <td><span class="badge badge-vault">${escapeHtml(e.default_auction_model)}</span></td>
                  <td>${e.total_lots}</td>
                  <td>${e.open_lots} Open / ${e.completed_lots} Selesai</td>
                  <td>${fmtIDR(e.target_hps_value_idr)}</td>
                  <td><strong>${fmtIDR(e.realized_value_idr)}</strong></td>
                  <td><span class="badge ${e.progress_status === 'SELESAI' ? 'badge-success' : e.progress_status === 'BERJALAN' ? 'badge-open' : 'badge-closed'}">${escapeHtml(e.progress_status)}</span></td>
                </tr>`
              )
              .join('')}
          </tbody>
        </table>
      `;
    } catch (err) {
      entWrap.innerHTML = `<p class="muted">${escapeHtml(err.message)}</p>`;
    }
  } else {
    entWrap.innerHTML = `<p class="muted">Monitoring realisasi lintas entity hanya tersedia untuk tim internal.</p>`;
  }

  // 3. Deposit Finance
  const depWrap = document.getElementById('depositsTableWrap');
  const btnRefund = document.getElementById('btnBatchRefund');
  if (['FINANCE_OFFICER', 'AUCTION_ADMIN', 'SCM_COORDINATOR'].includes(role)) {
    btnRefund.classList.toggle('hidden', !['FINANCE_OFFICER', 'AUCTION_ADMIN'].includes(role));
    try {
      const deposits = await api('/api/v1/finance/deposits');
      depWrap.innerHTML = `
        <table>
          <thead>
            <tr><th>Lot</th><th>Calon Pelelang</th><th>Rekening Refund</th><th>Nominal Deposit</th><th>Status</th><th>Aksi Finance</th></tr>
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
                <td><span class="badge ${d.eligibility_status === 'ELIGIBLE' ? 'badge-success' : d.eligibility_status === 'FORFEITED' ? 'badge-danger' : 'badge-warning'}">${escapeHtml(d.eligibility_status)}</span></td>
                <td>
                  ${
                    d.eligibility_status === 'WAITING_VERIFICATION' && ['FINANCE_OFFICER', 'AUCTION_ADMIN'].includes(role)
                      ? `<button class="btn btn-sm btn-primary" onclick="handleVerifyDeposit('${d.id}')">Verifikasi ELIGIBLE</button>`
                      : '<span class="muted">Tercatat</span>'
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

  // 4. Awards, Weighbridge, Document Generator (SPK/BAST/SJ) & Default
  const awdWrap = document.getElementById('awardsTableWrap');
  try {
    const awards = await api('/api/v1/awards');
    if (!awards.length) {
      awdWrap.innerHTML = `<p class="muted">Belum ada pemenang ditetapkan. Buka tab <em>Pembukaan Bersama</em> untuk membuka kotak penawaran tertutup pada lot yang sudah tutup (misal LOT-105).</p>`;
      return;
    }

    awdWrap.innerHTML = `
      <table>
        <thead>
          <tr>
            <th>Lot, Entity &amp; Pemenang</th>
            <th>Harga &amp; Berat Aktual</th>
            <th>Tagihan Akhir</th>
            <th>Dokumen (SPK / BAST / Surat Jalan)</th>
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
                ['GA_OFFICER', 'SCM_COORDINATOR', 'DEPT_USER', 'DEPT_APPROVER', 'ASSET_OFFICER', 'AUCTION_ADMIN'].includes(role)
              ) {
                actions.push(
                  `<button class="icon-btn" data-hover-toast="Catat berat bersih jembatan timbang GA (Gross - Tare) untuk penyesuaian tagihan akhir" onclick="openWeighbridgeModal('${a.id}', '${a.lot_number}')">${SVG_ICONS.scale}<span>Timbang</span></button>`
                );
              }
              if (
                ['WAITING_PAYMENT', 'WEIGHING_RECONCILED'].includes(a.settlement_status) &&
                ['FINANCE_OFFICER', 'AUCTION_ADMIN'].includes(role)
              ) {
                actions.push(
                  `<button class="icon-btn primary" data-hover-toast="Konfirmasi pelunasan pembayaran pemenang sebelum BAST &amp; Surat Jalan" onclick="handleConfirmPayment('${a.id}')">${SVG_ICONS.check}<span>Lunas</span></button>`
                );
              }
              if (
                a.settlement_status === 'PAID_CLEARED' &&
                ['GA_OFFICER', 'SCM_COORDINATOR', 'DEPT_USER', 'DEPT_APPROVER', 'ASSET_OFFICER', 'AUCTION_ADMIN'].includes(role)
              ) {
                actions.push(
                  `<button class="icon-btn primary" data-hover-toast="Terbitkan Berita Acara Serah Terima (BAST) &amp; naikkan skor vendor" onclick="handleCompleteBast('${a.id}')">${SVG_ICONS.printer}<span>BAST</span></button>`
                );
              }
              if (
                ['PAID_CLEARED', 'COMPLETED_BAST'].includes(a.settlement_status) &&
                !a.surat_jalan_number &&
                ['GA_OFFICER', 'SCM_COORDINATOR', 'DEPT_USER', 'DEPT_APPROVER', 'ASSET_OFFICER', 'AUCTION_ADMIN'].includes(role)
              ) {
                actions.push(
                  `<button class="icon-btn" data-hover-toast="Buat Surat Jalan keluar barang lengkap dengan plat armada &amp; nama sopir" onclick="openSuratJalanModal('${a.id}', '${a.lot_number}')">${SVG_ICONS.printer}<span>Surat Jalan</span></button>`
                );
              }
              if (
                ['WAITING_PAYMENT', 'WEIGHING_RECONCILED'].includes(a.settlement_status) &&
                ['AUCTION_ADMIN', 'FINANCE_OFFICER', 'SCM_COORDINATOR'].includes(role)
              ) {
                actions.push(
                  `<button class="icon-btn danger" data-hover-toast="Tandai wanprestasi: hanguskan deposit &amp; blacklist otomatis" onclick="handleMarkDefault('${a.id}')">${SVG_ICONS.alert}<span>Blacklist</span></button>`
                );
              }

              const docButtons = [];
              if (a.spk_number) {
                docButtons.push(`<button class="icon-btn" data-hover-toast="Pratinjau &amp; cetak dokumen SPK (${escapeHtml(a.spk_number)})" onclick="openDocumentPreview('${a.id}', 'spk')">${SVG_ICONS.printer}<span>SPK</span></button>`);
              }
              if (a.bast_number) {
                docButtons.push(`<button class="icon-btn" data-hover-toast="Pratinjau &amp; cetak BAST (${escapeHtml(a.bast_number)})" onclick="openDocumentPreview('${a.id}', 'bast')">${SVG_ICONS.printer}<span>BAST</span></button>`);
              }
              if (a.surat_jalan_number) {
                docButtons.push(`<button class="icon-btn" data-hover-toast="Pratinjau &amp; cetak Surat Jalan (${escapeHtml(a.surat_jalan_number)})" onclick="openDocumentPreview('${a.id}', 'surat-jalan')">${SVG_ICONS.printer}<span>SJ</span></button>`);
              }

              return `
                <tr>
                  <td>
                    <strong>${escapeHtml(a.lot_number)}</strong> (${escapeHtml(a.entity_name)})<br/>
                    <span class="muted">${escapeHtml(a.lot_title)}</span><br/>
                    Pemenang: <strong>${escapeHtml(a.winner_name)}</strong>
                  </td>
                  <td>
                    Satuan: <strong>${fmtIDR(a.unit_win_price)} / ${escapeHtml(a.pricing_uom)}</strong><br/>
                    Estimasi: ${a.estimated_qty} ${escapeHtml(a.pricing_uom)}<br/>
                    Aktual: <strong>${a.actual_weighed_qty !== null ? a.actual_weighed_qty + ' ' + a.pricing_uom : 'Menunggu Timbang'}</strong>
                  </td>
                  <td>
                    Bruto: ${fmtIDR(a.gross_amount)}<br/>
                    Deposit: -${fmtIDR(a.deposit_applied)}<br/>
                    <strong>Sisa: ${fmtIDR(a.final_payable_amount)}</strong><br/>
                    <span class="badge ${a.settlement_status === 'DEFAULTED' ? 'badge-danger' : 'badge-success'}">${escapeHtml(a.settlement_status)}</span>
                  </td>
                  <td style="display:flex;flex-direction:column;gap:4px;">${docButtons.join('') || '<span class="muted">-</span>'}</td>
                  <td style="display:flex;flex-direction:column;gap:4px;">${actions.join('') || '<span class="muted">-</span>'}</td>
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

async function handleSurveyStatus(bookingId, gaStatus) {
  try {
    await api(`/api/v1/internal/surveys/${bookingId}/status`, {
      method: 'PATCH',
      body: JSON.stringify({ ga_status: gaStatus })
    });
    showToast(`Status survei GA diperbarui menjadi ${gaStatus}.`, 'success');
    loadSettlementWorkspace();
  } catch (err) {
    showToast(err.message, 'error');
  }
}

async function handleVerifyDeposit(regId) {
  try {
    await api(`/api/v1/finance/deposits/${regId}/verify`, { method: 'PATCH' });
    showToast('Deposit diverifikasi ELIGIBLE! Bidder siap memasang penawaran.', 'success');
    loadSettlementWorkspace();
  } catch (err) {
    showToast(err.message, 'error');
  }
}

function openWeighbridgeModal(awardId, lotNumber) {
  openModal(`
    <h3>Input Tiket Penimbangan GA (${escapeHtml(lotNumber)})</h3>
    <p class="muted">Tagihan barang dihitung ulang otomatis berdasarkan berat bersih (<code>Gross - Tare</code>).</p>
    <div class="stack-form">
      <label>Nomor Polisi Truk Pengangkut
        <input type="text" id="wbPlate" value="AD 9482 UYT" />
      </label>
      <div class="row-2">
        <label>Berat Kosong / Tare (KG)
          <input type="number" id="wbTare" value="4200" min="1" />
        </label>
        <label>Berat Isi / Gross (KG)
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
      showToast(`Timbangan bersih ${res.ticket.net_weight_kg} KG tercatat!`, 'success');
      loadSettlementWorkspace();
    } catch (err) {
      showToast(err.message, 'error');
    }
  };
}

function openSuratJalanModal(awardId, lotNumber) {
  openModal(`
    <h3>Generator Surat Jalan Keluar Barang (${escapeHtml(lotNumber)})</h3>
    <div class="stack-form">
      <label>Nomor Polisi Armada Pengangkut
        <input type="text" id="sjPlate" value="AD 8812 XA" required />
      </label>
      <label>Nama Pengemudi Resmi
        <input type="text" id="sjDriver" value="Slamet Widodo" required />
      </label>
      <div style="display:flex;justify-content:flex-end;gap:8px;margin-top:10px;">
        <button class="btn btn-outline" onclick="closeModal()">Batal</button>
        <button class="btn btn-primary" id="btnConfirmSj">Terbitkan Surat Jalan</button>
      </div>
    </div>
  `);
  document.getElementById('btnConfirmSj').onclick = async () => {
    try {
      const res = await api(`/api/v1/awards/${awardId}/issue-surat-jalan`, {
        method: 'POST',
        body: JSON.stringify({
          vehicle_plate_no: document.getElementById('sjPlate').value,
          driver_name: document.getElementById('sjDriver').value
        })
      });
      closeModal();
      showToast(`Surat Jalan terbit: ${res.surat_jalan_number}`, 'success');
      loadSettlementWorkspace();
    } catch (err) {
      showToast(err.message, 'error');
    }
  };
}

async function openDocumentPreview(awardId, docType) {
  try {
    const doc = await api(`/api/v1/awards/${awardId}/documents/${docType}`);
    openModal(`
      <h3>${escapeHtml(doc.doc_title)}</h3>
      <p class="muted">Nomor Resmi: <code>${escapeHtml(doc.doc_number)}</code></p>
      <div class="meta-grid" style="margin-bottom:12px;">
        <div class="meta-item"><span>Lot &amp; Judul</span><strong>${escapeHtml(doc.lot_number)} — ${escapeHtml(doc.lot_title)}</strong></div>
        <div class="meta-item"><span>Entity / Lokasi</span><strong>${escapeHtml(doc.entity_name)}</strong></div>
        <div class="meta-item"><span>Pemenang &amp; NPWP</span><strong>${escapeHtml(doc.winner_name)} (${escapeHtml(doc.winner_npwp)})</strong></div>
        <div class="meta-item"><span>Kuantitas &amp; Nilai</span><strong>${escapeHtml(doc.quantity_text)} • ${fmtIDR(doc.gross_amount)}</strong></div>
      </div>
      ${doc.surat_jalan_vehicle_plate ? `<p style="font-size:12px;">Armada Surat Jalan: <strong>${escapeHtml(doc.surat_jalan_vehicle_plate)}</strong> (${escapeHtml(doc.surat_jalan_driver_name)})</p>` : ''}
      <div style="display:flex;justify-content:flex-end;gap:8px;margin-top:12px;">
        <button class="btn btn-outline" onclick="closeModal()">Tutup</button>
        <button class="btn btn-primary" id="btnPrintGeneratedDoc">Cetak / Simpan PDF</button>
      </div>
    `);
    document.getElementById('btnPrintGeneratedDoc').onclick = () => {
      const w = window.open('', '_blank', 'width=820,height=680');
      if (w) {
        w.document.write(doc.printable_html);
        w.document.close();
        w.print();
      }
    };
  } catch (err) {
    showToast(err.message, 'error');
  }
}

async function handleMarkDefault(awardId) {
  try {
    await api(`/api/v1/awards/${awardId}/mark-default`, {
      method: 'POST',
      body: JSON.stringify({
        reason: 'Wanprestasi melewati batas waktu pelunasan / pengambilan barang',
        auto_blacklist: true
      })
    });
    showToast('Award ditandai WANPRESTASI, deposit hangus, dan rekanan otomatis di-blacklist.', 'info');
    loadSettlementWorkspace();
  } catch (err) {
    showToast(err.message, 'error');
  }
}

async function handleConfirmPayment(awardId) {
  try {
    await api(`/api/v1/awards/${awardId}/confirm-payment`, { method: 'PATCH' });
    showToast('Pelunasan dikonfirmasi (PAID_CLEARED).', 'success');
    loadSettlementWorkspace();
  } catch (err) {
    showToast(err.message, 'error');
  }
}

async function handleCompleteBast(awardId) {
  try {
    const res = await api(`/api/v1/awards/${awardId}/complete-bast`, { method: 'POST' });
    showToast(`BAST terbit: ${res.award.bast_number}`, 'success');
    loadSettlementWorkspace();
  } catch (err) {
    showToast(err.message, 'error');
  }
}

// ============================================================================
// TAB 5: PEMBUKAAN HARGA BERSAMA, VENDOR SCORING/BLACKLIST & AUDIT TRAIL IP
// ============================================================================

async function loadAdminWorkspace() {
  if (!state.user) return;
  const role = state.user.role;
  const isAdmin = role === 'AUCTION_ADMIN';

  try {
    const [lots, bidders, summary, audit] = await Promise.all([
      api('/api/v1/catalog/lots'),
      api('/api/v1/admin/bidders'),
      api('/api/v1/internal/reports/summary'),
      api('/api/v1/admin/audit-logs')
    ]);

    document.getElementById('adminLotsVaultWrap').innerHTML = isAdmin
      ? `<table>
          <thead><tr><th>Lot &amp; Entity</th><th>HPS Rahasia</th><th>Status Enkripsi</th><th>Status Lot</th><th>Kontrol Pembukaan Bersama</th></tr></thead>
          <tbody>
            ${lots
              .map((l) => {
                const meta = l.admin_meta || {};
                const actions = [];
                if (l.status === 'BIDDING_OPEN') {
                  actions.push(`<button class="btn btn-sm btn-outline" onclick="handleCloseLotBidding('${l.id}')">Tutup Sesi Bidding</button>`);
                }
                if (l.status !== 'BIDDING_OPEN') {
                  actions.push(`<button class="btn btn-sm btn-vault" onclick="openRevealHighestBidModal('${l.id}', '${l.lot_number}')">Pembukaan Harga Bersama (PIN)</button>`);
                }
                return `
                  <tr>
                    <td><strong>${escapeHtml(l.lot_number)}</strong> — ${escapeHtml(l.lot_title)}<br/><span class="muted">${escapeHtml(l.entity_name)} (${escapeHtml(l.auction_model)})</span></td>
                    <td><strong>${fmtIDR(meta.reserve_price_secret)}</strong> / ${escapeHtml(l.pricing_uom)}</td>
                    <td><span class="badge badge-vault">${meta.sealed_participants_count || 0} Penawar • ${escapeHtml(meta.encryption_status)}</span></td>
                    <td><span class="badge ${l.status === 'BIDDING_OPEN' ? 'badge-open' : 'badge-closed'}">${escapeHtml(l.status)}</span></td>
                    <td style="display:flex;gap:6px;flex-wrap:wrap;">${actions.join('')}</td>
                  </tr>
                `;
              })
              .join('')}
          </tbody>
        </table>`
      : `<p class="muted">Pembukaan kotak penawaran hanya dapat dieksekusi oleh <strong>AUCTION_ADMIN</strong> setelah sesi ditutup, disaksikan tim SCM/Finance/GA.</p>`;

    document.getElementById('adminBiddersWrap').innerHTML = `
      <table>
        <thead><tr><th>Rekanan &amp; Dokumen KYC</th><th>Tipe &amp; Identitas</th><th>Skor Performa &amp; Status</th><th>Aksi Tata Kelola</th></tr></thead>
        <tbody>
          ${bidders
            .map((b) => {
              const bp = b.bidder_profile || {};
              const docs = bp.kyc_documents || {};
              const isBl = b.status === 'BLACKLISTED';
              return `
                <tr>
                  <td>
                    <strong>${escapeHtml(b.full_name)}</strong><br/>
                    <span class="muted">${escapeHtml(b.email)} • Bank: ${escapeHtml(bp.bank_name || '-')} (${escapeHtml(bp.bank_account_no || '-')})</span><br/>
                    <span class="muted" style="font-size:11px;">NPWP: <code>${escapeHtml(bp.npwp || '-')}</code> | Docs: ${escapeHtml(docs.ktp_file || '-')}, ${escapeHtml(docs.nib_file || '-')}</span>
                  </td>
                  <td>
                    <span class="badge ${bp.vendor_type === 'BUYER' ? 'badge-writeoff' : 'badge-warning'}">${escapeHtml(bp.vendor_type || 'BUYER')}</span>
                    <span class="badge badge-closed">${escapeHtml(bp.bidder_category)}</span><br/>
                    <code>${escapeHtml(bp.identity_no)}</code>
                  </td>
                  <td>
                    Skor: <strong>${bp.performance_score ?? 100}/100</strong> (${bp.completed_transactions || 0}x transaksi)<br/>
                    <span class="badge ${isBl ? 'badge-danger' : bp.kyc_status === 'VERIFIED' ? 'badge-success' : 'badge-warning'}">${isBl ? 'BLACKLISTED' : escapeHtml(bp.kyc_status)}</span>
                    ${bp.has_b3_license ? '<span class="badge badge-b3">B3 Aktif</span>' : ''}
                  </td>
                  <td style="display:flex;gap:4px;flex-wrap:wrap;">
                    <button class="icon-btn primary" data-hover-toast="Setujui verifikasi dokumen KYC (KTP, NPWP, NIB, Rekening)" onclick="handleVerifyKyc('${b.id}', false)">${SVG_ICONS.check}<span>KYC</span></button>
                    ${bp.bidder_category === 'CORPORATE' && bp.vendor_type === 'BUYER' ? `<button class="icon-btn" data-hover-toast="Aktifkan izin pengumpul Limbah B3 KLHK untuk lot khusus" onclick="handleVerifyKyc('${b.id}', true)">${SVG_ICONS.shield}<span>+ B3</span></button>` : ''}
                    <button class="icon-btn" data-hover-toast="Beri nilai performa vendor (1-100) pasca-transaksi" onclick="openScoreVendorModal('${b.id}', '${escapeHtml(b.full_name)}')">${SVG_ICONS.star}<span>Skor</span></button>
                    ${
                      isBl
                        ? `<button class="icon-btn" data-hover-toast="Pulihkan rekanan dari status blacklist" onclick="handleUnblacklist('${b.id}')">${SVG_ICONS.check}<span>Pulih</span></button>`
                        : `<button class="icon-btn danger" data-hover-toast="Blokir rekanan wanprestasi ke daftar blacklist" onclick="handleBlacklist('${b.id}')">${SVG_ICONS.alert}<span>Blacklist</span></button>`
                    }
                  </td>
                </tr>
              `;
            })
            .join('')}
        </tbody>
      </table>
    `;

    document.getElementById('execReportWrap').innerHTML = `
      <div class="meta-grid" style="margin-bottom:10px;">
        <div class="meta-item"><span>Total Lot</span><strong>${summary.totals.total_lots} (${summary.totals.write_off_deadstock_lots} Write-Off / ${summary.totals.managed_asset_lots} Aset / ${summary.totals.scrap_rosok_lots} Rosok)</strong></div>
        <div class="meta-item"><span>Realisasi Bruto</span><strong>${fmtIDR(summary.totals.total_gross_realization_idr)}</strong></div>
      </div>
      <table>
        <thead><tr><th>Departemen</th><th>Lot</th><th>Terjual</th><th>Realisasi</th></tr></thead>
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

    const badge = document.getElementById('auditIntegrityBadge');
    if (audit.integrity.valid) {
      badge.className = 'badge badge-success';
      badge.textContent = `Hash-Chain SHA-256 Valid (${audit.integrity.totalRecords} Blok)`;
    } else {
      badge.className = 'badge badge-danger';
      badge.textContent = `Integritas Log Rusak #${audit.integrity.brokenAtId}`;
    }

    document.getElementById('auditLogsWrap').innerHTML = `
      <table>
        <thead><tr><th>#</th><th>Waktu</th><th>Aksi</th><th>Aktor</th><th>IP Address</th><th>Hash</th></tr></thead>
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
              <td><code>${escapeHtml(lg.ip_address || '-')}</code></td>
              <td><code style="font-size:10.5px;">${escapeHtml(lg.current_log_hash.slice(0, 14))}...</code></td>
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

function openScoreVendorModal(userId, fullName) {
  openModal(`
    <h3>Penilaian Performa Rekanan</h3>
    <p class="muted">Rekanan: <strong>${fullName}</strong></p>
    <div class="stack-form">
      <label>Skor Performa (1 - 100)
        <input type="number" id="vsScore" value="95" min="1" max="100" required />
      </label>
      <label>Catatan Evaluasi Transaksi
        <input type="text" id="vsNotes" value="Pembayaran tepat waktu & pengambilan barang rapi" required />
      </label>
      <div style="display:flex;justify-content:flex-end;gap:8px;margin-top:10px;">
        <button class="btn btn-outline" onclick="closeModal()">Batal</button>
        <button class="btn btn-primary" id="btnSaveVendorScore">Simpan Skor</button>
      </div>
    </div>
  `);
  document.getElementById('btnSaveVendorScore').onclick = async () => {
    try {
      await api(`/api/v1/admin/bidders/${userId}/score`, {
        method: 'POST',
        body: JSON.stringify({
          score_value: Number(document.getElementById('vsScore').value),
          notes: document.getElementById('vsNotes').value
        })
      });
      closeModal();
      showToast('Skor performa vendor berhasil disimpan!', 'success');
      loadAdminWorkspace();
    } catch (err) {
      showToast(err.message, 'error');
    }
  };
}

async function handleBlacklist(userId) {
  try {
    await api(`/api/v1/admin/bidders/${userId}/blacklist`, {
      method: 'POST',
      body: JSON.stringify({ reason: 'Wanprestasi lelang / pelanggaran syarat pengangkutan' })
    });
    showToast('Rekanan dimasukkan ke daftar BLACKLIST.', 'info');
    loadAdminWorkspace();
  } catch (err) {
    showToast(err.message, 'error');
  }
}

async function handleUnblacklist(userId) {
  try {
    await api(`/api/v1/admin/bidders/${userId}/unblacklist`, {
      method: 'POST',
      body: JSON.stringify({ reason: 'Pemulihan akun pasca-klarifikasi' })
    });
    showToast('Status BLACKLIST rekanan dipulihkan.', 'success');
    loadAdminWorkspace();
  } catch (err) {
    showToast(err.message, 'error');
  }
}

async function handleCloseLotBidding(lotId) {
  try {
    await api(`/api/v1/admin/lots/${lotId}/close-bidding`, { method: 'POST' });
    showToast('Jendela waktu penawaran ditutup. Kini siap dilakukan Pembukaan Harga Bersama.', 'success');
    loadAdminWorkspace();
  } catch (err) {
    showToast(err.message, 'error');
  }
}

function openRevealHighestBidModal(lotId, lotNumber) {
  openModal(`
    <h3>Protokol Pembukaan Harga Bersama (${escapeHtml(lotNumber)})</h3>
    <p class="muted">Dekripsi Zero-Knowledge <code>AES-256-GCM</code> hanya dapat dijalankan setelah waktu tutup bersama saksi lintas departemen.</p>
    <div class="stack-form">
      <label>PIN Step-Up Otorisasi (Demo Default: 246810)
        <input type="password" id="adminStepUpPin" value="246810" />
      </label>
      <label>Daftar Saksi Pembukaan Bersama (pisahkan dengan koma)
        <input type="text" id="adminWitnesses" value="Bagus Santosa (SCM), Arif Budiman (Finance), Ratna Kusuma (GA)" />
      </label>
      <label>Catatan Berita Acara Pembukaan
        <input type="text" id="adminOpenNotes" value="Pembukaan Harga Bersama Write-Off Deadstock 2026" />
      </label>
      <div style="display:flex;justify-content:flex-end;gap:8px;margin-top:12px;">
        <button class="btn btn-outline" onclick="closeModal()">Batal</button>
        <button class="btn btn-vault" id="btnConfirmReveal">Dekripsi &amp; Buka Penawaran</button>
      </div>
    </div>
  `);

  document.getElementById('btnConfirmReveal').onclick = async () => {
    try {
      const witnesses = document
        .getElementById('adminWitnesses')
        .value.split(',')
        .map((s) => s.trim())
        .filter(Boolean);

      const result = await api(`/api/v1/admin/lots/${lotId}/open-bids`, {
        method: 'POST',
        body: JSON.stringify({
          step_up_pin: document.getElementById('adminStepUpPin').value,
          witnesses,
          notes: document.getElementById('adminOpenNotes').value
        })
      });
      closeModal();
      renderOpenedBidResult(result);
      loadAdminWorkspace();
      showToast(`Pembukaan Harga Bersama ${result.lot_number} selesai!`, 'success');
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
        <span class="badge badge-vault">BERITA ACARA PEMBUKAAN HARGA BERSAMA • AUDIT #${res.audit_log_id}</span>
        <h3 style="margin:6px 0;">${escapeHtml(res.lot_number)} — ${escapeHtml(res.lot_title)}</h3>
        <div class="muted">Saksi Hadir: <strong>${escapeHtml((res.witnesses || []).join(' • '))}</strong></div>
      </div>
      <button class="btn btn-sm btn-outline" onclick="document.getElementById('openedBidResultCard').classList.add('hidden')">Tutup Panel</button>
    </div>

    ${
      !top
        ? `<p class="muted" style="margin-top:10px;">Tidak ada penawaran masuk pada lot ini.</p>`
        : `
      <div class="meta-grid" style="margin:12px 0;background:#fff;">
        <div class="meta-item">
          <span>PENAWAR TERTINGGI (#1 HIGHEST BID)</span>
          <strong style="font-size:18px;color:#097174;">${fmtIDR(top.unit_bid_amount)} / ${escapeHtml(res.pricing_uom)}</strong>
          <span style="margin-top:2px;">Oleh: <strong>${escapeHtml(top.bidder_name)}</strong> (Est. Total: ${fmtIDR(top.estimated_total_amount)})</span>
        </div>
        <div class="meta-item">
          <span>Evaluasi Terhadap HPS / Limit (${fmtIDR(res.reserve_price_secret)})</span>
          <strong style="color:${res.meets_reserve_price ? '#15803d' : '#b91c1c'};">
            ${res.meets_reserve_price ? 'MEMENUHI / MELAMPAUI HPS' : 'DI BAWAH HPS INTERNAL'}
          </strong>
          <span style="margin-top:2px;">Hash Audit: <code>${escapeHtml(res.audit_log_hash.slice(0, 24))}...</code></span>
        </div>
      </div>

      ${
        res.anti_collusion_alerts.length > 0
          ? `<div class="badge badge-danger" style="padding:8px 12px;margin-bottom:10px;">Peringatan Anti-Kolusi: Terdeteksi kesamaan IP antar peserta!</div>`
          : ''
      }

      <div class="table-wrap">
        <table>
          <thead>
            <tr><th>Rank</th><th>Pelelang &amp; Skor</th><th>Tawaran / ${escapeHtml(res.pricing_uom)}</th><th>Est. Total</th><th>IP &amp; Waktu</th><th>Receipt Hash</th></tr>
          </thead>
          <tbody>
            ${res.ranked_bids
              .map(
                (rb) => `
              <tr style="${rb.rank === 1 ? 'background:#e6f4f4;font-weight:600;' : ''}">
                <td>#${rb.rank} ${rb.is_tie_on_top ? '(SERI)' : ''}</td>
                <td>${escapeHtml(rb.bidder_name)}<br/><span class="muted">Skor: ${rb.performance_score ?? 100}</span></td>
                <td>${fmtIDR(rb.unit_bid_amount)}</td>
                <td>${fmtIDR(rb.estimated_total_amount)}</td>
                <td><code>${escapeHtml(rb.client_ip)}</code><br/>${new Date(rb.submitted_at).toLocaleString('id-ID')}</td>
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
        <div style="display:flex;gap:10px;margin-top:14px;flex-wrap:wrap;">
          <button class="btn btn-primary" onclick="handleDecideWinner('${res.lot_id}', 'AWARD_WINNER')">Tetapkan Peringkat #1 Pemenang &amp; Terbitkan SPK</button>
          <button class="btn btn-danger" onclick="handleDecideWinner('${res.lot_id}', 'RE_AUCTION')">Lelang Ulang (Refund Semua Deposit)</button>
        </div>
      `
          : `<div style="margin-top:10px;font-weight:700;color:#097174;">Status Keputusan Lot: ${escapeHtml(res.status)}</div>`
      }
    `
    }
  `;
  box.scrollIntoView({ behavior: 'smooth', block: 'center' });
}

async function handleDecideWinner(lotId, decision) {
  try {
    const res = await api(`/api/v1/admin/lots/${lotId}/decide`, {
      method: 'POST',
      body: JSON.stringify({ decision })
    });
    showToast(
      decision === 'AWARD_WINNER'
        ? `Pemenang ditetapkan & SPK otomatis terbit (${res.award?.spk_number})!`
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
    showToast(`KYC Rekanan diverifikasi${withB3 ? ' + Izin B3 Aktif' : ''}!`, 'success');
    loadAdminWorkspace();
  } catch (err) {
    showToast(err.message, 'error');
  }
}

// ============================================================================
// BOOTSTRAP APLIKASI v2.0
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

    if (['AUCTION_ADMIN', 'LOA_DIRECTOR'].includes(res.user.role)) {
      switchTab('admin');
    } else if (
      ['SCM_COORDINATOR', 'DEPT_USER', 'DEPT_APPROVER', 'ASSET_OFFICER', 'LOA_MANAGER', 'LOA_GM'].includes(res.user.role)
    ) {
      switchTab('internal');
    } else if (['FINANCE_OFFICER', 'GA_OFFICER'].includes(res.user.role)) {
      switchTab('settlement');
    } else {
      switchTab('catalog');
    }
    showToast(`Login berhasil: ${res.user.full_name}`, 'success');
  } catch (err) {
    showToast(err.message, 'error');
  }
}

async function initApp() {
  document.querySelectorAll('.tab-btn').forEach((btn) => {
    btn.addEventListener('click', () => switchTab(btn.dataset.tab));
  });

  document.querySelectorAll('[data-quick-login]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const [email, pass] = btn.dataset.quickLogin.split('|');
      performLogin(email, pass);
    });
  });

  document.getElementById('modalOverlay').addEventListener('click', (e) => {
    if (e.target.id === 'modalOverlay') closeModal();
  });

  try {
    const [tax, ents] = await Promise.all([api('/api/v1/taxonomy'), api('/api/v1/entities')]);
    state.taxonomy = tax;
    state.entities = ents;

    const filterSub = document.getElementById('filterSubCat');
    const dispSub = document.getElementById('dispSubCat');
    for (const group of Object.values(tax)) {
      for (const sc of group.subCategories) {
        const prefix =
          group.code === 'WRITE_OFF_DEADSTOCK'
            ? 'WRITE-OFF'
            : group.code === 'MANAGED_ASSET'
              ? 'ASET'
              : 'ROSOK';
        filterSub.add(new Option(`[${sc.code}] ${sc.label}`, sc.code));
        dispSub.add(new Option(`[${prefix}] ${sc.code} — ${sc.label}`, sc.code));
      }
    }

    const filterEnt = document.getElementById('filterEntity');
    const dispEnt = document.getElementById('dispEntity');
    for (const ent of ents) {
      filterEnt.add(new Option(`${ent.name}`, ent.id));
      dispEnt.add(new Option(`${ent.name} (${ent.default_auction_model})`, ent.id));
    }
  } catch (err) {
    showToast('Gagal memuat master data: ' + err.message, 'error');
  }

  ['filterClass', 'filterSubCat', 'filterEntity', 'filterModel', 'filterStatus'].forEach((id) => {
    document.getElementById(id)?.addEventListener('change', loadCatalog);
  });
  document.getElementById('btnRefreshCatalog').addEventListener('click', loadCatalog);
  document.getElementById('filterSearch').addEventListener('keydown', (e) => {
    if (e.key === 'Enter') loadCatalog();
  });

  document.getElementById('btnCalcBookWeight').addEventListener('click', runBookWeightCalculator);
  document.getElementById('btnApplyCalcToForm').addEventListener('click', applyCalcToDisposalForm);
  document.getElementById('btnNewDocApproval').addEventListener('click', openNewDocApprovalModal);

  document.getElementById('formLogin').addEventListener('submit', (e) => {
    e.preventDefault();
    performLogin(
      document.getElementById('loginEmail').value,
      document.getElementById('loginPassword').value
    );
  });

  document.getElementById('formGoogleOAuth')?.addEventListener('submit', async (e) => {
    e.preventDefault();
    try {
      const email = document.getElementById('oauthEmail').value.trim();
      const res = await api('/api/v1/auth/google-oauth', {
        method: 'POST',
        body: JSON.stringify({
          google_sub: `google-${email.toLowerCase()}`,
          email,
          full_name: document.getElementById('oauthName').value.trim(),
          vendor_type: document.getElementById('oauthVendorType').value,
          bidder_category: 'CORPORATE'
        })
      });
      state.token = res.token;
      state.user = res.user;
      localStorage.setItem('auction_token', res.token);
      updateRoleNavigation();
      const hint = document.getElementById('oauthOtpDemoHint');
      if (hint) {
        hint.classList.remove('hidden');
        hint.innerHTML = res.demo_email_otp
          ? `Simulasi OTP Email terkirim: <strong>${escapeHtml(res.demo_email_otp)}</strong>`
          : 'Akun Google sudah tertaut dan terverifikasi.';
      }
      showToast('Google OAuth berhasil! Lanjutkan verifikasi Email & WhatsApp.', 'success');
    } catch (err) {
      showToast(err.message, 'error');
    }
  });

  document.getElementById('formVerifyEmailOtp')?.addEventListener('submit', async (e) => {
    e.preventDefault();
    try {
      const res = await api('/api/v1/auth/verify-email', {
        method: 'POST',
        body: JSON.stringify({ otp_code: document.getElementById('oauthEmailOtp').value.trim() })
      });
      state.user = res.user;
      updateRoleNavigation();
      showToast('Email terverifikasi! Lanjutkan verifikasi nomor WhatsApp.', 'success');
    } catch (err) {
      showToast(err.message, 'error');
    }
  });

  document.getElementById('formRequestWaOtp')?.addEventListener('submit', async (e) => {
    e.preventDefault();
    try {
      const res = await api('/api/v1/auth/whatsapp/request-otp', {
        method: 'POST',
        body: JSON.stringify({ whatsapp_number: document.getElementById('oauthWaNumber').value.trim() })
      });
      const hint = document.getElementById('oauthOtpDemoHint');
      if (hint) {
        hint.classList.remove('hidden');
        hint.innerHTML = `OTP WhatsApp dikirim ke <strong>${escapeHtml(res.whatsapp_number)}</strong> • Kode Demo: <strong>${escapeHtml(res.demo_whatsapp_otp)}</strong>`;
      }
      showToast(`OTP WhatsApp dikirim (${res.demo_whatsapp_otp}).`, 'info');
    } catch (err) {
      showToast(err.message, 'error');
    }
  });

  document.getElementById('formVerifyWaOtp')?.addEventListener('submit', async (e) => {
    e.preventDefault();
    try {
      const payload = { otp_code: document.getElementById('oauthWaOtp').value.trim() };
      const idNo = document.getElementById('oauthIdentity').value.trim();
      const npwp = document.getElementById('oauthNpwp').value.trim();
      const bankName = document.getElementById('oauthBankName').value.trim();
      const bankNo = document.getElementById('oauthBankNo').value.trim();
      if (idNo) payload.identity_no = idNo;
      if (npwp) payload.npwp = npwp;
      if (bankName) payload.bank_name = bankName;
      if (bankNo) payload.bank_account_no = bankNo;

      const res = await api('/api/v1/auth/whatsapp/verify-otp', {
        method: 'POST',
        body: JSON.stringify(payload)
      });
      state.user = res.user;
      updateRoleNavigation();
      showToast('Nomor WhatsApp aktif & terverifikasi! Lanjutkan Review KYC Admin.', 'success');
    } catch (err) {
      showToast(err.message, 'error');
    }
  });

  document.getElementById('formRegisterBidder').addEventListener('submit', async (e) => {
    e.preventDefault();
    try {
      const res = await api('/api/v1/auth/register-bidder', {
        method: 'POST',
        body: JSON.stringify({
          vendor_type: document.getElementById('regVendorType').value,
          bidder_category: document.getElementById('regCategory').value,
          full_name: document.getElementById('regName').value,
          company_name: document.getElementById('regCompany').value,
          email: document.getElementById('regEmail').value,
          phone: document.getElementById('regPhone').value,
          password: document.getElementById('regPassword').value,
          npwp: document.getElementById('regNpwp').value,
          identity_no: document.getElementById('regIdentity').value,
          b3_license_no: document.getElementById('regB3No').value,
          bank_name: document.getElementById('regBankName').value,
          bank_account_no: document.getElementById('regBankNo').value,
          kyc_documents: {
            ktp_file: document.getElementById('regKycDocA').value,
            npwp_file: document.getElementById('regKycDocA').value,
            nib_file: document.getElementById('regKycDocB').value,
            bank_book_file: document.getElementById('regKycDocB').value
          }
        })
      });
      state.token = res.token;
      state.user = res.user;
      localStorage.setItem('auction_token', res.token);
      updateRoleNavigation();
      switchTab('catalog');
      showToast('Pendaftaran rekanan berhasil! Menunggu verifikasi KYC Admin.', 'success');
    } catch (err) {
      showToast(err.message, 'error');
    }
  });

  document.getElementById('formCreateDisposal').addEventListener('submit', async (e) => {
    e.preventDefault();
    try {
      const subCatCode = document.getElementById('dispSubCat').value;
      const body = {
        entity_id: document.getElementById('dispEntity').value,
        auction_model: document.getElementById('dispAuctionModel').value,
        sub_category_code: subCatCode,
        csr_allocation: document.getElementById('dispCsr').value,
        title: document.getElementById('dispTitle').value,
        quantity: Number(document.getElementById('dispQty').value),
        uom: document.getElementById('dispUom').value,
        asset_tag: document.getElementById('dispAssetTag').value,
        book_value_secret: Number(document.getElementById('dispBookValue').value),
        data_wipe_status: document.getElementById('dispDataWipe').value,
        condition_grade: document.getElementById('dispGrade').value,
        storage_location: document.getElementById('dispLocation').value,
        photo_url: document.getElementById('dispPhotoUrl').value,
        video_url: document.getElementById('dispVideoUrl').value,
        description: document.getElementById('dispDesc').value
      };
      if (subCatCode === 'WDS-BOOK' && state.lastBookCalc) {
        body.book_weight_calc = {
          length_cm: state.lastBookCalc.length_cm,
          width_cm: state.lastBookCalc.width_cm,
          pages: state.lastBookCalc.pages,
          paper_gsm: state.lastBookCalc.paper_gsm,
          cover_gsm: state.lastBookCalc.cover_gsm,
          stock_qty: state.lastBookCalc.raw_stock_qty
        };
      }
      await api('/api/v1/internal/disposals', {
        method: 'POST',
        body: JSON.stringify(body)
      });
      e.target.reset();
      showToast('Item berhasil masuk ke pipeline Write-Off / Disposal!', 'success');
      loadInternalWorkspace();
    } catch (err) {
      showToast(err.message, 'error');
    }
  });

  document.getElementById('btnBatchRefund').addEventListener('click', async () => {
    try {
      const res = await api('/api/v1/finance/deposits/batch-refund', { method: 'POST' });
      showToast(`Batch refund berhasil untuk ${res.refunded_count} deposit.`, 'success');
      loadSettlementWorkspace();
    } catch (err) {
      showToast(err.message, 'error');
    }
  });

  if (state.token) {
    try {
      state.user = await api('/api/v1/auth/me');
    } catch {
      state.token = null;
      localStorage.removeItem('auction_token');
    }
  }

  initHoverToasts();
  updateRoleNavigation();
  loadCatalog();
}

function syncOAuthPanel() {
  const panel = document.getElementById('oauthVerifyPanel');
  if (!panel) return;
  const u = state.user;
  if (!u || u.user_type !== 'EXTERNAL') {
    panel.classList.add('hidden');
    return;
  }
  panel.classList.remove('hidden');
  const emailPill = document.getElementById('stepEmailPill');
  const waPill = document.getElementById('stepWaPill');
  const kycPill = document.getElementById('stepKycPill');

  if (emailPill) {
    emailPill.className = `step-pill ${u.email_verified ? 'done' : 'active'}`;
    emailPill.textContent = u.email_verified ? '2. Email ✓' : '2. Email OTP';
  }
  if (waPill) {
    waPill.className = `step-pill ${u.whatsapp_verified ? 'done' : u.email_verified ? 'active' : ''}`;
    waPill.textContent = u.whatsapp_verified ? '3. WhatsApp ✓' : '3. WhatsApp OTP';
  }
  if (kycPill) {
    const kycOk = u.bidder_profile?.kyc_status === 'VERIFIED';
    kycPill.className = `step-pill ${kycOk ? 'done' : u.whatsapp_verified ? 'active' : ''}`;
    kycPill.textContent = kycOk ? '4. KYC ✓' : '4. KYC Admin';
  }
}

window.switchTab = switchTab;
window.closeModal = closeModal;
window.openSurveyBookingModal = openSurveyBookingModal;
window.handleRegisterDeposit = handleRegisterDeposit;
window.handleSubmitSealedBid = handleSubmitSealedBid;
window.handleApproveDept = handleApproveDept;
window.handleVerifyAsset = handleVerifyAsset;
window.openCreateLotModal = openCreateLotModal;
window.handleDocApprovalAction = handleDocApprovalAction;
window.handleSurveyStatus = handleSurveyStatus;
window.handleVerifyDeposit = handleVerifyDeposit;
window.openWeighbridgeModal = openWeighbridgeModal;
window.openSuratJalanModal = openSuratJalanModal;
window.openDocumentPreview = openDocumentPreview;
window.handleMarkDefault = handleMarkDefault;
window.handleConfirmPayment = handleConfirmPayment;
window.handleCompleteBast = handleCompleteBast;
window.handleCloseLotBidding = handleCloseLotBidding;
window.openRevealHighestBidModal = openRevealHighestBidModal;
window.handleDecideWinner = handleDecideWinner;
window.handleVerifyKyc = handleVerifyKyc;
window.openScoreVendorModal = openScoreVendorModal;
window.handleBlacklist = handleBlacklist;
window.handleUnblacklist = handleUnblacklist;

document.addEventListener('DOMContentLoaded', initApp);
