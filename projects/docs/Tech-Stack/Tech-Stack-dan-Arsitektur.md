# Tech Stack & Arsitektur Teknis Sistem
## Platform Website Lelang Asset Manajemen & Barang Rosok

- **Kode Dokumen:** `TECH-AUC-001`
- **Disusun Oleh:** **Antigravity** & `@dev-i`

---

## 1. Keputusan Arsitektur & Tech Stack (Zero-Friction, Production-Ready Blueprint)

| Lapisan | Teknologi yang Digunakan | Alasan Arsitektural |
| :--- | :--- | :--- |
| **Runtime & Backend API** | **Node.js v20 LTS** (`node:http`, Modular REST Architecture) | Performa I/O tinggi, bebas kompilasi C++ yang rentan gagal di Windows, siap dijalankan langsung (`npm start`) maupun dikontainerisasi (Docker). |
| **Kriptografi Blind-Bid** | **Native `node:crypto`** (`AES-256-GCM`, `scrypt`, `HMAC/SHA-256`) | Enkripsi terotentikasi standar industri untuk menyegel nominal penawaran (`sealed_bids`) sehingga database pun tidak menyimpan angka penawaran secara *plaintext*. |
| **Penyimpanan Data & DDL** | **Transactional Persistent Store** (`projects/src/data/`) + **PostgreSQL/SQLite DDL Schema** (`projects/src/db/schema.sql`) | Berjalan *out-of-the-box* secara atomik dengan data awal (*seed*) realistis, sekaligus menyediakan skema SQL relasional penuh untuk deployment skala enterprise. |
| **Frontend Web Portal** | **Modern Responsive SPA** (HTML5, CSS3 Enterprise Design System, Vanilla ES2023 Modules) | Memuat tiga portal peran terisolasi (**Portal Bidder**, **Portal Internal Department**, **Portal Admin Lelang & Finance/Asset**) dengan sinkronisasi jam server real-time dan *zero external bundler lag*. |
| **Automated Test Suite** | **Node.js Native Test Runner** (`node:test` & `node:assert/strict`) | Pengujian integrasi HTTP end-to-end dan *penetration test* kebocoran *Blind Highest-Bid* tanpa ketergantungan pustaka pihak ketiga yang berat. |

---

## 2. Arsitektur Lapisan Keamanan Blind Highest-Bid

```mermaid
flowchart LR
    Client["Browser Client\n(Bidder / Internal / Admin)"] --> Router["API Router & Auth Middleware\n(Bearer Session + Role Guard)"]
    Router --> Serializer["Role-Aware DTO Serializer\n(Strips Highest-Bid & Secret Reserve)"]
    Router --> Vault["Sealed-Bid Crypto Vault\n(AES-256-GCM Encrypt/Decrypt)"]
    Vault --> Audit["Hash-Chained Audit Logger\n(SHA-256 Immutable Chain)"]
    Serializer --> Store[("Transactional Data Store\n& SQL Schema")]
    Vault --> Store
    Audit --> Store
```

### Tiga Garis Pertahanan (*Defense-in-Depth*) Fitur Hidden Highest-Bid:
1. **Lapisan Penyimpanan (Encryption-at-Rest):** Saat bidder memasang harga, nominal langsung dienkripsi menggunakan `AES-256-GCM` dengan `IV` acak unik per tawaran dan `AuthTag` integritas. Tabel `sealed_bids` sama sekali tidak memiliki kolom nominal angka terbuka.
2. **Lapisan API & DTO (Zero-Leak Serializer):** Endpoint katalog dan status penawaran bidder hanya mengembalikan `my_bid` (didekripsi khusus untuk pemilik token itu sendiri) dan tidak pernah menghitung atau menyertakan `max(bid)`, `rank`, maupun `total_bids`.
3. **Lapisan Otorisasi Pembukaan (`Admin Bid-Opening Gate`):** Endpoint `POST /api/v1/admin/lots/:id/open-bids` memeriksa tiga syarat sekaligus:
   - Role wajib `AUCTION_ADMIN`.
   - Verifikasi **Step-Up PIN / 2FA Admin** valid.
   - Pencatatan wajib ke `immutable_audit_logs` berantai hash sebelum hasil dekripsi peringkat penawaran dikembalikan ke layar Admin.
