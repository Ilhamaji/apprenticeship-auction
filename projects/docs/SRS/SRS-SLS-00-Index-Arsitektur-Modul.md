# Indeks SRS / SLS (Software Requirements & System-Level Specification)
## Arsitektur Modular Platform Lelang Write-Off Deadstock 2026, Asset Manajemen & Barang Rosok

- **Kode Dokumen:** `SRS-SLS-00`
- **Versi:** `2.0`
- **Acuan PRD:** `projects/docs/PRD/PRD-Website-Lelang-Asset-Rosok.md` (`PRD-AUC-002`)
- **Penyusun:** `@sa-i` (System Analyst Agent)

---

## 1. Daftar Modul & Dokumen Spesifikasi

| Kode | Nama Modul | Berkas Spesifikasi | Cakupan Utama v2.0 |
| :--- | :--- | :--- | :--- |
| **MOD-01** | **User, KYC, Buyer/Supplier & Governance** | `SRS-SLS-MOD01-User-dan-Akses.md` | Registrasi KYC (NPWP/NIB/KTP/Rekening), pemisahan **Buyer** vs **Supplier/Kontraktor**, Vendor Scoring & Blacklist, role SCM/GA/Finance/IT/LOA. |
| **MOD-02** | **Write-Off Deadstock, Aset, HPS & LOA DocApproval** | `SRS-SLS-MOD02-Aset-dan-Barang-Rosok.md` | Kategori prioritas `WRITE_OFF_DEADSTOCK` (`WDS-BOOK` kalkulator berat Kg + stok minus=0, `WDS-NONBOOK`), CSR All/Sebagian, Mandiri/Terpusat, Multi-Entity, HPS & kelipatan bid, **LOA DocApproval**. |
| **MOD-03** | **Sesi Lelang, Survei Lokasi GA & Deposit** | `SRS-SLS-MOD03-Sesi-Lelang-dan-Deposit.md` | Katalog foto/video & kondisi, filter Multi-Entity (Kantor Pusat Solo/cabang), **Booking Jadwal Survei Lokasi GA**, verifikasi deposit. |
| **MOD-04** | **Zero-Knowledge Live Bidding, Auto-Extend & Pembukaan Bersama** | `SRS-SLS-MOD04-Blind-Bidding-dan-Admin-Opening.md` | Enkripsi `AES-256-GCM`, kelipatan penawaran, **Anti-Sniping Auto-Extend**, penguncian total nilai bid selama `BIDDING_OPEN` (bahkan Admin tidak bisa mengintip), & Pembukaan Harga Bersama multi-saksi. |
| **MOD-05** | **Timbangan GA, Pelunasan & Generator SPK/BAST/Surat Jalan** | `SRS-SLS-MOD05-Pelunasan-Timbangan-dan-BAST.md` | Generator otomatis **SPK**, **BAST**, dan **Surat Jalan** keluar barang, tiket timbangan jembatan GA, refund peserta kalah, & penalti wanprestasi. |
| **MOD-06** | **Audit Trail IP, Anti-Kolusi & Monitoring Multi-Entity** | `SRS-SLS-MOD06-Audit-dan-Pelaporan.md` | Immutable SHA-256 hash-chain log lengkap dengan **IP Address**, deteksi kesamaan IP anti-kolusi, & dashboard progres Multi-Entity Finance. |

---

## 2. Matriks Visibilitas Informasi Lintas Role (Global Zero-Knowledge Invariant)

| Elemen Data | Buyer (`BIDDER_*`) | Supplier (`SUPPLIER_CONTRACTOR`) | SCM / GA / Asset / Finance / LOA | Admin Lelang (`AUCTION_ADMIN`) |
| :--- | :---: | :---: | :---: | :---: |
| Katalog Lot Publik (Foto, Video, Lokasi Entity) | Lihat | Lihat (Hanya Referensi) | Lihat & Kelola | Lihat & Kelola |
| Daftar & Pasang Penawaran Lelang Jual Aset/Afval | **Diizinkan** (Verified Buyer) | **DIBLOKIR (`403 VENDOR_TYPE_NOT_BUYER`)** | **DIBLOKIR** | **DIBLOKIR** |
| Nilai Buku & Harga Limit/HPS Rahasia (`reserve_price_secret`) | **TERSEMBUNYI** | **TERSEMBUNYI** | Lihat & Ajukan LOA | Lihat & Kelola |
| Nominal Penawaran Pribadi (*My Own Bid*) | **Lihat (Milik Sendiri)** | N/A | N/A | Lihat Setelah Pembukaan Bersama |
| **Nominal Bid Peserta Lain / Bid Tertinggi saat `BIDDING_OPEN`** | **TERSEMBUNYI** | **TERSEMBUNYI** | **TERSEMBUNYI** | **TERSEMBUNYI (`409 LOT_STILL_OPEN`)** |
| **Dekripsi & Pembukaan Harga Bersama (Pasca `BIDDING_CLOSED`)** | Status Menang/Kalah | N/A | Saksi & Hasil Resmi | **EKSKLUSIF (Step-Up PIN + Saksi)** |

---

## 3. Standar Layanan Tingkat Sistem (System-Level SLA & Security)
1. **API Response Latency:** `< 200 ms` (p95) untuk pembacaan katalog, kalkulasi berat buku, & submit penawaran terenkripsi.
2. **Enkripsi Zero-Knowledge:** Kolom `sealed_bids` hanya menyimpan `bid_amount_ciphertext` (`AES-256-GCM`) dengan `IV` unik per penawaran dan `AAD (lotId:bidderUserId)`.
3. **Server-Authoritative Time & Auto-Extend:** Validasi waktu buka/tutup mengacu pada jam server; bid yang masuk dalam jendela `auto_extend_window_sec` sebelum tutup otomatis memperpanjang `bidding_close_at`.
4. **IP & Hash-Chain Audit:** Setiap aksi mencatat `client_ip` ke rantai hash `SHA-256` yang *append-only*.
