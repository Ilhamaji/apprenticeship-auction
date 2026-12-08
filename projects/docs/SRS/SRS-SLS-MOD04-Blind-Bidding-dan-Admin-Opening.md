# SRS / SLS — MOD-04: Blind/Sealed Bidding Engine & Admin-Only Bid Opening

- **Kode Modul:** `MOD-04`
- **Nama Modul:** Sealed/Blind Highest-Bid Engine, Zero-Leak Security Layer & Admin Bid-Opening Room
- **Prioritas Keamanan:** **KRITIS (Core Differentiator)**
- **Aktor Terlibat:** `BIDDER_INDIVIDUAL`, `BIDDER_CORPORATE`, `AUCTION_ADMIN`

---

## 1. Tujuan & Aturan Bisnis Mutlak
Modul ini mengatur inti transaksi penawaran harga dengan aturan keamanan informasi ketat:
1. **Blind Highest-Bid bagi Seluruh Bidder:** Para bidder — **baik sebelum maupun SESUDAH memasang harga** — **TIDAK DAPAT melihat** nominal bid tertinggi saat ini, peringkat penawarannya, jumlah selisih dengan penawar tertinggi, maupun nominal bid peserta lain.
2. **Blind Highest-Bid bagi Non-Admin Internal:** User Internal Department (`DEPT_USER`, `DEPT_APPROVER`) maupun `ASSET_OFFICER` dan `FINANCE_OFFICER` **TIDAK DAPAT melihat** nominal bid yang masuk maupun bid tertinggi sebelum dibuka dan diumumkan resmi oleh Admin.
3. **Admin-Only Bid Opening:** Hanya **`AUCTION_ADMIN`** yang memiliki otoritas dan akses fitur **"Buka Bid Tertinggi (Open Sealed Bids)"**, dilengkapi verifikasi ulang identitas Admin (*Step-Up Auth*) dan pencatatan *Immutable Audit Log*.

---

## 2. Alur Urutan Sistem (Sequence Diagram)

```mermaid
sequenceDiagram
    autonumber
    actor B1 as Bidder A (Sudah Pasang Harga)
    actor B2 as Bidder B (Sudah Pasang Harga)
    participant API as Blind-Bid API & Encryption Service
    participant DB as Sealed Bid Vault (DB)
    actor ADM as Admin Lelang (AUCTION_ADMIN)

    B1->>API: POST /bidder/lots/101/bids (Rp 55.000.000)
    API->>DB: Validasi Eligibility + Enkripsi AES-256-GCM + Simpan Sealed Bid
    API-->>B1: 201 Created (Hanya menampilkan Bid Pribadi: Rp 55.000.000, Status: SEALED)

    B2->>API: POST /bidder/lots/101/bids (Rp 62.500.000)
    API->>DB: Validasi Eligibility + Enkripsi AES-256-GCM + Simpan Sealed Bid
    API-->>B2: 201 Created (Hanya menampilkan Bid Pribadi: Rp 62.500.000, Status: SEALED)

    B1->>API: GET /bidder/lots/101/my-status (Coba cek posisi lelang)
    API-->>B1: { my_latest_bid: 55000000, status: "TERCATAT & TERKUNCI", highest_bid: null (OMITTED) }
    Note over B1,B2: Bidder A & B sama-sama TIDAK TAHU siapa tertinggi & berapa angka tertinggi!

    Note over API,ADM: Waktu Lelang Berakhir (bidding_close_at terlewati)
    ADM->>API: POST /admin/lots/101/open-bids ( + Token Step-Up Auth / OTP Admin )
    API->>DB: Catat Immutable Audit Log (Admin ID, IP, Timestamp)
    API->>DB: Dekripsi Seluruh Bid Valid Lot 101 & Hitung Peringkat Tertinggi
    API-->>ADM: Menampilkan Bid Tertinggi: Rp 62.500.000 (Bidder B) & Daftar Peringkat Lengkap
```

---

## 3. Spesifikasi Fungsional (Functional Requirements)

### FR-04.01 — Pemasangan Harga Terkunci (*Submit Sealed Bid*)
- **Prasyarat Sistem:**
  1. Akun berstatus `KYC VERIFIED` (dan `has_b3_license = true` jika lot B3).
  2. Status deposit pada lot tersebut `ELIGIBLE` (`DEPOSIT_VERIFIED`).
  3. Waktu server berada di dalam rentang `bidding_open_at <= server_now <= bidding_close_at`.
- **Validasi Nominal Input:**
  - Jika lot berkonfigurasi `SHOW_FLOOR_PRICE`, sistem memvalidasi `bid_amount >= floor_price`. Jika `HIDDEN_RESERVE_PRICE`, sistem menerima angka berapa pun di atas nilai minimum teknis (`> Rp 0` dan kelipatan pecahan Rupiah valid, misal kelipatan `Rp 1.000` untuk per-KG atau `Rp 50.000` untuk per-LOT).
  - Untuk lot barang rosok satuan berat (`pricing_uom = KG` atau `TON`), UI menampilkan kalkulator simulasi jelas: *"Anda menawar **Rp 8.500 / KG** (Estimasi total untuk ±2.000 KG = Rp 17.000.000; nilai akhir mengikuti timbangan aktual)"*.
- **Konfirmasi & Tanda Terima Digital:**
  - Bidder wajib mencentang persetujuan mengikat dan menekan konfirmasi modal.
  - Sistem mengembalikan **Kode Resi Penawaran (`bid_receipt_hash`)** sebagai bukti sah bahwa tawaran telah masuk dan tidak bisa diubah pihak mana pun.

### FR-04.02 — Tampilan Layar Bidder Setelah Memasang Harga (*Strict Blind View*)
- Setelah memasang harga, halaman detail lot pada akun Bidder **HANYA** menampilkan:
  1. Nominal tawaran milik dirinya sendiri (`Penawaran Anda: Rp 55.000.000`).
  2. Waktu server saat tawaran diterima & `bid_receipt_hash`.
  3. Badge status: `"Penawaran Terkunci — Menunggu Pembukaan oleh Admin"`.
  4. Sisa waktu lelang (*countdown*).
- **DILARANG Menampilkan:**
  - Angka penawaran tertinggi saat ini.
  - Notifikasi *"Penawaran Anda terlampaui (Outbid)"* — **tidak boleh ada notifikasi outbid** karena notifikasi outbid akan membocorkan fakta bahwa ada bidder lain yang menawar lebih tinggi!
  - Peringkat sementara (`Rank #1`, `Rank #2`, dst.) atau jumlah total bid yang masuk.

### FR-04.03 — Revisi Bid Pribadi Secara Buta (*Opsional Sesuai Kebijakan Sesi*)
- Apabila sesi disetel `SINGLE_FINAL_BID`: Tombol pasang harga langsung nonaktif setelah 1x submit sukses.
- Apabila sesi disetel `ALLOW_BLIND_SELF_INCREASE`: Bidder boleh memperbarui tawarannya sebelum `bidding_close_at` dengan syarat **wajib lebih tinggi dari tawaran pribadinya sendiri sebelumnya** (`new_bid > my_previous_bid`), tanpa indikasi apa pun mengenai posisi tawaran peserta lain.

### FR-04.04 — Ruang Pembukaan Bid Khusus Admin (*Admin-Only Bid Opening Room*)
- Hanya dapat diakses oleh role `AUCTION_ADMIN`.
- **Mode Penguncian Waktu (*Time-Lock Gate*):**
  - Secara baku (*Standard Policy*), tombol **"Buka Bid Tertinggi"** terkunci oleh sistem hingga `server_now > bidding_close_at` (lelang resmi tutup), sehingga tidak seorang pun (bahkan Admin) dapat melihat angka sebelum penutupan.
  - *(Konfigurasi Kebijakan Perusahaan)* Jika perusahaan membutuhkan fitur *Supervisor Live Inspection* bagi Kepala Panitia Lelang saat lelang masih berjalan, akses tersebut dikendalikan oleh flag khusus `ALLOW_PRECLOSE_ADMIN_PEEK` (default: **`FALSE` / NONAKTIF**) dan setiap pengintipan dicatat sebagai *High-Severity Security Audit Event*.
- **Prosedur Pembukaan oleh Admin:**
  1. Admin memilih Lot berstatus `BIDDING_CLOSED` lalu klik **"Buka Kotak Penawaran (Reveal Highest Bid)"**.
  2. Sistem meminta **Step-Up Authentication** (input kode 2FA/OTP Admin + catatan berita acara pembukaan).
  3. Sistem mendekripsi seluruh bid pada lot tersebut, mengurutkan dari tertinggi ke terendah, dan menampilkan:
     - **Bid Tertinggi (`#1 Highest Bid`)**, identitas Bidder, waktu masuk presisi milidetik, serta perbandingan terhadap `reserve_price` (Apakah `>= Harga Limit` atau `< Harga Limit`).
     - Daftar peringkat lengkap seluruh penawar (`#1`, `#2`, `#3`, dst.).

### FR-04.05 — Resolusi Nilai Seri (*Tie-Breaker*) & Penetapan Pemenang
- **Jika terdapat >= 2 Bidder dengan nominal tertinggi yang sama persis:**
  - Sistem otomatis memberi penanda `TIE_DETECTED` dan mengurutkan berdasarkan `server_received_at ASC` (penawar yang mengirim harga lebih awal berada di urutan `#1`).
  - Admin dapat memilih: **(a)** Menetapkan penawar tercepat sebagai pemenang sesuai aturan baku lelang, atau **(b)** Membuka putaran *Blind Tie-Break* singkat (misal 2 jam) yang hanya diikuti oleh peserta yang nilainya seri.
- **Keputusan Admin pada Lot:**
  - `AWARD_WINNER`: Menetapkan penawar tertinggi sebagai Pemenang Resmi -> Memicu penerbitan Invoice di `MOD-05` dan mengirim notifikasi hasil (*Menang* kepada pemenang, *Tidak Menang & Proses Refund Deposit* kepada peserta lain — **tanpa wajib mempublikasikan nominal pemenang ke publik jika kebijakan perusahaan bersifat tertutup**).
  - `BELOW_RESERVE_REAUCTION` / `CANCEL_LOT`: Jika bid tertinggi masih di bawah `reserve_price_secret` dan manajemen menolak melepas, lot dinyatakan gagal/lelang ulang dan seluruh deposit peserta otomatis masuk antrean refund 100%.

---

## 4. Spesifikasi Tingkat Sistem (SLS — Isolasi Data, Enkripsi & Kontrak API)

### 4.1 Desain Tabel Terisolasi (Database Vault)
- **`sealed_bids`** *(Append-Only, Tidak Boleh Di-Join oleh Endpoint Publik/Bidder)*:
  - `id` (`UUID`, PK)
  - `lot_id` (`UUID`, FK -> `auction_lots.id`, Indexed)
  - `bidder_user_id` (`UUID`, FK -> `users.id`, Indexed)
  - `revision_no` (`INT`, default `1`)
  - `bid_amount_ciphertext` (`BYTEA` / `TEXT` — hasil enkripsi `AES-256-GCM` dari nominal bid)
  - `encryption_iv_and_tag` (`BYTEA` / `TEXT`)
  - `bid_commitment_hash` (`CHAR(64)` — `SHA-256(lot_id + bidder_id + amount + server_timestamp + salt)` sebagai resi integritas)
  - `is_latest_for_bidder` (`BOOLEAN`)
  - `server_received_at` (`TIMESTAMPTZ(6)` — presisi mikrodetik)
  - `client_ip` & `user_agent`
- **`bid_opening_ceremonies`** *(Tabel Hasil Pembukaan Resmi oleh Admin)*:
  - `id`, `lot_id`, `opened_by_admin_id`, `opened_at`, `step_up_auth_verified`, `total_valid_bids`, `highest_bid_id`, `highest_bid_amount_decrypted`, `meets_reserve_price`, `decision_status`, `admin_notes`

### 4.2 Perbandingan Kontrak Response JSON (Zero-Leak Verification)

**A. Response untuk `BIDDER` yang sudah memasang harga (`GET /api/v1/bidder/lots/{lotId}/bid-status`):**
```json
{
  "lot_id": "lot-101",
  "lot_status": "BIDDING_OPEN",
  "pricing_uom": "LOT",
  "server_time": "2026-12-10T13:45:12.104+07:00",
  "bidding_close_at": "2026-12-10T15:00:00.000+07:00",
  "my_bid": {
    "submitted": true,
    "amount": 55000000,
    "revision_no": 1,
    "submitted_at": "2026-12-10T10:12:04.552+07:00",
    "receipt_hash": "9f86d081884c7d659a2feaa0c55ad015a3bf4f1b2b0b822cd15d6c15b0f00a08",
    "status": "SEALED_LOCKED"
  }
}
```
*(Perhatikan: Tidak ada field `highest_bid`, `is_leading`, `rank`, maupun `total_bids`!)*

**B. Response Eksklusif untuk `AUCTION_ADMIN` setelah Eksekusi Buka Bid (`POST /api/v1/admin/lots/{lotId}/open-bids`):**
```json
{
  "lot_id": "lot-101",
  "opened_by": "admin-lelang-01",
  "opened_at": "2026-12-10T15:02:18.901+07:00",
  "audit_log_id": "aud-99281",
  "reserve_price": 50000000,
  "highest_bid": {
    "bid_id": "bid-882",
    "bidder_id": "usr-ext-44",
    "bidder_name": "CV Logam Jaya Abadi",
    "amount": 62500000,
    "meets_reserve": true,
    "submitted_at": "2026-12-10T14:58:11.009+07:00"
  },
  "ranked_bids": [
    { "rank": 1, "bidder_name": "CV Logam Jaya Abadi", "amount": 62500000, "submitted_at": "2026-12-10T14:58:11.009+07:00" },
    { "rank": 2, "bidder_name": "Budi Santoso", "amount": 55000000, "submitted_at": "2026-12-10T10:12:04.552+07:00" }
  ]
}
```

### 4.3 Kriteria Penerimaan Keamanan (Security Acceptance Criteria)
1. Pemanggilan `GET / POST /admin/lots/{lotId}/open-bids` oleh token `BIDDER`, `DEPT_USER`, `ASSET_OFFICER`, atau `FINANCE_OFFICER` wajib ditolak dengan `HTTP 403 Forbidden` dan dicatat sebagai percobaan akses ilegal di log keamanan.
2. Tidak ada satu pun query GraphQL/REST/WebSocket untuk publik atau bidder yang membaca kolom `bid_amount_ciphertext` milik `user_id` lain.
3. Apabila seorang `AUCTION_ADMIN` membuka bid tertinggi, log pembukaan tidak dapat dihapus bahkan oleh `AUCTION_ADMIN` itu sendiri.
