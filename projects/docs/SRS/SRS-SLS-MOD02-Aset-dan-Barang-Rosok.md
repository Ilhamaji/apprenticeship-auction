# SRS / SLS — MOD-02: Manajemen Inventaris Asset Lelang & Barang Rosok

- **Kode Modul:** `MOD-02`
- **Nama Modul:** Asset Disposal & Scrap Material Inventory, Valuation & Lot Packaging
- **Aktor Terlibat:** `DEPT_USER`, `DEPT_APPROVER`, `ASSET_OFFICER`, `AUCTION_ADMIN`

---

## 1. Tujuan & Ruang Lingkup Modul
Mengelola proses dari hulu ketika **User Internal Department** mengajukan aset tidak terpakai atau barang rosok untuk dilelang, menstandarkan atribut katalog berdasarkan jenis barangnya, memfasilitasi verifikasi tim Asset Management, hingga pengemasan item menjadi **Lot Lelang** siap tayang.

---

## 2. Katalog Rincian Sub-Modul Objek yang Dilelang (Apa Saja?)

Modul ini wajib mendukung skema atribut spesifik (*polymorphic metadata*) untuk seluruh kategori objek berikut:

### 2.1 Sub-Modul Asset Manajemen (`ITEM_CLASS = MANAGED_ASSET`)
Digunakan untuk aset tercatat di daftar aset tetap/inventaris perusahaan:

1. **`AST-VEH` — Kendaraan & Alat Berat:**
   - Objek: Mobil operasional, sepeda motor, truk, pickup, bus karyawan, forklift, reach truck, excavator/loader.
   - Field Wajib: `asset_tag`, Merk/Model, Tahun Pembuatan, Nomor Polisi, No. Rangka, No. Mesin, Odometer/Hour-Meter, Status Pajak & Tanggal Mati STNK, Status BPKB (`Ada` / `Proses Duplikat` / `Off-the-road`), Kondisi Mesin & Body.
2. **`AST-IT` — Perangkat TI, Telekomunikasi & Elektronik Kantor:**
   - Objek: Laptop, PC, Workstation, Server, Storage/NAS, UPS, Switch/Router, Printer/Plotter, Mesin Fotokopi, Proyektor, Smartphone/Tablet inventaris.
   - Field Wajib: `asset_tag`, Brand/Model, Serial Number, Spesifikasi Inti (Processor, RAM, Storage — jika ada), Grade Kondisi (`Nyala Normal` / `Minus Part` / `Mati Total`), **Status Sanitasi Data (`DATA_WIPED_CERTIFIED` / `STORAGE_REMOVED`)** *(wajib tercentang sebelum bisa masuk Lot Lelang demi keamanan data perusahaan!)*.
3. **`AST-MCH` — Mesin Produksi, Utilitas & Peralatan Teknik:**
   - Objek: Mesin pabrik/manufaktur, genset, kompresor udara, pompa industri, chiller/AC split & sentral, las/mesin bengkel, trafo/panel distribusi.
   - Field Wajib: `asset_tag`, Kapasitas/Daya (KW/KVA/PK), Tahun Perolehan, Dimensi & Estimasi Berat, Kondisi Operasional, **Kewajiban Pembongkaran (`Dismantling by Winner` / `Sudah Dibongkar di Gudang`)**, Syarat K3 Pengangkutan.
4. **`AST-FUR` — Furnitur, Rak Gudang & Inventaris Fasilitas:**
   - Objek: Meja/kursi kerja, sofa, lemari arsip, brankas, rak palet gudang (*selective pallet racking*), partisi ruangan, peralatan dapur/kantin/klinik.
   - Field Wajib: Kode Inventaris / `asset_tag`, Kuantitas Unit, Material Utama, Kondisi Fisik, Lokasi Gedung/Lantai.
5. **`AST-OBS` — Dead-Stock / Sparepart Obsolete Layak Pakai:**
   - Objek: Suku cadang mesin lama, material proyek berlebih yang masih baru/utuh namun sudah tidak dipakai operasional.
   - Field Wajib: Kode Material/SKU, Daftar Item & Qty, Satuan, Tahun Pembelian, Kondisi Kemasan.

### 2.2 Sub-Modul Barang Rosok (`ITEM_CLASS = SCRAP_ROSOK`)
Digunakan untuk barang rusak total, bongkaran, atau limbah padat/cair bernilai ekonomis yang tidak lagi dijual sebagai unit fungsional:

1. **`SCR-FER` — Rosok Logam Ferrous (Besi & Baja):**
   - Objek: Potongan besi WF/H-beam/pipa, plat besi tua, rangka mesin/rak hancur, serpihan/gram bubut besi, seng/atap galvalum bekas.
2. **`SCR-NFR` — Rosok Logam Non-Ferrous (Logam Mulia Industri):**
   - Objek: Kabel tembaga bekas/kupasan, pipa/kumparan tembaga, aluminium profil/plat, kuningan, stainless steel bekas, timah/radiator.
3. **`SCR-EWASTE` — Rosok Elektronik & Elektrikal (E-Waste):**
   - Objek: Rongsokan PC/monitor pecah, tumpukan PCB/motherboard rusak, PSU/adaptor mati, lampu/ballast non-B3, dinamo terbakar.
4. **`SCR-NONMTL` — Rosok Non-Logam & Kemasan:**
   - Objek: Kardus bekas, kertas arsip cacah (*shredded paper*), palet kayu/plastik rusak, drum plastik/besi bersih, jerigen, karung jumbo (*bulk bag*), ban luar bekas kendaraan/forklift.
5. **`SCR-B3` — Barang Rosok / Limbah B3 Bernilai Ekonomis (Regulated):**
   - Objek: Aki bekas (baterai asam timbal), oli pelumas bekas, lampu TL/elektronik B3, kemasan terkontaminasi B3 tertentu.
   - Field Wajib Tambahan: Kode Limbah B3 (PP/KLHK), Jenis Izin Wajib dimiliki Bidder (`Pengumpul B3` / `Pemanfaat B3` / `Pengolah B3`).
6. **`SCR-MIX` — Paket Borongan Rosok Campuran (*Mixed Clearance Lot*):**
   - Objek: Seluruh isi gudang barang rusak campuran yang dilelang *as-is where-is* dalam satu harga borongan (`LUMP_SUM`).

**Atribut Wajib Seluruh Sub-Modul Barang Rosok:**
- **Metode Satuan Lelang (`pricing_uom`):**
  - `PER_KG` atau `PER_TON` (Bidder menawar harga per Kg/Ton; nilai bayar akhir dihitung dari berat timbangan aktual saat pengangkutan di `MOD-05`), **ATAU**
  - `PER_LOT` / `LUMP_SUM` (Bidder menawar total harga borongan satu tumpukan/kontainer tanpa koreksi timbangan), **ATAU**
  - `PER_PCS` (Misal: drum bekas atau ban bekas dihitung per buah).
- **Estimasi Kuantitas/Berat Awal (`estimated_qty`):** Misal estimasi `2.500 KG` dengan toleransi `±15%`.
- **Kondisi & Kontaminan:** Persentase kemurnian/campuran (misal: kabel masih terbungkus kulit PVC vs tembaga kupas bersih).

---

## 3. Spesifikasi Fungsional (Functional Requirements)

### FR-02.01 — Pengajuan Disposal / Lelang oleh User Internal Department
- `DEPT_USER` membuat tiket pengajuan pelepasan (`Disposal Request`) memilih `ITEM_CLASS` (`MANAGED_ASSET` atau `SCRAP_ROSOK`) dan sub-kategorinya.
- Wajib mengunggah minimal **3 foto sudut berbeda** (serta dokumen BAST kerusakan / sertifikat *data wipe* untuk kategori `AST-IT`).
- Mencantumkan lokasi penyimpanan fisik barang & PIC lapangan untuk jadwal cek fisik (*aanwijzing*).

### FR-02.02 — Alur Persetujuan Internal Berjenjang
- Status tiket: `DRAFT` -> `WAITING_DEPT_APPROVAL` (disetujui `DEPT_APPROVER`) -> `WAITING_ASSET_VERIFICATION` (diverifikasi `ASSET_OFFICER`) -> `READY_FOR_LOTTING`.
- Untuk `MANAGED_ASSET`, `ASSET_OFFICER` mencatat `book_value` (nilai buku akuntansi saat ini) — **data ini bersifat rahasia internal dan tidak pernah ditampilkan ke Bidder**.

### FR-02.03 — Perakitan Lot Lelang (`Lot Packaging`) & Penetapan Harga Limit
- `ASSET_OFFICER` atau `AUCTION_ADMIN` dapat menggabungkan:
  - **1 Item = 1 Lot** (contoh: 1 unit Mobil Innova = Lot #01), atau
  - **Banyak Item = 1 Lot Paket** (contoh: 15 Laptop Rusak lintas departemen = Lot #02; atau 3 tumpukan besi tua = Lot #03).
- Setiap Lot wajib ditetapkan:
  - **Harga Limit / Harga Dasar (`reserve_price`):** Nilai minimum pelepasan yang disetujui manajemen.
  - **Visibilitas Harga Dasar (`floor_price_visibility`):**
    - `SHOW_FLOOR_PRICE`: Calon pelelang dapat melihat harga pembuka minimum (bid di bawah harga ini otomatis ditolak).
    - `HIDDEN_RESERVE_PRICE`: Calon pelelang sama sekali tidak melihat harga limit (pure blind valuation).
  - **Nominal Uang Jaminan (`required_deposit_amount`):** Nominal deposit wajib untuk mengikuti lot tersebut.

---

## 4. Spesifikasi Tingkat Sistem (SLS — Data, API & Validasi)

### 4.1 Entitas Data Inti
- `disposal_requests` (`id`, `request_no`, `department_id`, `requested_by`, `approved_by_dept`, `verified_by_asset`, `status`, `notes`, `created_at`)
- `auction_items` (`id`, `disposal_request_id`, `item_class` [`MANAGED_ASSET` | `SCRAP_ROSOK`], `sub_category_code`, `asset_tag`, `title`, `description`, `quantity`, `uom`, `book_value_secret`, `condition_grade`, `specific_attributes_json`, `storage_location`, `requires_b3_license`, `status`)
- `auction_item_media` (`id`, `item_id`, `media_type` [`PHOTO` | `VIDEO` | `DOC_INTERNAL` | `DOC_PUBLIC`], `file_url`, `is_public_to_bidder`)
- `auction_lots` (`id`, `auction_session_id`, `lot_number`, `lot_title`, `lot_type` [`UNIT` | `BUNDLE` | `WEIGHT_BASED_SCRAP`], `pricing_uom` [`LOT` | `KG` | `TON` | `PCS`], `estimated_weight_or_qty`, `floor_price`, `reserve_price_secret`, `floor_price_visibility`, `deposit_amount`, `eligible_bidder_type`, `requires_b3_license`, `status`)
- `auction_lot_items` (`lot_id`, `item_id`, `allocated_qty`)

### 4.2 Aturan Validasi Sistem (System Guardrails)
1. **IT Data-Wipe Gate:** Item bersub-kategori `AST-IT` yang memiliki media penyimpanan **ditolak sistem** saat dimasukkan ke `auction_lots` apabila atribut `data_sanitization_status` belum bernilai `WIPED_CERTIFIED` atau `STORAGE_DESTROYED`.
2. **Auto-Inherit B3 Restriction:** Jika sebuah `auction_lots` memuat minimal satu item dengan `requires_b3_license = true`, maka `auction_lots.requires_b3_license` otomatis terkunci menjadi `true`.
3. **Zero-Leak Internal Valuation:** Serializer API publik katalog lot (`GET /api/v1/catalog/lots/*`) wajib membuang kolom `book_value_secret` dan `reserve_price_secret` (apabila mode `HIDDEN_RESERVE_PRICE`).
