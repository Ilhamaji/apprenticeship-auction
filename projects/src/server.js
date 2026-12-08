'use strict';

const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
const { URL } = require('node:url');
const { AuctionStore } = require('./db/store');
const { AuctionService, AppError } = require('./services/auctionService');
const { verifySessionToken } = require('./security/cryptoVault');

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml'
};

function parseJsonBody(req) {
  return new Promise((resolve, reject) => {
    let raw = '';
    req.on('data', (chunk) => {
      raw += chunk;
      if (raw.length > 2 * 1024 * 1024) {
        reject(new AppError(413, 'PAYLOAD_TOO_LARGE', 'Ukuran payload melebihi batas 2MB.'));
      }
    });
    req.on('end', () => {
      if (!raw) return resolve({});
      try {
        resolve(JSON.parse(raw));
      } catch {
        reject(new AppError(400, 'INVALID_JSON', 'Body JSON tidak valid.'));
      }
    });
    req.on('error', reject);
  });
}

function sendJson(res, statusCode, payload) {
  const body = JSON.stringify(payload);
  res.writeHead(statusCode, {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store',
    'X-Content-Type-Options': 'nosniff'
  });
  res.end(body);
}

function extractActor(req) {
  const authHeader = req.headers.authorization || '';
  if (!authHeader.startsWith('Bearer ')) return null;
  const token = authHeader.slice(7).trim();
  return verifySessionToken(token);
}

function getClientIp(req) {
  const xff = req.headers['x-forwarded-for'];
  if (typeof xff === 'string' && xff.trim()) {
    return xff.split(',')[0].trim();
  }
  return req.socket?.remoteAddress || '127.0.0.1';
}

function matchRoute(pathname, pattern) {
  const pathParts = pathname.split('/').filter(Boolean);
  const patParts = pattern.split('/').filter(Boolean);
  if (pathParts.length !== patParts.length) return null;
  const params = {};
  for (let i = 0; i < patParts.length; i++) {
    if (patParts[i].startsWith(':')) {
      params[patParts[i].slice(1)] = decodeURIComponent(pathParts[i]);
    } else if (patParts[i] !== pathParts[i]) {
      return null;
    }
  }
  return params;
}

function createAppServer(options = {}) {
  const store = new AuctionStore(options.dbPath);
  const service = new AuctionService(store);
  const publicDir = path.join(__dirname, 'public');

  const server = http.createServer(async (req, res) => {
    const parsedUrl = new URL(req.url, `http://${req.headers.host || 'localhost'}`);
    const pathname = parsedUrl.pathname;
    const method = req.method || 'GET';
    const actor = extractActor(req);
    const ip = getClientIp(req);

    try {
      if (pathname.startsWith('/api/')) {
        let params;

        // Health & Server Clock
        if (method === 'GET' && pathname === '/api/v1/health') {
          return sendJson(res, 200, {
            ok: true,
            server_time: new Date().toISOString(),
            framework: 'AI Agentic Framework v0.9',
            version: '2.0',
            mode: 'ZERO_KNOWLEDGE_SEALED_BLIND_AUCTION'
          });
        }

        // Taxonomy, RBAC & Entities (MOD-01/02)
        if (method === 'GET' && pathname === '/api/v1/rbac/matrix') {
          return sendJson(res, 200, { data: service.getRbacMatrix() });
        }

        if (method === 'GET' && pathname === '/api/v1/taxonomy') {
          return sendJson(res, 200, { data: service.getTaxonomy() });
        }

        if (method === 'GET' && pathname === '/api/v1/entities') {
          return sendJson(res, 200, { data: service.listEntities() });
        }

        if (method === 'POST' && pathname === '/api/v1/tools/book-weight-calc') {
          const body = await parseJsonBody(req);
          return sendJson(res, 200, { data: service.calculateBookWeight(body) });
        }

        // Auth & Onboarding (MOD-01)
        if (method === 'POST' && pathname === '/api/v1/auth/login') {
          const body = await parseJsonBody(req);
          return sendJson(res, 200, { data: service.login({ ...body, ipAddress: ip }) });
        }

        if (method === 'POST' && pathname === '/api/v1/auth/register-bidder') {
          const body = await parseJsonBody(req);
          return sendJson(res, 201, { data: service.registerBidder(body, ip) });
        }

        if (method === 'POST' && pathname === '/api/v1/auth/google-oauth') {
          const body = await parseJsonBody(req);
          return sendJson(res, 200, { data: service.loginWithGoogleOAuth(body, ip) });
        }

        if (method === 'POST' && pathname === '/api/v1/auth/verify-email') {
          const body = await parseJsonBody(req);
          return sendJson(res, 200, { data: service.verifyEmailOtp(actor, body, ip) });
        }

        if (method === 'POST' && pathname === '/api/v1/auth/whatsapp/request-otp') {
          const body = await parseJsonBody(req);
          return sendJson(res, 200, { data: service.requestWhatsappOtp(actor, body, ip) });
        }

        if (method === 'POST' && pathname === '/api/v1/auth/whatsapp/verify-otp') {
          const body = await parseJsonBody(req);
          return sendJson(res, 200, { data: service.verifyWhatsappOtp(actor, body, ip) });
        }

        if (method === 'GET' && pathname === '/api/v1/auth/me') {
          if (!actor) throw new AppError(401, 'UNAUTHORIZED', 'Token tidak valid atau kedaluwarsa.');
          return sendJson(res, 200, { data: service.getPublicUserProfile(actor.sub) });
        }

        // Admin KYC Verification, Vendor Scoring & Blacklist (MOD-01)
        if (method === 'GET' && pathname === '/api/v1/admin/bidders') {
          return sendJson(res, 200, { data: service.listBiddersForAdmin(actor) });
        }

        if (
          method === 'PATCH' &&
          (params = matchRoute(pathname, '/api/v1/admin/bidders/:userId/kyc'))
        ) {
          const body = await parseJsonBody(req);
          return sendJson(res, 200, {
            data: service.verifyBidderKyc(actor, params.userId, body, ip)
          });
        }

        if (
          method === 'POST' &&
          (params = matchRoute(pathname, '/api/v1/admin/bidders/:userId/score'))
        ) {
          const body = await parseJsonBody(req);
          return sendJson(res, 200, {
            data: service.scoreVendor(actor, params.userId, body, ip)
          });
        }

        if (
          method === 'POST' &&
          (params = matchRoute(pathname, '/api/v1/admin/bidders/:userId/blacklist'))
        ) {
          const body = await parseJsonBody(req);
          return sendJson(res, 200, {
            data: service.blacklistVendor(actor, params.userId, body, ip)
          });
        }

        if (
          method === 'POST' &&
          (params = matchRoute(pathname, '/api/v1/admin/bidders/:userId/unblacklist'))
        ) {
          const body = await parseJsonBody(req);
          return sendJson(res, 200, {
            data: service.unblacklistVendor(actor, params.userId, body, ip)
          });
        }

        // Inventory, Write-Off Deadstock & Disposal Pipeline (MOD-02)
        if (method === 'GET' && pathname === '/api/v1/internal/items') {
          return sendJson(res, 200, { data: service.listDisposalItems(actor) });
        }

        if (method === 'POST' && pathname === '/api/v1/internal/disposals') {
          const body = await parseJsonBody(req);
          return sendJson(res, 201, { data: service.createDisposalSubmission(actor, body, ip) });
        }

        if (
          method === 'POST' &&
          (params = matchRoute(pathname, '/api/v1/internal/items/:itemId/approve-dept'))
        ) {
          return sendJson(res, 200, {
            data: service.approveDisposalByDept(actor, params.itemId, ip)
          });
        }

        if (
          method === 'POST' &&
          (params = matchRoute(pathname, '/api/v1/internal/items/:itemId/verify-asset'))
        ) {
          const body = await parseJsonBody(req);
          return sendJson(res, 200, {
            data: service.verifyItemByAssetOfficer(actor, params.itemId, body, ip)
          });
        }

        if (method === 'POST' && pathname === '/api/v1/internal/lots') {
          const body = await parseJsonBody(req);
          return sendJson(res, 201, { data: service.createLotFromItem(actor, body, ip) });
        }

        // DocApproval Berjenjang LOA (MOD-02B)
        if (method === 'GET' && pathname === '/api/v1/internal/doc-approvals') {
          return sendJson(res, 200, { data: service.listDocApprovals(actor) });
        }

        if (method === 'POST' && pathname === '/api/v1/internal/doc-approvals') {
          const body = await parseJsonBody(req);
          return sendJson(res, 201, { data: service.createDocApproval(actor, body, ip) });
        }

        if (
          method === 'POST' &&
          (params = matchRoute(pathname, '/api/v1/internal/doc-approvals/:approvalId/action'))
        ) {
          const body = await parseJsonBody(req);
          return sendJson(res, 200, {
            data: service.actOnDocApproval(actor, params.approvalId, body, ip)
          });
        }

        // Survei Lokasi GA (MOD-03)
        if (method === 'GET' && pathname === '/api/v1/internal/surveys') {
          return sendJson(res, 200, { data: service.listSurveysForInternal(actor) });
        }

        if (
          method === 'PATCH' &&
          (params = matchRoute(pathname, '/api/v1/internal/surveys/:bookingId/status'))
        ) {
          const body = await parseJsonBody(req);
          return sendJson(res, 200, {
            data: service.updateSurveyStatus(actor, params.bookingId, body, ip)
          });
        }

        // Catalog, Aanwijzing/Survey & Deposit (MOD-03)
        if (method === 'GET' && pathname === '/api/v1/catalog/lots') {
          const query = {
            item_class: parsedUrl.searchParams.get('item_class') || undefined,
            sub_category_code: parsedUrl.searchParams.get('sub_category_code') || undefined,
            entity_id: parsedUrl.searchParams.get('entity_id') || undefined,
            auction_model: parsedUrl.searchParams.get('auction_model') || undefined,
            status: parsedUrl.searchParams.get('status') || undefined,
            search: parsedUrl.searchParams.get('search') || undefined
          };
          return sendJson(res, 200, { data: service.listLots(actor, query) });
        }

        if (
          method === 'GET' &&
          (params = matchRoute(pathname, '/api/v1/catalog/lots/:lotId'))
        ) {
          return sendJson(res, 200, { data: service.getLotDetail(params.lotId, actor) });
        }

        if (
          method === 'POST' &&
          (params = matchRoute(pathname, '/api/v1/bidder/lots/:lotId/aanwijzing'))
        ) {
          const body = await parseJsonBody(req);
          return sendJson(res, 201, {
            data: service.bookAanwijzing(actor, params.lotId, body, ip)
          });
        }

        if (
          method === 'POST' &&
          (params = matchRoute(pathname, '/api/v1/bidder/lots/:lotId/register-deposit'))
        ) {
          const body = await parseJsonBody(req);
          return sendJson(res, 201, {
            data: service.registerLotDeposit(actor, params.lotId, body, ip)
          });
        }

        if (method === 'GET' && pathname === '/api/v1/finance/deposits') {
          return sendJson(res, 200, { data: service.listDepositsForFinance(actor) });
        }

        if (
          method === 'PATCH' &&
          (params = matchRoute(pathname, '/api/v1/finance/deposits/:regId/verify'))
        ) {
          return sendJson(res, 200, {
            data: service.verifyDepositByFinance(actor, params.regId, ip)
          });
        }

        if (method === 'POST' && pathname === '/api/v1/finance/deposits/batch-refund') {
          return sendJson(res, 200, {
            data: service.processQueuedDepositRefunds(actor, ip)
          });
        }

        // Blind / Zero-Knowledge Sealed Bidding & Admin-Only Bid Opening (MOD-04)
        if (
          method === 'POST' &&
          (params = matchRoute(pathname, '/api/v1/bidder/lots/:lotId/bids'))
        ) {
          const body = await parseJsonBody(req);
          return sendJson(res, 201, {
            data: service.submitSealedBid(actor, params.lotId, body, ip)
          });
        }

        if (
          method === 'POST' &&
          (params = matchRoute(pathname, '/api/v1/admin/lots/:lotId/close-bidding'))
        ) {
          return sendJson(res, 200, {
            data: service.closeLotBiddingByAdmin(actor, params.lotId, ip)
          });
        }

        if (
          method === 'POST' &&
          (params = matchRoute(pathname, '/api/v1/admin/lots/:lotId/open-bids'))
        ) {
          const body = await parseJsonBody(req);
          return sendJson(res, 200, {
            data: service.openHighestBidByAdmin(actor, params.lotId, body, ip)
          });
        }

        if (
          method === 'POST' &&
          (params = matchRoute(pathname, '/api/v1/admin/lots/:lotId/decide'))
        ) {
          const body = await parseJsonBody(req);
          return sendJson(res, 200, {
            data: service.decideLotWinnerByAdmin(actor, params.lotId, body, ip)
          });
        }

        // Settlement, Weighbridge, SPK / BAST / Surat Jalan & Default (MOD-05)
        if (method === 'GET' && pathname === '/api/v1/awards') {
          return sendJson(res, 200, { data: service.listAwards(actor) });
        }

        if (
          method === 'POST' &&
          (params = matchRoute(pathname, '/api/v1/awards/:awardId/weighbridge'))
        ) {
          const body = await parseJsonBody(req);
          return sendJson(res, 201, {
            data: service.recordWeighbridgeTicket(actor, params.awardId, body, ip)
          });
        }

        if (
          method === 'PATCH' &&
          (params = matchRoute(pathname, '/api/v1/awards/:awardId/confirm-payment'))
        ) {
          return sendJson(res, 200, {
            data: service.confirmAwardPayment(actor, params.awardId, ip)
          });
        }

        if (
          method === 'POST' &&
          (params = matchRoute(pathname, '/api/v1/awards/:awardId/complete-bast'))
        ) {
          return sendJson(res, 200, {
            data: service.completeBastHandover(actor, params.awardId, ip)
          });
        }

        if (
          method === 'POST' &&
          (params = matchRoute(pathname, '/api/v1/awards/:awardId/issue-surat-jalan'))
        ) {
          const body = await parseJsonBody(req);
          return sendJson(res, 200, {
            data: service.issueSuratJalan(actor, params.awardId, body, ip)
          });
        }

        if (
          method === 'GET' &&
          (params = matchRoute(pathname, '/api/v1/awards/:awardId/documents/:docType'))
        ) {
          return sendJson(res, 200, {
            data: service.generateAwardDocument(actor, params.awardId, params.docType)
          });
        }

        if (
          method === 'POST' &&
          (params = matchRoute(pathname, '/api/v1/awards/:awardId/mark-default'))
        ) {
          const body = await parseJsonBody(req);
          return sendJson(res, 200, {
            data: service.markAwardDefault(actor, params.awardId, body, ip)
          });
        }

        // Audit Trail & Executive Reports (MOD-06)
        if (method === 'GET' && pathname === '/api/v1/admin/audit-logs') {
          return sendJson(res, 200, { data: service.getAuditReport(actor) });
        }

        if (method === 'GET' && pathname === '/api/v1/internal/reports/summary') {
          return sendJson(res, 200, { data: service.getExecutiveSummary(actor) });
        }

        throw new AppError(404, 'ENDPOINT_NOT_FOUND', `Endpoint ${method} ${pathname} tidak ditemukan.`);
      }

      // Static SPA Files
      const cleanRel = pathname === '/' ? 'index.html' : pathname.replace(/^\/+/, '');
      const resolvedPath = path.resolve(publicDir, cleanRel);
      if (!resolvedPath.startsWith(publicDir)) {
        res.writeHead(403);
        return res.end('Forbidden');
      }

      if (fs.existsSync(resolvedPath) && fs.statSync(resolvedPath).isFile()) {
        const ext = path.extname(resolvedPath).toLowerCase();
        res.writeHead(200, {
          'Content-Type': MIME_TYPES[ext] || 'application/octet-stream',
          'Cache-Control': 'no-cache'
        });
        return fs.createReadStream(resolvedPath).pipe(res);
      }

      const indexFile = path.join(publicDir, 'index.html');
      res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
      return fs.createReadStream(indexFile).pipe(res);
    } catch (err) {
      if (err instanceof AppError) {
        return sendJson(res, err.statusCode, {
          error: { code: err.code, message: err.message }
        });
      }
      return sendJson(res, 500, {
        error: { code: 'INTERNAL_SERVER_ERROR', message: err.message || 'Terjadi kesalahan server.' }
      });
    }
  });

  return { server, store, service };
}

if (require.main === module) {
  const port = Number(process.env.PORT || 3000);
  const { server } = createAppServer();
  server.listen(port, () => {
    console.log(`[Antigravity Write-Off & Blind-Auction Server v2.0] Berjalan siap pakai di http://localhost:${port}`);
  });
}

module.exports = { createAppServer };
