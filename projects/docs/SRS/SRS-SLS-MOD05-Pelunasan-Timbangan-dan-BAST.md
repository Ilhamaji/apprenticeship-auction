# SRS / SLS — MOD-05: Pelunasan, Rekonsiliasi Timbangan Rosok & Serah Terima (BAST)

- **Kode Modul:** `MOD-05`
- **Nama Modul:** Winner Settlement, Scrap Weighbridge Reconciliation, Gate-Pass, BAST & Asset Write-Off
- **Aktor Terlibat:** Pemenang Lelang (`BIDDER`), `FINANCE_OFFICER`, `DEPT_USER` (PIC Gudang/Aset), `ASSET_OFFICER`, `AUCTION_ADMIN`

---

## 1. Tujuan & Ruang Lingkup Modul
Menangani penyelesaian pasca-penetapan pemenang di `MOD-04`, mencakup dua alur penyelesaian finansial dan fisik yang berbeda antara **Asset Manajemen (Harga Pasti per Unit/Lot)** dan **Barang Rosok Satuan Berat (Rekonsiliasi Timbangan Aktual `KG`/`TON`)**, pengembalian deposit peserta kalah, hingga penerbitan Surat Jalan/BAST dan penghapusan buku aset (*Asset Write-Off*).

---

## 2. Spesifikasi Fungsional (Functional Requirements)

### FR-05.01 — Penerbitan Tagihan Pemenang (*Winner Invoice*) & Tenggat Pelunasan
- **Kasus A — Lot Satuan Unit / Borongan (`pricing_uom = LOT` atau `PCS`):**
  - Tagihan Final = `(Harga Bid Menang) + PPN (jika berlaku sesuai aturan pajak aset/scrap) - Uang Jaminan (Deposit) yang sudah disetor`.
  - Pemenang wajib melunasi dalam batas waktu `payment_due_at` (misal `3 x 24 jam` hari kerja).
- **Kasus B — Lot Barang Rosok Satuan Berat (`pricing_uom = KG` atau `TON`):**
  - Tahap 1 (*Proforma Deposit/Down-Payment Pelunasan Estimasi*): Pemenang menyetor pembayaran awal sebesar `100% x Estimasi Berat Awal x Harga Bid Menang per KG` (dikurangi Deposit) sebelum truk diizinkan masuk menimbang & mengangkut barang.
  - Tahap 2 (*Penimbangan Aktual / Weighbridge Reconciliation*): Saat pengangkutan di lokasi, truk ditimbang kosong (*Tare Weight*) dan ditimbang isi (*Gross Weight*) disaksikan `DEPT_USER` / Sekuriti & Pemenang -> `Net Weight Aktual = Gross - Tare`.
  - Tahap 3 (*Final Settlement*):
    - Jika `Net Weight Aktual > Estimasi`: Pemenang wajib melunasi selisih kurang bayar sebelum truk terakhir keluar gerbang (*Gate-Pass Release*).
    - Jika `Net Weight Aktual < Estimasi`: `FINANCE_OFFICER` memproses pengembalian kelebihan bayar (*overpayment refund*) ke rekening terdaftar pemenang.

### FR-05.02 — Penanganan Wanprestasi (*Default / Pemenang Kabur*)
- Apabila pemenang tidak melunasi hingga lewat `payment_due_at` tanpa perpanjangan resmi:
  1. Admin menandai pemenang sebagai `DEFAULTED` (Wanprestasi).
  2. Uang Jaminan (*Deposit*) pemenang tersebut otomatis hangus menjadi pendapatan perusahaan (`FORFEITED`).
  3. Akun bidder dapat dikenai penalti `SUSPENDED` / `BLACKLISTED`.
  4. Admin dapat menunjuk Penawar Tertinggi Kedua (`Rank #2` dari hasil pembukaan bid `MOD-04`, selama memenuhi harga limit dan bersedia) atau menjadwalkan lelang ulang.

### FR-05.03 — Pengembalian Deposit (*Refund*) Peserta Kalah
- Segera setelah pemenang ditetapkan oleh Admin pada `MOD-04`, seluruh `lot_registrations` milik peserta yang tidak menang otomatis berstatus `REFUND_QUEUED`.
- `FINANCE_OFFICER` mengeksekusi pengembalian ke rekening terverifikasi bidder dan mengunggah bukti transfer / referensi *disbursement* -> Status menjadi `REFUNDED` dan bidder menerima notifikasi.

### FR-05.04 — Surat Izin Angkut (*Gate-Pass*), BAST & Hapus Buku Aset
- Setelah status pembayaran `PAID_CLEARED`, sistem menerbitkan **Surat Izin Pengeluaran Barang (*Digital Gate-Pass QR*)** dan draf **BAST (Berita Acara Serah Terima)**.
- Di lapangan, `DEPT_USER` (departemen pemilik aset/rosok) bersama Pemenang memverifikasi fisik barang/tiket timbangan, mengunggah foto pengangkutan + tiket timbangan jembatan, dan menandatangani BAST digital.
- Khusus untuk `MANAGED_ASSET`, penyelesaian BAST otomatis mengubah status aset di `MOD-02` menjadi `DISPOSED_SOLD` dan menyediakan data jurnal pelepasan aset untuk `ASSET_OFFICER` & `FINANCE_OFFICER` (*Asset Write-Off*).

---

## 3. Spesifikasi Tingkat Sistem (SLS — Data & API)

### 3.1 Entitas Data Inti
- `winner_awards` (`id`, `lot_id`, `winning_bid_id`, `winner_user_id`, `unit_win_price`, `estimated_qty`, `actual_weighed_qty`, `gross_amount`, `tax_amount`, `deposit_applied`, `final_payable_amount`, `payment_due_at`, `settlement_status`)
- `weighbridge_tickets` (`id`, `award_id`, `vehicle_plate_no`, `tare_weight_kg`, `gross_weight_kg`, `net_weight_kg`, `ticket_photo_url`, `recorded_by_dept_user`, `recorded_at`)
- `handover_bast` (`id`, `award_id`, `bast_number`, `gate_pass_qr`, `handed_over_by_dept_user`, `received_by_winner_rep`, `handover_photos_json`, `signed_bast_pdf_url`, `completed_at`)

### 3.2 Kontrak Endpoint Utama
- `GET /api/v1/bidder/awards/{awardId}/invoice` — Detail tagihan pemenang.
- `POST /api/v1/dept/awards/{awardId}/weighbridge` — Input tiket timbangan aktual barang rosok oleh PIC Departemen/Gudang.
- `PATCH /api/v1/finance/awards/{awardId}/confirm-payment` — Konfirmasi pelunasan oleh Finance.
- `POST /api/v1/dept/awards/{awardId}/complete-bast` — Finalisasi serah terima fisik & cetak BAST.
- `POST /api/v1/finance/deposits/batch-refund` — Proses pengembalian uang jaminan peserta kalah.
