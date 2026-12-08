# Standar Instruksi Database (`database.instruction.md`)

## 1. Prinsip Desain Skema Data
- **Auditability & Immutability:**
  - Tabel penawaran (`auction_bids`) dan log pembukaan bid (`bid_opening_logs`) bersifat *append-only* (tidak boleh di-`DELETE` fisik; perubahan status menggunakan kolom status/riwayat revisi).
  - Gunakan tipe data presisi pasti `NUMERIC(18, 2)` atau `BIGINT` (satuan Rupiah penuh) untuk seluruh nominal harga limit, deposit, dan nominal penawaran — **dilarang** menggunakan `FLOAT`/`DOUBLE`.
- **Klasifikasi Polimorfik / Sub-Tipe Aset & Rosok:**
  - Pisahkan atribut umum objek lelang (`auctionable_items`) dengan atribut spesifik:
    - **Asset Manajemen (Fixed/Operational Asset):** Nomor register aset (`asset_tag`), nilai buku (*book value*), tahun perolehan, kondisi fungsional, kelengkapan dokumen/surat (BPKB/STNK/Faktur), lokasi & departemen pemilik.
    - **Barang Rosok (Scrap / Waste Material):** Kategori material (besi/baja, tembaga, aluminium, elektronik/e-waste, plastik/kardus, oli/kimia bekas berizin, campur), satuan jual (`LOT`, `KG`, `TON`, `UNIT`), estimasi berat/volume, metode penimbangan aktual saat serah terima.
- **Isolasi Akses Data Bid:**
  - Pisahkan tabel publik sesi lelang (`auctions`, `auction_lots`) dari tabel sensitif (`auction_bids`) agar tidak terjadi kebocoran data nilai tertinggi melalui relasi *eager loading* yang tidak disengaja.
