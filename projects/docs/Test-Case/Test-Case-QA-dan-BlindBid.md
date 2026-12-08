# Skenario Uji Kualitas & Keamanan (QA Test Cases)
## Website Lelang Asset Manajemen & Barang Rosok

- **Kode Dokumen:** `TC-AUC-001`
- **Disusun Oleh:** `@tes-i` (QA & Security Tester)

---

## Daftar Test Case Fungsional & Keamanan Kritis

| ID Test | Modul | Skenario Pengujian | Ekspektasi Hasil (Pass Criteria) |
| :--- | :---: | :--- | :--- |
| **TC-01** | `MOD-01` | Registrasi Calon Pelelang baru & blokir penawaran sebelum KYC diverifikasi Admin. | Status awal `PENDING_KYC`; percobaan daftar lot/pasang bid ditolak `HTTP 403`. |
| **TC-02** | `MOD-01` | Proteksi Lot Limbah B3 (Oli/Aki Bekas) terhadap Bidder tanpa Lisensi B3. | Bidder `VERIFIED` biasa ditolak `HTTP 403`; hanya Vendor Corporate ber-`has_b3_license = true` yang diizinkan. |
| **TC-03** | `MOD-01` | Blokir User Internal Department mencoba ikut memasang harga lelang. | Seluruh role `INTERNAL` ditolak `HTTP 403` pada endpoint registrasi deposit maupun submit bid. |
| **TC-04** | `MOD-02` | Pengajuan Disposal Perangkat TI (`AST-IT`) tanpa sertifikasi *Data-Wipe*. | Sistem menolak perakitan item `AST-IT` ke dalam Lot Lelang sebelum `data_wipe_status = WIPED_CERTIFIED`. |
| **TC-05** | `MOD-02` | Alur lengkap Internal Dept (`DEPT_USER` -> `DEPT_APPROVER` -> `ASSET_OFFICER` -> Perakitan Lot). | Item aset/rosok berpindah status secara berurutan hingga tayang sebagai Lot Lelang aktif; `book_value_secret` tidak muncul di API publik. |
| **TC-06** | `MOD-03` | Pendaftaran Lot & Verifikasi Uang Jaminan (*Deposit*) sebelum pasang bid. | Bidder belum setor/diverifikasi deposit ditolak saat submit bid; setelah Finance verifikasi (`ELIGIBLE`), submit bid berhasil. |
| **TC-07** | `MOD-04` | **KRITIS — Zero-Leak Blind Highest-Bid bagi para Bidder yang sudah pasang harga.** | Bidder A pasang `Rp 55 Jt`, Bidder B pasang `Rp 68 Jt`. Saat Bidder A maupun Bidder B memanggil `GET /api/v1/catalog/lots` atau `GET /api/v1/bidder/lots/:id`, response **TIDAK BOLEH** memuat angka `68000000` (bagi A), tidak ada `highest_bid`, tidak ada `rank`, dan tidak ada status `outbid`. |
| **TC-08** | `MOD-04` | **KRITIS — Enkripsi Database `SEALED_BIDS` (`AES-256-GCM`).** | Pemeriksaan langsung pada file/tabel penyimpanan `sealed_bids` membuktikan tidak ada angka nominal plaintext; hanya terdapat `ciphertext`, `iv`, dan `auth_tag`. |
| **TC-09** | `MOD-04` | **KRITIS — Penolakan Akses Buka Bid Tertinggi oleh Non-Admin & Tanpa Step-Up PIN.** | `BIDDER`, `DEPT_USER`, `ASSET_OFFICER`, dan `FINANCE_OFFICER` yang memanggil `/api/v1/admin/lots/:id/open-bids` ditolak `HTTP 403` + tercatat sebagai `UNAUTHORIZED_ACCESS_ATTEMPT` di Audit Log. Admin dengan PIN salah ditolak `HTTP 401/403`. |
| **TC-10** | `MOD-04` | **KRITIS — Eksklusif Pembukaan Bid Tertinggi oleh `AUCTION_ADMIN`.** | Setelah lot ditutup dan Admin memasukkan Step-Up PIN benar, sistem mendekripsi seluruh bid, menampilkan Bid Tertinggi (`#1`) & peringkat lengkap, serta mencatat `ADMIN_BID_OPENING` di Audit Log. |
| **TC-11** | `MOD-05` | Penetapan Pemenang, Rekonsiliasi Timbangan Jembatan Aktual Barang Rosok (`KG`), Pelunasan & BAST. | Pemenang rosok tembaga/besi (`Rp/KG`) ditimbang aktual (`Gross - Tare = Net KG`), nilai invoice menyesuaikan berat aktual, deposit diperhitungkan, peserta kalah otomatis masuk `REFUND_QUEUED`, dan BAST menandai aset `DISPOSED_SOLD`. |
| **TC-12** | `MOD-06` | Verifikasi Integritas Hash-Chain pada `IMMUTABLE_AUDIT_LOGS`. | Endpoint verifikasi rantai hash membuktikan seluruh record log berantai `SHA-256` secara valid tanpa kerusakan/manipulasi. |
