# Spesifikasi Diagram UML (Use Case, Activity, & State Machine)
## Website Lelang Asset Manajemen & Barang Rosok

- **Kode Dokumen:** `UML-AUC-001`
- **Disusun Oleh:** `@sa-i` (System Analyst)

---

## 1. Use Case Diagram Lintas Aktor (Architecture Boundary)

```mermaid
flowchart LR
    subgraph Actors_Internal["User Internal Perusahaan"]
        DU["User Internal Dept\n(DEPT_USER / APPROVER)"]
        AO["Petugas Asset Mgmt\n(ASSET_OFFICER)"]
        FO["Finance / Kasir\n(FINANCE_OFFICER)"]
        ADM["Admin Lelang\n(AUCTION_ADMIN)"]
    end

    subgraph Actors_External["User Calon Pelelang"]
        BI["Bidder Perorangan\n(BIDDER_INDIVIDUAL)"]
        BC["Bidder Vendor Rosok / PT\n(BIDDER_CORPORATE)"]
    end

    subgraph System["Platform Lelang Asset Manajemen & Barang Rosok"]
        UC1["UC-01: Ajukan Disposal Aset / Rosok & Approve Dept"]
        UC2["UC-02: Verifikasi Fisik, Data-Wipe IT & Rakit Lot + Harga Limit"]
        UC3["UC-03: Registrasi KYC & Upload Izin Limbah B3"]
        UC4["UC-04: Daftar Lot, Booking Aanwijzing & Setor Deposit"]
        UC5["UC-05: Pasang Harga Terkunci (Blind/Sealed Bid)\n*Tanpa Melihat Bid Tertinggi*"]
        UC6["UC-06: EKSKLUSIF Buka Bid Tertinggi & Peringkat\n(Step-Up PIN/MFA + Audit Log)"]
        UC7["UC-07: Tetapkan Pemenang / Lelang Ulang"]
        UC8["UC-08: Verifikasi Deposit, Pelunasan & Refund Kalah"]
        UC9["UC-09: Input Timbangan Jembatan Aktual (Rosok Kg) & BAST"]
    end

    DU --> UC1
    DU --> UC9
    AO --> UC2
    ADM --> UC2
    ADM --> UC6
    ADM --> UC7
    FO --> UC8
    BI --> UC3
    BC --> UC3
    BI --> UC4
    BC --> UC4
    BI --> UC5
    BC --> UC5
```

---

## 2. State Machine Diagram — Siklus Hidup Lot Lelang & Blind Bid

```mermaid
stateDiagram-v2
    [*] --> DRAFT_ITEM: Internal Dept Ajukan Aset/Rosok
    DRAFT_ITEM --> DEPT_APPROVED: Disetujui Kepala Dept
    DEPT_APPROVED --> ASSET_VERIFIED: Validasi Asset Tag / Data-Wipe / Berat Estimasi
    ASSET_VERIFIED --> LOT_PUBLISHED: Dirakit ke Lot & Tayang Katalog
    LOT_PUBLISHED --> BIDDING_OPEN: Waktu Buka Lelang (Deposit Verified Bisa Bid)
    BIDDING_OPEN --> BIDDING_OPEN: Bidder Pasang Sealed Bid (Highest Bid TERSEMBUNYI)
    BIDDING_OPEN --> BIDDING_CLOSED: Waktu Tutup Server Terlewati
    BIDDING_CLOSED --> BIDS_OPENED_BY_ADMIN: Admin Input Step-Up PIN & Buka Kotak Bid
    BIDS_OPENED_BY_ADMIN --> RE_AUCTION: Bid Tertinggi < Harga Limit & Ditolak
    BIDS_OPENED_BY_ADMIN --> AWARDED_WAITING_PAYMENT: Admin Tetapkan Pemenang (#1)
    AWARDED_WAITING_PAYMENT --> DEFAULTED_FORFEIT: Lewat Jatuh Tempo (Deposit Hangus)
    AWARDED_WAITING_PAYMENT --> WEIGHING_RECONCILIATION: Khusus Rosok (Kg/Ton) - Timbang Truk
    WEIGHING_RECONCILIATION --> PAID_CLEARED: Selisih Timbangan Lunas
    AWARDED_WAITING_PAYMENT --> PAID_CLEARED: Khusus Aset Unit/Borongan - Lunas
    PAID_CLEARED --> COMPLETED_BAST: Serah Terima Fisik + Refund Peserta Kalah + Hapus Buku Aset
    COMPLETED_BAST --> [*]
```

---

## 3. Activity Diagram — Proteksi Zero-Leak Saat Bidder Memasang & Mengecek Harga

```mermaid
flowchart TD
    Start(["Bidder Membuka Halaman Lot Aktif"]) --> CheckAuth{"Sudah Login &\nKYC Terverifikasi?"}
    CheckAuth -- "Belum" --> BlockKYC["Tampilkan Info Katalog Saja\n(Tombol Bid Terkunci)"]
    CheckAuth -- "Sudah" --> CheckB3{"Lot Kategori Rosok B3?"}
    CheckB3 -- "Ya, Bidder Tanpa Izin B3" --> BlockB3["Tolak Partisipasi:\nWajib Izin Pengumpul/Pengolah B3"]
    CheckB3 -- "Lolos / Non-B3" --> CheckDep{"Deposit Lot Sudah\nELIGIBLE?"}
    CheckDep -- "Belum" --> FormDep["Arahkan Setor Uang Jaminan"]
    CheckDep -- "Sudah ELIGIBLE" --> InputBid["Bidder Input Nominal Harga Tawaran"]
    InputBid --> ValidateFloor{"Memenuhi Floor Price &\nKebijakan Revisi?"}
    ValidateFloor -- "Tidak" --> ErrVal["Tampilkan Pesan Validasi"]
    ValidateFloor -- "Valid" --> EncryptSave["Server Enkripsi AES-256-GCM\n& Generate SHA-256 Receipt Hash"]
    EncryptSave --> RenderBlindView["Render Tampilan Bidder:\n- Hanya Tampilkan Bid Milik Sendiri\n- Status: TERKUNCI (SEALED)\n- TANPA Bid Tertinggi & TANPA Ranking"]
```
