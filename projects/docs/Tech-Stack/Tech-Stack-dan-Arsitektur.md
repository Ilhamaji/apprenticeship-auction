# Arsitektur Sistem Agnostik Tech-Stack (System Analyst Blueprint v2.2)
## Platform Website Lelang Write-Off Deadstock 2026, Asset Manajemen & Barang Rosok

- **Kode Dokumen:** `TECH-AUC-002`
- **Versi:** `2.2`
- **Disusun Oleh:** `@sa-i` (System Analyst) & **Antigravity**
- **Catatan Transisi:** Dokumen ini mendefinisikan **arsitektur logis & kontrak antarmuka (Ports & Adapters)** yang *independen terhadap bahasa pemrograman atau framework* (dapat diimplementasikan pada Laravel/PHP, Go, NestJS/TypeScript, Spring Boot/Java, .NET, React/Next.js, maupun Vue/Nuxt). Implementasi Node.js pada `projects/src/` berstatus sebagai **Reference Prototype v2.1**.

---

## 1. Arsitektur Lapisan Logis (Clean / Hexagonal Architecture)

Agar perubahan *tech stack* di masa depan tidak mengubah aturan bisnis lelang maupun skema data inti, sistem dipisahkan menjadi 4 lapisan logis dengan batas kontrak (*Ports*) yang tegas:

| Lapisan Logis | Tanggung Jawab Bisnis (Wajib di Stack Apa Pun) | Kontrak Interface (*Ports*) | Referensi Implementasi Saat Ini (`src/`) |
| :--- | :--- | :--- | :--- |
| **1. Presentation & UI Layer** | Render antarmuka responsif berbasis **Design Token & Proporsi `%`** ([`STD-UIUX-RESP-001`](../Standard/Design-Token-dan-Responsive-Spec.md)), kontrol **Icon-Only + Pure-Text Hover Toast**, & state onboarding bertahap. | HTTP REST JSON `/api/v1/*` + Bearer Token | SPA Vanilla (`src/public/`) sebagai prototipe |
| **2. Application & RBAC Guard Layer** | Autentikasi, ekstraksi `client_ip`, otorisasi terpusat berbasis **13 Role & Permission Keys** ([`STD-RBAC-AUC-001`](../Standard/RBAC-Matriks-dan-Otentikasi.md)), serta Step-Up PIN Pembukaan Bersama. | `AuthProviderPort` (Google OIDC + Lokal)<br>`MessagingGatewayPort` (Email OTP & WhatsApp API)<br>`AccessControlPort` (`checkPermission`) | `src/constants/rbac.js` + `src/server.js` |
| **3. Domain & Governance Engine** | Taksonomi Write-Off/Aset/Rosok, kalkulator berat buku (stok minus = `0`), CSR All/Sebagian, isolasi Buyer vs Supplier, kelipatan bid, **Anti-Sniping Auto-Extend**, **LOA DocApproval**, Survei GA, Timbangan, Generator SPK/BAST/SJ, & Vendor Scoring/Blacklist. | `DocApprovalPort` (Sync LOA Manager→GM→MD)<br>`DocumentRendererPort` (PDF Generator SPK/BAST/SJ)<br>`CryptoVaultPort` (AES-256-GCM Zero-Knowledge + Hash-Chain SHA-256) | `src/services/auctionService.js` + `src/constants/taxonomy.js` + `src/security/cryptoVault.js` |
| **4. Persistence & Audit Store** | Penyimpanan relasional transaksional (ACID), tabel `sealed_bids` tanpa kolom nominal *plaintext*, serta tabel `immutable_audit_logs` (*append-only*). | SQL DDL Standar ([`ERD-AUC-002`](../ERD/ERD-dan-Kamus-Data.md)) | `src/db/schema.sql` & `src/db/store.js` |

---

## 2. Alur Keamanan Zero-Knowledge & Port Integrasi

```mermaid
flowchart LR
    Client["Web / Mobile Client<br/>(Icon-First UI)"] -->|REST JSON + Bearer| API["API Gateway & IP Capture"]
    API --> RBAC["AccessControlPort<br/>(13 Role + Email/WA Verified Gate)"]
    RBAC -->|Google OAuth / OTP| ExtAuth["Auth & Messaging Ports<br/>(Google OIDC + WhatsApp Gateway)"]
    RBAC -->|LOA Tier Check| LOA["DocApprovalPort<br/>(Manager -> GM -> Direksi)"]
    RBAC -->|Submit Bid| Vault["CryptoVaultPort<br/>(AES-256-GCM + AAD lotId:userId)"]
    Vault -->|Cek Detik Akhir| Extend["Auto-Extend Watchdog"]
    Extend --> DB[("Relational DB<br/>(Ciphertext Only + Audit SHA-256 + IP)")]
    Admin["AUCTION_ADMIN (saat BIDDING_OPEN)"] -->|Coba Buka Bid| Block["DITOLAK 409 LOT_STILL_OPEN"]
```

---

## 3. Aturan Baku Jika Tech Stack Berubah di Masa Depan
1. **Skema Data & Kontrak API Tidak Berubah:** Setiap implementasi baru (mis. pindah ke PostgreSQL + Go/Laravel/NestJS + Next.js) wajib mempertahankan nama endpoint `/api/v1/*`, payload JSON `GET /api/v1/rbac/matrix`, serta kolom DDL pada [`schema.sql`](../../src/db/schema.sql).
2. **Enkripsi Zero-Knowledge Dipertahankan pada Layer Vault:** Nominal bid **wajib** dienkripsi sebelum menyentuh database menggunakan AEAD (`AES-256-GCM`) dengan *Associated Data* (`lotId:bidderUserId`). Kunci dekripsi hanya boleh diakses setelah status lot `BIDDING_CLOSED` + verifikasi Step-Up PIN Pembukaan Bersama.
3. **Integrasi Eksternal Melalui Adapter:**
   - **Google OAuth:** Tukar ID Token Google (`sub`, `email`, `email_verified`) di *backend adapter*, jangan mempercayai email dari *client* tanpa verifikasi *signature* Google.
   - **WhatsApp Wajib:** Hubungkan `MessagingGatewayPort` ke provider WhatsApp Business API resmi untuk mengirim kode OTP 6 digit dan notifikasi status survei GA, status bid, serta terbitnya SPK/Surat Jalan.
4. **Kepatuhan Design System & UI Spec:** Frontend framework apa pun wajib mematuhi [`Design-Token-dan-Responsive-Spec.md`](../Standard/Design-Token-dan-Responsive-Spec.md) (rasio proporsi `%`, 6 skala font, icon-only + pure-text toast, & timeline histori berurutan).
