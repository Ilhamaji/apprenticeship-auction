# Work Instructions (WI) — Panduan Operasional Sistem
## Website Lelang Asset Manajemen & Barang Rosok

- **Kode Dokumen:** `WI-AUC-001`
- **Disusun Oleh:** `@sa-i` & `@tes-i`

---

## 1. Cara Menjalankan Aplikasi & Pengujian Otomatis

Dari terminal pada root workspace (`d:\SA`) atau `d:\SA\projects`:

```powershell
# 1. Menjalankan seluruh pengujian otomatis (Fungsional + Security Blind-Bid)
node --test projects/test/auction.test.js

# 2. Menjalankan server aplikasi Web Lelang (default port 3000)
node projects/src/server.js
```
Buka browser di **`http://localhost:3000`**.

---

## 2. Akun Demo Siap Pakai (Pre-Seeded untuk Seluruh Peran)

Aplikasi dilengkapi data awal (*seed*) realistis mencakup **Asset Manajemen** (Mobil Operasional Innova, Paket Laptop IT Data-Wiped, Genset Pabrik) serta **Barang Rosok** (Scrap Tembaga `Rp/KG`, Besi Konstruksi `Rp/KG`, dan Limbah Aki/Oli Bekas B3 Berizin).

| Peran / Portal | Email Login | Password | PIN Step-Up Admin | Keterangan |
| :--- | :--- | :--- | :---: | :--- |
| **Admin Lelang** (`AUCTION_ADMIN`) | `admin@lelang-corp.id` | `Admin123!` | `246810` | **Satu-satunya role yang bisa membuka Bid Tertinggi** |
| **Internal Dept IT** (`DEPT_USER`) | `staf.it@lelang-corp.id` | `Internal123!` | - | Pengaju disposal aset IT & serah terima BAST |
| **Kepala Dept Produksi** (`DEPT_APPROVER`) | `head.prod@lelang-corp.id` | `Internal123!` | - |Pengaju & approver barang rosok pabrik + input timbangan |
| **Asset Management** (`ASSET_OFFICER`) | `asset@lelang-corp.id` | `Internal123!` | - | Verifikator fisik, nilai buku, & perakit Lot Lelang |
| **Finance / Kasir** (`FINANCE_OFFICER`) | `finance@lelang-corp.id` | `Internal123!` | - | Verifikator uang jaminan (deposit), pelunasan & refund |
| **Bidder Vendor Rosok (Berizin B3)** | `direktur@logamjaya.co.id` | `Bidder123!` | - | Vendor PT pengepul rosok (KYC Verified + Lisensi B3 Aktif) |
| **Bidder Vendor Umum (Non-B3)** | `owner@majubersama.co.id` | `Bidder123!` | - | Vendor CV umum (KYC Verified, Tanpa Lisensi B3) |
| **Bidder Perorangan** | `budi.pelelang@gmail.com` | `Bidder123!` | - | Pelelang individu umum (KYC Verified) |

*(Tersedia juga tombol **Quick Switch Demo Account** di bar atas halaman login/aplikasi untuk mempermudah pengujian lintas role dalam 1 klik!)*

---

## 3. Alur Uji Coba Cepat Fitur "Hidden Highest-Bid (Admin-Only Reveal)"
1. Login sebagai **Bidder Perorangan (`budi.pelelang@gmail.com`)** -> Pilih Lot aktif (misal *Lot #L-101 Toyota Kijang Innova* atau *Lot #L-102 Scrap Kabel Tembaga*) -> Deposit sudah berstatus `ELIGIBLE` (atau daftar lot lain & verifikasi via Finance) -> Pasang harga misal `Rp 142.000.000`.
2. Perhatikan tampilan: Anda hanya melihat tawaran pribadi Anda (`Rp 142.000.000`) berstatus **TERKUNCI (SEALED)** tanpa tahu apakah Anda tertinggi.
3. Pindah akun ke **Bidder Vendor (`direktur@logamjaya.co.id`)** -> Pasang harga lebih tinggi pada lot yang sama, misal `Rp 158.500.000`.
4. Kembali ke akun **Budi** atau **User Internal Dept (`staf.it@lelang-corp.id`)**: Pastikan angka `Rp 158.500.000` **sama sekali tidak terlihat** di layar maupun di Network tab browser!
5. Pindah akun ke **Admin Lelang (`admin@lelang-corp.id`)** -> Masuk ke tab **Panel Admin & Buka Bid Tertinggi** -> Tutup waktu bidding lot tersebut (jika masih aktif) -> Klik **Buka Bid Tertinggi**, masukkan PIN Admin `246810` -> Sistem mendekripsi seluruh penawaran, menampilkan **Peringkat #1 (`Rp 158.500.000`)**, mencatat log audit berantai hash, dan memungkinkan penetapan pemenang hingga proses timbangan/BAST.
