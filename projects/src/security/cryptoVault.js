'use strict';

const crypto = require('node:crypto');

// Kunci master brankas sealed-bid & token sesi (dapat di-override via ENV di produksi)
const VAULT_SECRET = process.env.SEALED_BID_VAULT_KEY || 'agy-v09-enterprise-sealed-bid-vault-master-secret-2026';
const SESSION_SECRET = process.env.SESSION_HMAC_SECRET || 'agy-v09-enterprise-session-hmac-secret-2026';

// Derivasi kunci 32-byte (256-bit) untuk AES-256-GCM
const SEALED_BID_KEY = crypto.scryptSync(VAULT_SECRET, 'sealed-bid-aes256-salt', 32);

/**
 * Hash password atau Step-Up PIN Admin menggunakan scrypt
 */
function hashSecret(plainText) {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(String(plainText), salt, 64).toString('hex');
  return `${salt}:${derived}`;
}

function verifySecret(plainText, storedHash) {
  if (!storedHash || !storedHash.includes(':')) return false;
  const [salt, keyHex] = storedHash.split(':');
  const derivedBuf = crypto.scryptSync(String(plainText), salt, 64);
  const storedBuf = Buffer.from(keyHex, 'hex');
  if (derivedBuf.length !== storedBuf.length) return false;
  return crypto.timingSafeEqual(derivedBuf, storedBuf);
}

/**
 * Enkripsi nominal penawaran menggunakan AES-256-GCM + AAD (lotId:bidderUserId)
 * Sehingga database sama sekali TIDAK menyimpan nominal penawaran secara plaintext,
 * dan ciphertext tidak dapat dipindah silang antar-lot atau antar-bidder.
 */
function encryptBidAmount(amountInteger, lotId, bidderUserId) {
  const cleanAmount = Math.trunc(Number(amountInteger));
  if (!Number.isSafeInteger(cleanAmount) || cleanAmount <= 0) {
    throw new Error('Nominal penawaran harus berupa bilangan bulat positif.');
  }
  const iv = crypto.randomBytes(12); // Standar 96-bit IV untuk AES-GCM
  const cipher = crypto.createCipheriv('aes-256-gcm', SEALED_BID_KEY, iv);
  const aad = Buffer.from(`${lotId}:${bidderUserId}`, 'utf8');
  cipher.setAAD(aad);

  const payload = JSON.stringify({ amount: cleanAmount });
  const encrypted = Buffer.concat([cipher.update(payload, 'utf8'), cipher.final()]);
  const authTag = cipher.getAuthTag();

  return {
    ciphertext: encrypted.toString('hex'),
    iv: iv.toString('hex'),
    authTag: authTag.toString('hex')
  };
}

/**
 * Dekripsi nominal penawaran — HANYA boleh dipanggil untuk:
 * 1) Menampilkan bid milik bidder itu sendiri (self-view), ATAU
 * 2) Proses resmi pembukaan Bid Tertinggi oleh AUCTION_ADMIN yang telah terverifikasi Step-Up PIN.
 */
function decryptBidAmount(ciphertextHex, ivHex, authTagHex, lotId, bidderUserId) {
  const decipher = crypto.createDecipheriv(
    'aes-256-gcm',
    SEALED_BID_KEY,
    Buffer.from(ivHex, 'hex')
  );
  decipher.setAAD(Buffer.from(`${lotId}:${bidderUserId}`, 'utf8'));
  decipher.setAuthTag(Buffer.from(authTagHex, 'hex'));

  const decrypted = Buffer.concat([
    decipher.update(Buffer.from(ciphertextHex, 'hex')),
    decipher.final()
  ]);
  const parsed = JSON.parse(decrypted.toString('utf8'));
  return parsed.amount;
}

/**
 * Membuat kode resi komitmen SHA-256 bagi Bidder sebagai bukti sah tawaran terkunci
 */
function computeBidReceiptHash({ lotId, bidderUserId, amount, revisionNo, serverReceivedAt }) {
  return crypto
    .createHash('sha256')
    .update(`${lotId}|${bidderUserId}|${amount}|rev:${revisionNo}|${serverReceivedAt}|${VAULT_SECRET}`)
    .digest('hex');
}

/**
 * Hash-Chaining SHA-256 untuk Immutable Audit Log (MOD-06)
 */
function computeAuditChainHash(prevHash, logPayload) {
  const canonical = JSON.stringify({
    prevHash,
    eventCategory: logPayload.event_category,
    eventAction: logPayload.event_action,
    actorUserId: logPayload.actor_user_id || null,
    actorRole: logPayload.actor_role || null,
    targetEntity: logPayload.target_entity,
    targetId: logPayload.target_id,
    metadataJson: logPayload.metadata_json,
    ipAddress: logPayload.ip_address,
    createdAt: logPayload.created_at
  });
  return crypto.createHash('sha256').update(canonical).digest('hex');
}

/**
 * Pembuatan & verifikasi Signed Session Token (HMAC-SHA256)
 */
function createSessionToken(user) {
  const payload = {
    sub: user.id,
    email: user.email,
    role: user.role,
    user_type: user.user_type,
    department_id: user.department_id || null,
    exp: Date.now() + 12 * 60 * 60 * 1000 // 12 jam
  };
  const base64Payload = Buffer.from(JSON.stringify(payload), 'utf8').toString('base64url');
  const sig = crypto
    .createHmac('sha256', SESSION_SECRET)
    .update(base64Payload)
    .digest('base64url');
  return `${base64Payload}.${sig}`;
}

function verifySessionToken(token) {
  if (!token || typeof token !== 'string' || !token.includes('.')) return null;
  const [base64Payload, sig] = token.split('.');
  const expectedSig = crypto
    .createHmac('sha256', SESSION_SECRET)
    .update(base64Payload)
    .digest('base64url');
  const sigBuf = Buffer.from(sig);
  const expBuf = Buffer.from(expectedSig);
  if (sigBuf.length !== expBuf.length || !crypto.timingSafeEqual(sigBuf, expBuf)) {
    return null;
  }
  try {
    const payload = JSON.parse(Buffer.from(base64Payload, 'base64url').toString('utf8'));
    if (!payload.exp || Date.now() > payload.exp) return null;
    return payload;
  } catch {
    return null;
  }
}

module.exports = {
  hashSecret,
  verifySecret,
  encryptBidAmount,
  decryptBidAmount,
  computeBidReceiptHash,
  computeAuditChainHash,
  createSessionToken,
  verifySessionToken
};
