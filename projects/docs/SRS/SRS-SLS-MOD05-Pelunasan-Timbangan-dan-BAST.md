# SRS / SLS — MOD-05: Penimbangan GA, Pelunasan & Generator Dokumen (SPK, BAST, Surat Jalan)

- **Kode Modul:** `MOD-05`
- **Versi:** `2.0`
- **Aktor Terlibat:** Pemenang Lelang (`BUYER`), `GA_OFFICER`, `SCM_COORDINATOR`, `FINANCE_OFFICER`, `DEPT_USER`, `ASSET_OFFICER`, `AUCTION_ADMIN`

---

## 1. Tujuan & Ruang Lingkup Modul
Mengelola penyelesaian transaksi pasca-penetapan pemenang: pembuatan draf otomatis **SPK**, **BAST**, dan **Surat Jalan** keluar barang, kontrol penimbangan fisik oleh tim General Affairs (GA), konfirmasi pelunasan Finance, pengembalian deposit peserta kalah, serta penindakan wanprestasi (*default* + *blacklist*).

---

## 2. Spesifikasi Fungsional

### FR-05.01 — Generator Dokumen Otomatis (`SPK`, `BAST`, `Surat Jalan`)
1. **Surat Penunjukan Pemenang (SPK):** Terbit otomatis saat `decideLotWinnerByAdmin` menetapkan `AWARD_WINNER` (`SPK/<LOT>/2026/...`).
2. **Berita Acara Serah Terima (BAST):** Terbit melalui `POST /api/v1/awards/:awardId/complete-bast` setelah pelunasan dikonfirmasi Finance (`PAID_CLEARED`), otomatis menandai item asal menjadi `DISPOSED_SOLD`.
3. **Surat Jalan Keluar Barang:** Terbit melalui `POST /api/v1/awards/:awardId/issue-surat-jalan` oleh `GA_OFFICER`/`SCM_COORDINATOR` dengan data `vehicle_plate_no` & `driver_name` (`SJ/<LOT>/2026/...`).
4. **Cetak & Pratinjau:** Endpoint `GET /api/v1/awards/:awardId/documents/:docType` (`spk` | `bast` | `surat-jalan`) menghasilkan data dokumen terstruktur dan `printable_html` siap cetak PDF.

### FR-05.02 — Penimbangan Aktual oleh General Affairs (`GA_OFFICER`)
- Untuk lot satuan berat (`KG`/`TON`, termasuk **Deadstock Buku `WDS-BOOK`** dan **Rosok**), `GA_OFFICER` mencatat tiket jembatan timbang (`Tare`, `Gross`, `Net = Gross - Tare`) melalui `POST /api/v1/awards/:awardId/weighbridge`. Sistem menghitung ulang `gross_amount` dan `final_payable_amount` secara otomatis.

### FR-05.03 — Pelunasan Finance, Batch Refund & Wanprestasi (`Default + Blacklist`)
- `FINANCE_OFFICER` mengonfirmasi pelunasan (`PATCH /api/v1/awards/:awardId/confirm-payment`) dan mengeksekusi pengembalian jaminan peserta kalah (`POST /api/v1/finance/deposits/batch-refund`).
- Jika pemenang melakukan wanprestasi (`POST /api/v1/awards/:awardId/mark-default`), status award menjadi `DEFAULTED`, deposit pemenang hangus (`FORFEITED`), skor performa vendor dipotong 40 poin, dan akun otomatis di-`BLACKLISTED`.
