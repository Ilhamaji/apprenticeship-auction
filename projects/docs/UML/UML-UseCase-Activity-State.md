# Spesifikasi Diagram UML (Use Case, Activity & State Machine v2.0)
## Platform Lelang Write-Off Deadstock 2026, Asset Manajemen & Barang Rosok

- **Kode Dokumen:** `UML-AUC-002`
- **Versi:** `2.0`
- **Disusun Oleh:** `@sa-i` (System Analyst)

---

## 1. Use Case Diagram Lintas Aktor v2.0

```mermaid
flowchart LR
    subgraph Internal["Tim Support Internal & Approval LOA"]
        SCM["SCM Koordinator\n(Inbound Logistic JM)"]
        GA["General Affairs\n(GA_OFFICER)"]
        FIN["Finance Officer\n(FINANCE_OFFICER)"]
        LOA["LOA Approver\n(Manager / GM / Direksi)"]
        ADM["Admin & IT Security\n(AUCTION_ADMIN)"]
    end

    subgraph External["Rekanan Eksternal"]
        BUY["Buyer Terverifikasi\n(Aset, Deadstock & Afval)"]
        SUP["Supplier / Kontraktor\n(Tender Project Only)"]
    end

    subgraph Platform["Platform Lelang Write-Off & Aset v2.0"]
        UC1["UC-01: Kalkulator Berat Buku (Kg), Sortir Stok & CSR"]
        UC2["UC-02: Ajukan HPS & Approval Berjenjang LOA (DocApproval)"]
        UC3["UC-03: Registrasi KYC, Buyer vs Supplier & Vendor Scoring/Blacklist"]
        UC4["UC-04: Booking Jadwal Survei Lokasi & Verifikasi GA"]
        UC5["UC-05: Live Encrypted Bid (AES-256) + Kelipatan + Auto-Extend"]
        UC6["UC-06: Pembukaan Harga Bersama Multi-Saksi (Admin + SCM/Fin/GA)"]
        UC7["UC-07: Timbangan GA, Monitor Entity & Generator SPK/BAST/Surat Jalan"]
    end

    SCM --> UC1
    SCM --> UC2
    LOA --> UC2
    BUY --> UC3
    SUP --> UC3
    ADM --> UC3
    BUY --> UC4
    GA --> UC4
    BUY --> UC5
    ADM --> UC6
    SCM --> UC6
    FIN --> UC6
    GA --> UC6
    GA --> UC7
    FIN --> UC7
```

---

## 2. Activity Diagram — 8 Tahapan Eksekusi Write-Off Deadstock 2026

```mermaid
flowchart TD
    S1["1. Tim Lintas Dept (SCM, Finance, GA, IT)"] --> S2["2. Identifikasi & Klasifikasi:\nSortir Riil Stock (Minus=0) • Buku (By Kg) vs Non-Buku • CSR All/Sebagian • Mandiri/Terpusat"]
    S2 --> CSR{"Alokasi CSR_ALL?"}
    CSR -- "Ya" --> EndCSR["Blokir dari Lelang Komersial (CSR_ALLOCATED)"]
    CSR -- "Tidak / Sebagian" --> S3["3. Review Ketentuan & Perakitan Lot (+ Kelipatan Bid)"]
    S3 --> S4["4. Pengajuan HPS & LOA DocApproval\n(Manager -> GM -> Direksi/MD)"]
    S4 --> S5["5-6. Tayang Katalog Multi-Entity, Booking Survei GA & Setor Deposit"]
    S5 --> Bid["Live Bidding Terenkripsi Zero-Knowledge AES-256-GCM"]
    Bid --> Snipe{"Bid Masuk di Detik Akhir?"}
    Snipe -- "Ya" --> Ext["Auto-Extend Timer (+180 detik)"] --> Bid
    Snipe -- "Waktu Habis" --> Close["Lot Status: BIDDING_CLOSED"]
    Close --> S7["7. Pembukaan Harga Bersama (PIN + Saksi) & Terbit SPK Otomatis"]
    S7 --> S8["8. Timbang GA, Pelunasan Finance, BAST, Surat Jalan, Skor Vendor & Evaluasi Entity"]
```

---

## 3. State Machine Diagram — Siklus Hidup Lot & Zero-Knowledge Lock

```mermaid
stateDiagram-v2
    [*] --> READY_FOR_LOT: Sortir Stok Riil + Kalkulasi Berat Buku + Verifikasi
    READY_FOR_LOT --> BIDDING_OPEN: Tayang Lot + Approval HPS LOA
    BIDDING_OPEN --> BIDDING_OPEN: Submit Encrypted Bid (Zero-Knowledge Lock)\n& Anti-Sniping Auto-Extend
    BIDDING_OPEN --> BIDDING_CLOSED: Waktu Tutup Server Terlewati / Admin Close
    BIDDING_CLOSED --> BIDS_OPENED: Pembukaan Harga Bersama (Step-Up PIN + Saksi SCM/Fin/GA)
    BIDS_OPENED --> RE_AUCTION: Dibawah HPS & Lelang Ulang (Refund Deposit)
    BIDS_OPENED --> AWARDED: Pemenang Ditetapkan + SPK Otomatis Terbit
    AWARDED --> DEFAULTED: Wanprestasi (Deposit Hangus + Blacklist Vendor)
    AWARDED --> COMPLETED: Timbang GA + Lunas Finance + BAST + Surat Jalan + Skor Vendor
    COMPLETED --> [*]
```
