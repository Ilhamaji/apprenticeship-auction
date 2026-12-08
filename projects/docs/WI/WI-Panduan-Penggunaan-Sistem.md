# Work Instructions (WI) — Panduan Operasional Sistem (v2.0)
## Platform Lelang Write-Off Deadstock 2026, Asset Manajemen & Barang Rosok

- **Kode Dokumen:** `WI-AUC-002`
- **Versi:** `2.0`
- **Disusun Oleh:** `@sa-i` & `@tes-i`

---

## 1. Cara Menjalankan Server & Pengujian Terotomasi

Dari direktori `projects/`:
```powershell
# 1. Jalankan 15 pengujian terotomasi (Fungsional + Zero-Knowledge + Write-Off 2026)
npm.cmd test

# 2. Jalankan Web Server Aplikasi (default port 3000)
npm.cmd start
```
Buka browser di **`http://localhost:3000`**. Tersedia bar **Quick Switch Akun Uji** di bagian atas portal untuk berganti peran dalam 1 klik.

---

## 2. Daftar Akun Demo Siap Pakai (Pre-Seeded v2.0)

| Peran / Tim Support | Email Login | Password | Keterangan |
| :--- | :--- | :--- | :--- |
| **Admin & IT Security** (`AUCTION_ADMIN`) | `admin@lelang-corp.id` | `Admin123!` | Pembukaan Harga Bersama (PIN Step-Up: `246810`), KYC, Blacklist |
| **SCM Koordinator** (`SCM_COORDINATOR`) | `scm@lelang-corp.id` | `Internal123!` | Kalkulator Berat Buku, Write-Off Deadstock, Rakit Lot, Ajukan HPS/LOA |
| **General Affairs** (`GA_OFFICER`) | `ga@lelang-corp.id` | `Internal123!` | Konfirmasi Jadwal Survei Lokasi, Input Timbangan, Terbitkan BAST & Surat Jalan |
| **Finance** (`FINANCE_OFFICER`) | `finance@lelang-corp.id` | `Internal123!` | Verifikasi Deposit, Monitor Progres Multi-Entity, Konfirmasi Lunas, Refund |
| **Asset Management** (`ASSET_OFFICER`) | `asset@lelang-corp.id` | `Internal123!` | Verifikasi Fisik Aset, Status Data-Wipe IT & Perakitan Lot |
| **LOA Level 1 — Manager** (`LOA_MANAGER`) | `manager@lelang-corp.id` | `Internal123!` | Persetujuan DocApproval Tahap 1 |
| **LOA Level 2 — GM** (`LOA_GM`) | `gm@lelang-corp.id` | `Internal123!` | Persetujuan DocApproval Tahap 2 |
| **LOA Level 3 — Direksi/MD** (`LOA_DIRECTOR`) | `direksi@lelang-corp.id` | `Internal123!` | Persetujuan Final HPS & Nilai Tinggi (`> Rp 250 Jt`) |
| **Internal Dept IT / Prod** | `staf.it@lelang-corp.id` / `head.prod@lelang-corp.id` | `Internal123!` | Pengajuan Disposal & Approval Departemen |
| **Buyer Korporasi + Izin B3** | `direktur@logamjaya.co.id` | `Bidder123!` | PT Logam Jaya Abadi (`BUYER`, Skor `94/100`) |
| **Buyer Korporasi Umum** | `owner@majubersama.co.id` | `Bidder123!` | CV Maju Bersama Scrap (`BUYER`, Skor `88/100`) |
| **Buyer Perorangan** | `budi.pelelang@gmail.com` | `Bidder123!` | Budi Santoso (`BUYER`, Skor `82/100`) |
| **Supplier / Kontraktor** (`SUPPLIER_CONTRACTOR`) | `kontraktor@bangunprima.co.id` | `Bidder123!` | PT Bangun Prima Konstruksi — Khusus Tender Project (terisolasi dari lelang jual) |

---

## 3. Panduan Simulasi Alur Write-Off Deadstock 2026
1. **SCM (`scm@lelang-corp.id`):** Masuk ke tab **SCM Deadstock, Kalkulator Buku & LOA** → gunakan **Kalkulator Berat Buku** (uji angka stok minus untuk melihat konversi otomatis ke `0`) → salin ke form pengajuan untuk **Kantor Pusat Solo** / cabang → pantau atau ajukan **Approval LOA (DocApproval)**.
2. **LOA (`manager@` → `gm@` → `direksi@lelang-corp.id`):** Masuk secara berurutan ke tab **SCM Deadstock & LOA** lalu klik **Setujui** pada dokumen `DOCAPV/LOA/2026/WO-201`.
3. **Buyer (`owner@majubersama.co.id`):** Di tab **Katalog**, lihat lot `WO-201 (Deadstock Buku Solo)` → klik **Booking Jadwal Survei Lokasi (GA)** → pasang bid sesuai kelipatan (`Rp 250/KG`). Pastikan nilai bid peserta lain tidak terlihat.
4. **GA (`ga@lelang-corp.id`):** Di tab **GA Survei, Deposit Finance & SPK/BAST/SJ**, konfirmasi kehadiran survei tamu Buyer (`ATTENDED`).
5. **Admin (`admin@lelang-corp.id`):** Di tab **Pembukaan Bersama**, pastikan lot masih `BIDDING_OPEN` terenkripsi (Zero-Knowledge). Tutup sesi lot → klik **Pembukaan Harga Bersama (PIN: `246810`)** dengan saksi SCM/Finance/GA → Tetapkan Pemenang (SPK otomatis terbit).
6. **GA & Finance:** Input timbangan aktual GA → Finance konfirmasi lunas → Terbitkan **BAST** & **Surat Jalan** → Cetak dokumen SPK/BAST/Surat Jalan → Cek rekap progres **Kantor Pusat Solo** di tabel Monitoring Entity dan alamat IP pada Audit Trail.
