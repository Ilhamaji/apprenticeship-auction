# Spesifikasi Desain UI/UX, Design System & Mockup FigCraft (v2.3)
## Platform Website Lelang Write-Off Deadstock 2026, Asset Manajemen & Barang Rosok

- **Kode Dokumen:** `UIUX-AUC-002`
- **Versi:** `2.3`
- **Berkas Sumber FigCraft:** [`portal-lelang-design.figcraft`](mockups/portal-lelang-design.figcraft) (`design.audit` score `100.0`, 0 high findings pada 2.004 node)
- **Standar Proporsi & Anti-AI-Slop:** [`Design-Token-dan-Responsive-Spec.md`](../Standard/Design-Token-dan-Responsive-Spec.md) (`STD-UIUX-RESP-001` v2.3)
- **Disusun Oleh:** `@sa-i`, `@uiux-ai` & `@dev-i`

---

## 1. Design System (Putih + Deep Teal `#097174` — *Anti-AI-Slop Craft*)
- **Prinsip `Impeccable` + `UI/UX Pro Max`:** Kanvas `#F7F8FA` (60%), permukaan putih `#FFFFFF` + border hairline `1px` `#E4E7EC` (30%), dan **Deep Teal (`#097174`)** terkendali (10%) hanya pada CTA & fokus utama. Menghindari kotak pastel warna-warni (*Skittles KPIs*), kotak bersarang ganda (*Russian-doll nesting*), maupun bocoran enum kode di copywriting UI.
- **Pasangan Tipografi 3 Tingkat:** `Plus Jakarta Sans` (display/judul kartu/KPI), `Inter` (body padat & tabel), dan `Cascadia Mono` (IP Address, SHA-256 hash, OTP, skor & NIB/NPWP).
- **Tata Letak Katalog Editorial & Rasio `%`:** Mengikuti standar proporsional [`STD-UIUX-RESP-001`](../Standard/Design-Token-dan-Responsive-Spec.md) (Sidebar `17.22%–18.18%`, Split `41%:59%`, 6 skala font ketat `26/20/16/13/12/11px`, grid spacing `4px`).
- **Pola Icon-Only Trigger & Pure-Text Hover Toast (v2.2):** Elemen ikon tanpa label teks (Beri Skor, Blacklist, Isolated, Preview, Cetak PDF, Sync DocApproval, Shield SHA-256, & Matriks RBAC) memunculkan **floating dark toast (`#0F172A`, teks `#F8FAFC` saja — tanpa ikon di dalam toast)** saat di-hover. Tombol yang sudah memiliki teks eksplisit tidak diberi toast penjelas yang berulang.
- **Komponen Histori Timeline Kronologis (v2.2):** Histori Penilaian Vendor pada `11-kyc-vendor-scoring-blacklist.png` disusun sebagai garis waktu vertikal berurutan (`1 -> 2 -> 3`) dengan rel penghubung, badge delta nilai, dan *timestamp* rata kanan.

---

## 2. Indeks 15 Mockup FigCraft (`projects/docs/UI-UX/mockups/`)

### A. Halaman 1 — Desktop (`1440px`)
1. `01-portal-bidder.png` — Katalog Editorial Write-Off Deadstock 2026 (`WO-201` Solo, `WO-202` PT A, `LOT-103..ITM-106`), Filter Sidebar, Kartu Bid Terenkripsi Zero-Knowledge & Kalkulator Simulasi.
2. `02-portal-admin-dashboard.png` — Monitoring Write-Off Deadstock 2026 & LOA, KPI, Segmented Tabs & Tabel Multi-Entity.
3. `03-admin-bid-opening.png` — Ruang Pembukaan Harga Bersama (Step-Up PIN + Saksi SCM/Finance/GA) & Ranking Pemenang.

### B. Halaman 2 — Tablet (`834px`)
4. `04-tablet-portal-bidder.png` — Katalog Editorial Responsif Tablet (2 kolom kartu + sidebar filter).
5. `05-tablet-admin-dashboard.png` — Dashboard Monitoring Tablet (Icon rail + KPI + Tabel).
6. `06-tablet-admin-bid-opening.png` — Pembukaan Harga Bersama Tablet.

### C. Halaman 3 — Mobile (`390px`)
7. `07-mobile-portal-bidder.png` — Katalog Mobile (Search pill, category pills, banner bertekstur, bottom nav).
8. `08-mobile-sealed-bid-calc.png` — Layar Mobile Simulasi Harga & Konfirmasi Bid Terenkripsi.
9. `09-mobile-admin-dashboard.png` — Dashboard Admin Mobile (KPI strip + lot cards).
10. `10-mobile-admin-bid-opening.png` — Pembukaan Harga Bersama Mobile (Step-Up PIN + sticky action bar).

### D. Halaman 4 — Modul Write-Off & Operasional Lintas Dept (`1440px`)
11. `11-kyc-vendor-scoring-blacklist.png` — Registrasi Rekanan (Upload NPWP/NIB/KTP/Rekening), Pemisahan Otomatis **Buyer vs Supplier**, **Vendor Scoring** & **Blacklist Wanprestasi**.
12. `12-scm-book-calc-loa-docapproval.png` — **Kalkulator Berat Deadstock Buku** (dimensi, halaman, spek kertas GSM, stok minus=0), Manajemen HPS & Kelipatan, Alokasi CSR, dan **Approval Berjenjang LOA (`Manager -> GM -> Direksi/MD`) + DocApproval**.
13. `13-ga-survey-docs-spk-bast-sj.png` — Jadwal **Booking Survei Lokasi GA**, Kontrol Penimbangan Jembatan GA, dan **Generator Dokumen Otomatis (`SPK`, `BAST`, `Surat Jalan`)**.
14. `14-finance-entity-audit-ip.png` — **Monitoring Progres & Target Sales Value Multi-Entity** (Solo, PT A, PT B, PT C; Mandiri vs Terpusat) dan **Immutable Audit Trail + Pelacakan IP Address**.
15. `15-auth-oauth-whatsapp-rbac.png` — **Otentikasi Google OAuth, Verifikasi Email & Wajib Nomor WhatsApp** beserta **Matriks RBAC Resmi (Icon-First + Hover Penjelas)** untuk tim development & audit.
