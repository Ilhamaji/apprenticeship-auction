# Product Requirements Document (PRD)
## Platform Website Lelang Write-Off Deadstock 2026, Asset Manajemen & Barang Rosok (*Zero-Knowledge Sealed Auction System*)

- **Kode Dokumen:** `PRD-AUC-002`
- **Versi:** `2.0` (Selaras Matrix Eksekusi Deadstock 2026 & 12 User Story Utama)
- **Disusun Oleh:** `@sa-i` (System Analyst Agent) — Disupervisi oleh **Antigravity**
- **Status:** Implementasi Selesai & Terverifikasi

---

## 1. Ringkasan Eksekutif & Prioritas Terdekat (Write-Off Deadstock 2026)

Perusahaan membutuhkan platform lelang digital terpusat berbasis web untuk mengelola tiga kelompok objek strategis dengan prioritas terdekat pada **Lelang Jual Write-Off — Dead Stock 2026**:
1. **Write-Off Deadstock (`WRITE_OFF_DEADSTOCK` — Prioritas Utama 2026):**
   - Mencakup **Deadstock Buku** (kalkulasi berat by Kg berdasarkan dimensi ukuran, jumlah halaman, spek kertas GSM, dan stok riil) serta **Deadstock Non-Buku** (ATK, tas, merchandise, produk jadi).
   - **Matrix Objective 2026:** Memastikan stok penjualan berstatus *Fast/Slow Moving*, membebaskan *occupancy* gudang dari produk *Non-Value Added*, dan mengurangi kerugian lewat pendapatan penjualan deadstock.
   - **Sasaran & Kesepakatan:** Berlaku untuk semua *entity* yang menyimpan produk deadstock riil (misal: **Kantor Pusat Solo**, **Entity PT A Semarang**, **Entity PT B Surabaya**, **Entity PT C Cikarang**), mendukung model **Lelang Mandiri** vs **Lelang Terpusat**, serta pemisahan rencana **CSR All** (diblokir dari lelang komersial) atau **CSR Sebagian**.
2. **Asset Manajemen (`MANAGED_ASSET`):** Aset tetap & inventaris operasional (kendaraan, perangkat TI tersertifikasi Data-Wipe, mesin produksi, furnitur, sparepart *obsolete*).
3. **Barang Rosok (`SCRAP_ROSOK`):** Material scrap/afval logam, non-logam, e-waste, dan limbah B3 berizin KLHK.

> **Aturan Keamanan Inti (Zero-Knowledge Encrypted Bidding):** Selama masa bidding (`BIDDING_OPEN`), **pihak internal perusahaan — termasuk Admin System / Admin Lelang — TIDAK BOLEH mengetahui nilai penawaran peserta**. Seluruh nominal bid wajib dienkripsi (`AES-256-GCM`) hingga waktu tutup dan hanya dibuka bersama saat jadwal **Pembukaan Harga Bersama**.

---

## 2. Empat Tim Support Internal & 8 Tahapan Eksekusi Deadstock 2026

| Tim Support Internal | Peran & Tanggung Jawab Utama di Sistem |
| :--- | :--- |
| **1. Inbound Logistic JM (SCM)** | Koordinator Eksekusi: draft ketentuan lelang, pendataan *riil stock* per entity (stok minus dinolkan), klasifikasi Buku/Non-Buku & CSR, grouping model Mandiri/Terpusat, penyusunan & pengajuan **HPS**, surat edaran, dan kontrol timeline. |
| **2. Finance** | Rekap target *scrap/sales value* setelah HPS disetujui, undangan peserta lelang terpusat, monitoring progres lelang per entity (sudah/belum), verifikasi uang jaminan (deposit), kontrol pelunasan & refund. |
| **3. General Affairs (GA)** | Penerima & pendamping tamu calon pelelang pada **booking jadwal survei lokasi** (produk contoh), serta pelaksana & pengontrol penimbangan jembatan dan pengambilan barang (**BAST & Surat Jalan**). |
| **4. IT & Security** | Sistemisasi proses lelang (khususnya lelang terpusat), jaminan kerahasiaan (*Zero-Knowledge encryption*) hingga Pembukaan Harga Bersama, serta pencatatan **Audit Trail + IP Address** (GCG). |

### Delapan Tahapan Eksekusi Deadstock 2026
1. Bentuk Tim Lintas Dept (SCM, Finance, GA, IT, Entity).
2. Identifikasi & Klasifikasi: sortir riil stok vs non-riil stok (stok minus dinolkan); Buku (kalkulasi berat by Kg) vs Non-Buku; penandaan Mandiri vs Terpusat & CSR All/Sebagian.
3. Review Ketentuan Lelang & Approval LOA (`DocApproval`).
4. Pengajuan penentuan **HPS** kepada **MD / Direksi** melalui alur berjenjang (`Manager -> GM -> Direksi/MD`).
5. Surat Edaran ke semua Entity terkait rencana lelang deadstock.
6. Khusus Lelang Terpusat: undangan peserta, batas penawaran, kelipatan bid, garansi (deposit), & jadwal pembukaan harga bersama (dilengkapi **Auto-Extend** anti-sniping).
7. Pembukaan Harga Bersama & Penetapan Pemenang Lelang (otomatis terbitkan draf **SPK**, dilanjutkan **BAST** & **Surat Jalan**).
8. Evaluasi Pelaksanaan, Vendor Scoring / Blacklist wanprestasi, Laporan Hasil Multi-Entity, & Rekomendasi Perbaikan.

---

## 3. Matriks 12 User Story Inti

| No | Fitur User Story | Peta Modul SRS |
| :---: | :--- | :--- |
| 1 | **Registrasi & Verifikasi KYC:** Pendaftaran rekanan baru (upload NPWP, NIB, KTP, rekening bank). | `MOD-01` |
| 2 | **Kategorisasi Vendor Otomatis:** Pemisahan hak akses **Buyer** (pembeli aset & pengepul afval) vs **Supplier/Kontraktor** (peserta tender project). | `MOD-01` |
| 3 | **Vendor Scoring & Blacklist:** Penilaian performa vendor pasca-transaksi & blacklist untuk peserta wanprestasi. | `MOD-01`, `MOD-05` |
| 4 | **Katalog & Kondisi Aset:** Menampilkan foto, video, spesifikasi teknis, lokasi aset (Kantor Pusat Solo / cabang), & status kelayakan. | `MOD-02`, `MOD-03` |
| 5 | **Manajemen Harga Limit (HPS):** Penentuan harga pembuka (HPS) dan kelipatan penawaran oleh tim internal + kalkulator berat buku. | `MOD-02` |
| 6 | **Booking Jadwal Survei Lokasi:** Reservasi survei fisik sebelum lelang dimulai yang dikonfirmasi tim GA. | `MOD-03` |
| 7 | **Live Bidding + Auto-Extend:** Penawaran real-time dengan perpanjangan waktu otomatis (*anti-sniping*) jika bid masuk di detik terakhir (`Open` / `Closed`). | `MOD-04` |
| 8 | **Generator Dokumen Otomatis:** Pembuatan draf **SPK** (Surat Penunjukan Pemenang), **BAST**, dan **Surat Jalan** keluar barang siap cetak. | `MOD-05` |
| 9 | **Approval Berjenjang LOA & DocApproval:** Alur persetujuan digital (`Manager -> GM -> Direksi/MD`) sesuai limit nilai transaksi (LOA), terintegrasi dengan **DocApproval**. | `MOD-02` |
| 10 | **Audit Trail + IP Address:** Log tak terubah seluruh aktivitas sistem (siapa menawar, kapan, dari IP mana) berantai hash SHA-256 untuk GCG. | `MOD-06` |
| 11 | **Enkripsi Zero-Knowledge Bidding:** Selama proses bidding (`Open`), internal tidak boleh mengetahui nilai bidding (termasuk Admin System) hingga Pembukaan Harga Bersama. | `MOD-04` |
| 12 | **Prioritas Terdekat:** Eksekusi Lelang Jual **Write Off — Dead Stock 2026** (Buku by Kg & Non-Buku). | `MOD-02` s/d `MOD-06` |

---

## 4. Peta Modul Spesifikasi (SRS / SLS)
- [`SRS-SLS-MOD01-User-dan-Akses.md`](../SRS/SRS-SLS-MOD01-User-dan-Akses.md)
- [`SRS-SLS-MOD02-Aset-dan-Barang-Rosok.md`](../SRS/SRS-SLS-MOD02-Aset-dan-Barang-Rosok.md)
- [`SRS-SLS-MOD03-Sesi-Lelang-dan-Deposit.md`](../SRS/SRS-SLS-MOD03-Sesi-Lelang-dan-Deposit.md)
- [`SRS-SLS-MOD04-Blind-Bidding-dan-Admin-Opening.md`](../SRS/SRS-SLS-MOD04-Blind-Bidding-dan-Admin-Opening.md)
- [`SRS-SLS-MOD05-Pelunasan-Timbangan-dan-BAST.md`](../SRS/SRS-SLS-MOD05-Pelunasan-Timbangan-dan-BAST.md)
- [`SRS-SLS-MOD06-Audit-dan-Pelaporan.md`](../SRS/SRS-SLS-MOD06-Audit-dan-Pelaporan.md)
