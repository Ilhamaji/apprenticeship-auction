# SRS / SLS — MOD-02: Write-Off Deadstock, Kalkulator Berat Buku, HPS & LOA DocApproval

- **Kode Modul:** `MOD-02`
- **Versi:** `2.0`
- **Aktor Terlibat:** `SCM_COORDINATOR`, `DEPT_USER`, `DEPT_APPROVER`, `ASSET_OFFICER`, `LOA_MANAGER`, `LOA_GM`, `LOA_DIRECTOR`, `AUCTION_ADMIN`

---

## 1. Tujuan & Ruang Lingkup Modul
Mengatur pendataan objek lelang lintas entity (`ent-solo-hq`, `ent-pt-a`, `ent-pt-b`, `ent-pt-c`) dengan prioritas **Write-Off Deadstock 2026**, penghitungan berat buku berbasis spesifikasi fisik, pemisahan alokasi CSR, penentuan HPS & kelipatan penawaran, serta persetujuan berjenjang LOA terintegrasi **DocApproval**.

---

## 2. Taksonomi Objek Lelang (`ITEM_TAXONOMY`)

### 2.1 Write-Off Deadstock 2026 (`WRITE_OFF_DEADSTOCK` — Prioritas Terdekat)
1. **`WDS-BOOK` — Deadstock Buku (Write-Off by Kg):**
   - Stok minus otomatis dinolkan saat sortir stok riil (*real stock vs non-real stock*).
   - **Rumus Kalkulasi Berat Buku (`calculateBookWeightKg`):**
     - `area_m2 = (length_cm / 100) * (width_cm / 100)`
     - `interior_g = area_m2 * (pages / 2) * paper_gsm`
     - `cover_g = area_m2 * 2 * cover_gsm` *(default `260 GSM`)*
     - `per_book_kg = (interior_g + cover_g) / 1000`
     - `total_weight_kg = per_book_kg * max(0, trunc(stock_qty))`
2. **`WDS-NONBOOK` — Deadstock Non-Buku:**
   - ATK, tas promosi, merchandise, kemasan, dan produk jadi tidak bergerak (*non-moving*).

### 2.2 Asset Manajemen (`MANAGED_ASSET`) & Barang Rosok (`SCRAP_ROSOK`)
- Tetap mencakup `AST-VEH`, `AST-IT` (wajib sertifikasi *Data-Wipe*), `AST-MCH`, `AST-FUR`, `AST-OBS`, serta `SCR-FER`, `SCR-NFR`, `SCR-EWASTE`, `SCR-NONMTL`, `SCR-B3` (wajib izin KLHK), dan `SCR-MIX`.

---

## 3. Spesifikasi Fungsional Write-Off 2026 & LOA DocApproval

### FR-02.01 — Multi-Entity, Model Lelang & Alokasi CSR
- Setiap item & lot terikat pada `entity_id` (misal **Kantor Pusat Solo**) dan `auction_model`:
  - **`TERPUSAT`:** Dikelola serentak oleh SCM/IT untuk undangan & pembukaan terpusat.
  - **`MANDIRI`:** Dieksekusi oleh entity cabang dengan kontrol timeline SCM & Finance.
- Setiap item membawa status **Alokasi CSR** (`csr_allocation`):
  - `NONE`: 100% komersial untuk dilelang.
  - `CSR_SEBAGIAN`: sebagian disisihkan untuk donasi CSR, sisa stok riil dilelang.
  - `CSR_ALL`: 100% dialokasikan CSR (`status = CSR_ALLOCATED`); sistem menolak keras pembuatan lot komersial (`400 CSR_ALL_BLOCKED_FROM_AUCTION`).

### FR-02.02 — Media Kondisi (Foto/Video), Kelayakan, HPS & Kelipatan Bid
- Item & lot menyimpan `media_gallery` (`photos[]`, `video_url`), `condition_status`, dan `storage_location`.
- Saat merakit lot (`POST /api/v1/internal/lots`), tim internal menetapkan `floor_price` (Harga Pembuka), `reserve_price_secret` (HPS / Harga Limit Rahasia), **`bid_increment`** (kelipatan penawaran wajib), `deposit_amount`, serta parameter **Auto-Extend** (`auto_extend_enabled`, `auto_extend_window_sec`, `auto_extend_duration_sec`).

### FR-02.03 — Approval Berjenjang LOA & Integrasi DocApproval
- Alur persetujuan digital terintegrasi `DOC_APPROVALS` (`HPS_PROPOSAL`, `AUCTION_TERMS`, `WINNER_AWARD_LOA`) menentukan tingkatan LOA otomatis:
  - Nilai transaksi `<= Rp 50.000.000`: `LOA_MANAGER`
  - Nilai transaksi `<= Rp 250.000.000`: `LOA_MANAGER -> LOA_GM`
  - Nilai transaksi `> Rp 250.000.000` atau semua dokumen `HPS_PROPOSAL` ke MD: `LOA_MANAGER -> LOA_GM -> LOA_DIRECTOR`
- Setiap langkah memvalidasi role aktor yang berhak (`403 LOA_STEP_ROLE_MISMATCH` jika tidak sesuai urutan) dan mencatat referensi `DOCAPV/LOA/...` ke Audit Log.

---

## 4. Kontrak Endpoint Utama
- `GET /api/v1/entities` & `GET /api/v1/taxonomy`
- `POST /api/v1/tools/book-weight-calc` — Kalkulator berat deadstock buku & normalisasi stok minus.
- `GET /api/v1/internal/items`, `POST /api/v1/internal/disposals`, `POST /api/v1/internal/lots`
- `GET /api/v1/internal/doc-approvals`, `POST /api/v1/internal/doc-approvals`, `POST /api/v1/internal/doc-approvals/:id/action`
