# Product Requirements Document (PRD)
## Platform Website Lelang Asset Manajemen & Barang Rosok (*Sealed / Blind Highest-Bid Auction System*)

- **Kode Dokumen:** `PRD-AUC-001`
- **Versi:** `1.0`
- **Disusun Oleh:** `@sa-i` (System Analyst Agent) — Disupervisi oleh **Antigravity**
- **Status:** Draft Siap Review (HITL)

---

## 1. Ringkasan Eksekutif & Tujuan Produk
Perusahaan membutuhkan platform lelang digital terpusat berbasis web untuk mengelola proses pelepasan (*disposal/likuidasi*) dua kelompok objek utama:
1. **Asset Manajemen (Aset Tetap & Inventaris Operasional)** yang sudah habis masa manfaat, berlebih (*idle*), atau tidak ekonomis untuk diperbaiki.
2. **Barang Rosok (*Scrap & Waste Material*)** hasil operasional/produksi lintas departemen yang masih memiliki nilai jual ekonomis.

Untuk mencegah praktik kolusi, *bid rigging*, perang harga semu, maupun kebocoran informasi dari internal kepada peserta tertentu, sistem ini menerapkan mekanisme **Blind / Sealed Highest-Bid**:
> **Aturan Inti Produk:** Nominal penawaran tertinggi (*highest bid*) serta nominal penawaran peserta lain **TIDAK TERLIHAT** sama sekali oleh para bidder (termasuk bidder yang sudah memasang harga) maupun oleh user internal departemen biasa. Nilai bid tertinggi dan peringkat penawaran **HANYA BISA DIBUKA OLEH ADMIN LELANG** melalui panel khusus yang diaudit ketat.

---

## 2. Sasaran Bisnis & KPI Keberhasilan
1. **Optimalisasi Nilai Likuidasi:** Mendorong calon pelelang mengajukan harga terbaik sesungguhnya (*true willingness-to-pay*) karena tidak mengetahui harga tertinggi lawan.
2. **Integritas & Anti-Kolusi:** `0` insiden kebocoran nilai penawaran tertinggi selama masa penawaran (*bidding window*) berlangsung.
3. **Akuntabilitas Lintas Departemen:** 100% aset tetap dan barang rosok yang keluar dari perusahaan memiliki jejak digital dari pengajuan departemen, persetujuan, hasil pembukaan bid oleh Admin, pelunasan, hingga Berita Acara Serah Terima (BAST).
4. **Efisiensi Siklus Disposal:** Memangkas waktu proses lelang manual (amplop fisik/spreadsheet) hingga >50%.

---

## 3. Klasifikasi Objek Lelang (Modul Asset & Barang Rosok Apa Saja)

Sistem mengakomodasi dua domain objek dengan karakteristik atribut dan metode satuan jual yang berbeda:

### A. Kategori Asset Manajemen (*Managed / Fixed Assets*)
Objek berupa barang modal atau inventaris tercatat yang dilelang per **Unit** atau per **Paket/Lot Aset**:

| Sub-Kategori Aset | Contoh Objek yang Dilelang | Atribut Spesifik Wajib di Sistem |
| :--- | :--- | :--- |
| **1. Kendaraan & Alat Angkut** | Mobil operasional/dinas, motor kurir, truk/pickup, forklift, alat berat. | Nomor Aset (`Asset Tag`), Nopol, No. Rangka & Mesin, Tahun, Odometer/HM, Status Pajak, Kelengkapan Surat (BPKB/STNK/Faktur). |
| **2. Perangkat TI & Elektronik** | Laptop, PC Desktop, Server, Switch/Router, Printer/Mesin Fotokopi, Proyektor, HP inventaris. | `Asset Tag`, Merk/Tipe, Serial Number, Spesifikasi (CPU/RAM/Storage), Kondisi Nyala/Mati, Status **Data Wipe / Sanitasi Data**. |
| **3. Mesin Produksi & Utilitas** | Mesin pabrik, genset, kompresor, chiller/AC sentral, trafo/panel, peralatan bengkel. | `Asset Tag`, Kapasitas/Daya, Tahun Perolehan, Kondisi Teknis (Operasional / Rusak Perlu Perbaikan / Kanibalan), Syarat Bongkar Mandiri. |
| **4. Furnitur & Fasilitas Kantor/Gudang** | Meja/kursi kerja, lemari besi/brankas, rak gudang (*heavy-duty rack*), partisi, perlengkapan mess/pantry. | `Asset Tag` / Kode Inventaris, Dimensi/Jumlah Unit dalam Lot, Lokasi Gedung/Gudang. |
| **5. Dead-Stock / Obsolete Sparepart** | Suku cadang baru lama tersimpan (*slow/dead stock*) untuk mesin yang sudah tidak digunakan. | Kode SKU/Material, Daftar Part & Kuantitas, Kondisi Kemasan. |

### B. Kategori Barang Rosok (*Scrap, Waste & Salvage Materials*)
Objek berupa material sisa produksi, bongkaran proyek, atau barang rusak total yang dijual berdasarkan **Berat Timbangan (`KG` / `TON`)** atau **Borongan (`LOT` / `LUMP-SUM`)**:

| Sub-Kategori Barang Rosok | Contoh Objek yang Dilelang | Satuan & Mekanisme Hitung Akhir |
| :--- | :--- | :--- |
| **1. Rosok Logam Ferrous (Besi/Baja)** | Besi tua konstruksi, potongan pipa/plat baja, rangka mesin rongsok, gram bubutan besi. | Harga bid `Rp/KG` (dihitung x berat timbangan aktual saat angkut) atau `Rp/LOT`. |
| **2. Rosok Logam Non-Ferrous** | Kupasan/kabel tembaga, aluminium, kuningan, stainless steel, radiator bekas. | Umumnya `Rp/KG` berdasarkan estimasi awal & rekonsiliasi penimbangan aktual. |
| **3. E-Waste / Rosok Elektronik** | Bangkai CPU/monitor hancur, papan PCB rongsok, kabel data/listrik campur, motor listrik rusak. | `Rp/LOT` atau `Rp/KG`. |
| **4. Rosok Non-Logam & Kemasan** | Kardus/kertas bekas, palet kayu/plastik patah, drum besi/plastik non-B3, jerigen, ban bekas. | `Rp/KG`, `Rp/PCS` (misal drum/palet), atau `Rp/LOT`. |
| **5. Rosok Khusus / Limbah B3 Berizin** | Aki bekas, oli bekas, kemasan terkontaminasi B3 yang memiliki nilai jual ke pengolah resmi. | **Wajib Filter Lisensi:** Hanya dapat di-bid oleh Vendor Corporate yang mengunggah **Izin Resmi Pengumpul/Pengolah Limbah B3** aktif. |
| **6. Rosok Campuran Gudang (*Mixed Scrap Lot*)** | Pembersihan area gudang (*clearance*) berisi campuran barang rusak *as-is where-is*. | `Rp/LOT` (Borongan penuh; pemenang wajib mengangkut seluruh isi lot). |

---

## 4. Persona Pengguna & Pembagian Peran (User Roles)

Sesuai kebutuhan bisnis, pengguna dibagi menjadi dua kelompok besar dengan kontrol akses ketat:

### 4.1 Kelompok User Internal Perusahaan
1. **User Internal Department (`DEPT_USER` & `DEPT_APPROVER`):**
   - Mewakili departemen pemilik aset/penghasil barang rosok (misal: IT, Produksi, Logistik/Gudang, HR/GA, Maintenance).
   - **Hak & Tugas:** Mengajukan permohonan lelang/disposal aset atau barang rosok departemennya, mengunggah foto/video kondisi & dokumen pendukung, menyetujui pelepasan tingkat kepala departemen, mendampingi peninjauan lapangan (*aanwijzing*), dan menandatangani BAST pelepasan fisik di lokasi.
   - **Batasan Keamanan:** **TIDAK DAPAT** melihat nominal bid yang masuk maupun bid tertinggi selama lelang berlangsung (hanya melihat status tahapan aset departemennya dan nilai akhir setelah pemenang resmi diumumkan Admin).
2. **Petugas Asset Management / Verifikator (`ASSET_OFFICER`):**
   - **Hak & Tugas:** Memverifikasi kebenaran fisik aset vs buku aset (nilai buku, *asset tag*, kelayakan hapus buku) atau mengaudit taksiran berat/kategori barang rosok, mengelompokkan pengajuan lintas departemen menjadi **Lot Lelang**, dan mengusulkan Harga Limit/Dasar (*Reserve/Floor Price*).
   - **Batasan Keamanan:** **TIDAK DAPAT** membuka nilai bid tertinggi peserta.
3. **Admin / Panitia Lelang (`AUCTION_ADMIN`):**
   - **Hak & Tugas:** Mengelola user & verifikasi KYC calon pelelang, menjadwalkan dan mempublikasikan sesi lelang, memantau jumlah partisipan (tanpa membocorkan nilai keluar), serta **MEMILIKI HAK EKSKLUSIF untuk membuka Bid Tertinggi & Daftar Penawaran Peserta** pada Panel Pembukaan Lelang, menetapkan pemenang, dan menerbitkan Berita Acara Pemenang Lelang.
4. **Finance / Kasir (`FINANCE_OFFICER` - Peran Pendukung Internal):**
   - **Hak & Tugas:** Memvalidasi setoran Uang Jaminan Lelang (*Deposit*), memverifikasi pelunasan pemenang (termasuk selisih kurang/lebih timbangan aktual barang rosok), dan memproses pengembalian (*refund*) deposit bagi bidder yang kalah.

### 4.2 Kelompok User Calon Pelelang (`External Bidders`)
1. **Calon Pelelang Perorangan (`BIDDER_INDIVIDUAL`):**
   - Masyarakat umum atau karyawan (jika kebijakan mengizinkan pada aset non-sensitif) yang mendaftar menggunakan identitas pribadi (KTP, Selfie KYC, Rekening Bank). Cocok untuk lelang unit kendaraan, laptop, atau furnitur.
2. **Calon Pelelang Badan Usaha / Vendor Rosok (`BIDDER_CORPORATE`):**
   - Perusahaan/CV pengepul rosok atau pembeli partai besar (KTP Direktur/Kuasa, NPWP Badan, NIB, Rekening Perusahaan, serta **Sertifikat/Izin Lingkungan B3** jika mengikuti lelang kategori limbah B3).
- **Batasan Mutlak Seluruh Bidder:**
  - Hanya dapat melihat katalog lot yang terbuka untuk kategorinya, status deposit pribadinya, dan **hanya nominal penawaran miliknya sendiri**.
  - **Sama sekali tidak dapat melihat** bid tertinggi saat ini, selisih harga dengan penawar lain, peringkat sementara, ataupun identitas bidder lain.

---

## 5. Alur Bisnis End-to-End & Mekanisme Blind Highest-Bid

```mermaid
flowchart TD
    A["Internal Dept: Ajukan Disposal Aset / Barang Rosok"] --> B["Approval Dept Head & Verifikasi Asset Management"]
    B --> C["Pembentukan Lot Lelang & Penetapan Harga Limit"]
    C --> D["Admin Lelang: Publikasi Jadwal Lelang & Aanwijzing"]
    D --> E["Calon Pelelang (Bidder): Registrasi KYC & Setor Uang Jaminan"]
    E --> F["Sesi Lelang Aktif: Bidder Submit Harga (Sealed / Blind Bid)"]
    F --> G{"Apakah Bidder Bisa Melihat Bid Tertinggi?"}
    G -- "TIDAK (Disembunyikan Sistem)" --> H["Bidder hanya melihat Bid Pribadi & Status 'Terkunci'"]
    H --> I["Waktu Lelang Berakhir (Auto-Close by Server Time)"]
    I --> J["ADMIN ONLY: Buka Kotak Penawaran (Reveal Highest Bid)"]
    J --> K["Sistem Menampilkan Peringkat Bid & Mencatat Audit Log Admin"]
    K --> L["Admin Verifikasi & Tetapkan Pemenang (atau Lelang Ulang jika < Harga Limit)"]
    L --> M["Pelunasan + Penimbangan Aktual (Khusus Rosok Kg/Ton)"]
    M --> N["Serah Terima Fisik (BAST), Refund Deposit Kalah & Update Hapus Buku Aset"]
```

### Detail Aturan Fitur "Hidden Highest-Bid (Admin-Only Reveal)"
1. **Zero Visibility bagi Bidder:**
   - Sebelum maupun sesudah memasang harga, halaman lot lelang **tidak menampilkan** angka "Penawaran Tertinggi Saat Ini".
   - Sistem hanya menampilkan Harga Dasar/Pembuka (*Opening/Floor Price*) — atau menyembunyikannya pula apabila Admin memilih mode *Pure Blind Reserve* pada lot tersebut.
2. **Kebijakan Revisi Bid Pribadi (Konfigurabel per Sesi oleh Admin):**
   - **Mode Sekali Tawar (*Single Sealed Bid*):** Bidder hanya dapat mengirim 1x penawaran final yang terkunci permanen.
   - **Mode Perbaikan Mandiri (*Blind Upward Revision*):** Sebelum waktu habis, bidder boleh memperbarui nominal tawaran miliknya sendiri (wajib lebih tinggi dari tawaran pribadinya sebelumnya), namun tetap **buta** terhadap tawaran peserta lain.
3. **Pembukaan oleh Admin (`Admin Bid-Opening Gate`):**
   - Secara default sistem mengunci tombol **"Buka Penawaran / Lihat Bid Tertinggi"** hingga status waktu sesi lelang mencapai `CLOSED` (waktu penutupan terlewati).
   - *(Opsional Darurat/Supervisor)* Jika kebijakan perusahaan mengizinkan Admin mengintip saat sesi berjalan atau baru bisa tepat saat sesi tutup, setiap klik pembukaan wajib melewati konfirmasi otentikasi ulang (Password/OTP Admin) dan langsung tercatat permanen di `bid_opening_audit_logs` (Siapa Adminnya, Kapan, IP Address, Lot mana).
4. **Aturan Tie-Breaker (Jika Ada 2 Bid Tertinggi Bernilai Sama Persis):**
   - Pemenang otomatis diprioritaskan pada bidder dengan `server_timestamp` pemasukan bid lebih awal (*First-In Wins*), atau Admin dapat memicu sesi *Tie-Break Blind Re-bid* khusus bagi penawar seri tersebut.

---

## 6. Peta Modul Sistem (Acuan ke Dokumen SRS / SLS Per Modul)

Seluruh kebutuhan produk ini dipecah menjadi **6 Modul Spesifikasi Teknis (SRS / SLS)** di folder `projects/docs/SRS/`:

| Kode Modul | Nama Modul | Fokus Utama | Berkas SRS / SLS |
| :--- | :--- | :--- | :--- |
| **MOD-01** | **User, KYC & Role Access Management** | Registrasi Bidder (Individu/Vendor Rosok), SSO/Login Internal Department, Verifikasi KYC/Izin B3, dan matriks RBAC ketat. | `SRS-SLS-MOD01-User-dan-Akses.md` |
| **MOD-02** | **Manajemen Inventaris Aset Lelang & Barang Rosok** | Pengajuan disposal dari Internal Dept, katalog atribut spesifik Aset Manajemen vs Barang Rosok, approval internal, & pembentukan Lot. | `SRS-SLS-MOD02-Aset-dan-Barang-Rosok.md` |
| **MOD-03** | **Manajemen Sesi Lelang, Aanwijzing & Uang Jaminan** | Penjadwalan batch lelang, buku katalog publik, jadwal cek fisik (*aanwijzing*), pendaftaran lot, & pengelolaan deposit peserta. | `SRS-SLS-MOD03-Sesi-Lelang-dan-Deposit.md` |
| **MOD-04** | **Blind/Sealed Bidding Engine & Admin Bid Opening** | Mesin penawaran tersembunyi, proteksi API anti-bocor *highest bid*, ruang pembukaan bid khusus Admin, tie-breaker, & penetapan pemenang. | `SRS-SLS-MOD04-Blind-Bidding-dan-Admin-Opening.md` |
| **MOD-05** | **Pelunasan, Penimbangan Aktual & Serah Terima (BAST)** | Tagihan pemenang, rekonsiliasi timbangan jembatan untuk rosok (`Rp/KG`), surat jalan keluar barang, BAST, refund deposit, & *write-off* aset. | `SRS-SLS-MOD05-Pelunasan-Timbangan-dan-BAST.md` |
| **MOD-06** | **Audit Trail, Anti-Kolusi & Pelaporan Manajemen** | Immutable log pembukaan bid Admin, log aktivitas penawaran, laporan realisasi aset per departemen, & analitik likuidasi rosok. | `SRS-SLS-MOD06-Audit-dan-Pelaporan.md` |

---

## 7. Kebutuhan Non-Fungsional Utama (NFR)
1. **Keamanan Data Penawaran (Confidentiality):** Payload API untuk non-Admin dilarang memuat data agregat maupun nilai maksimum penawaran; nilai nominal bid di database dienkripsi pada level aplikasi (*AES-256-GCM*) dan hanya didekripsi saat prosedur pembukaan oleh `AUCTION_ADMIN`.
2. **Integritas Waktu (Server-Authoritative Time):** Penutupan bid mengacu 100% pada waktu server NTP (toleransi `0 ms` setelah `end_time`), dilengkapi tampilan jam server real-time di layar bidder.
3. **Jejak Audit Tak Terhapus (Immutability):** Seluruh record penawaran, perubahan harga limit, dan aksi pembukaan bid oleh Admin bersifat *append-only* (tidak dapat diubah atau dihapus dari database aplikasi).
4. **Ketersediaan & Konkurensi:** Mampu menangani lonjakan submit bid pada menit-menit terakhir penutupan sesi (*last-minute bidding spike*) secara atomik tanpa *race condition*.
