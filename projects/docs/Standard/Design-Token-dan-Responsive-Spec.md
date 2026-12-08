# Standar Design Token, Proporsi Container-to-Content (%) & Anti-AI-Slop Spec (v2.3)
## Platform Website Lelang Write-Off Deadstock 2026, Asset Manajemen & Barang Rosok

- **Kode Dokumen:** `STD-UIUX-RESP-001`
- **Versi:** `2.3`
- **Referensi Craft & Skill UI/UX:** Mengadopsi prinsip **`Impeccable`** (`pbakaus/impeccable`), **`UI/UX Pro Max`**, dan **`frontend-design` / `taste`** (tersimpan pada `.agents/.rooms/UiUx.Room/uiux-ai.agent/skills/anti-slop-uiux/SKILL.md`).
- **Sifat Spesifikasi:** *Tech-Stack Agnostic* (berlaku untuk React, Next.js, Vue/Nuxt, Angular, Blade, HTMX, maupun Native Mobile)
- **Berkas Acuan Desain:** [`portal-lelang-design.figcraft`](../UI-UX/mockups/portal-lelang-design.figcraft) (`design.audit` score `100.0`, 0 findings)

---

## 1. Rasio Proporsional Container terhadap Isi (`%` & Responsive Rules)

Untuk memastikan tata letak tetap seimbang, bernapas, dan responsif di berbagai *tech stack* maupun resolusi layar, ukuran wadah (*container*), jarak (*margin/padding*), dan komponen isi mengikuti **persentase proporsional (`%`)** berikut terhadap lebar induknya:

### A. Breakpoint & Rasio Grid Tingkat Halaman
| Mode Layar | Lebar Canvas | Navigasi / Sidebar (`%` Canvas) | Margin Luar (`%`) | Area Konten Utama (`%`) | Grid Kartu / Kolom |
| :--- | :---: | :--- | :---: | :---: | :--- |
| **Desktop Katalog Editorial** | `1440px` (`min 1200px`) | Filter Sidebar: `18.18%` dari kontainer (`224px / 1232px`) | `7.22%` kiri/kanan (`104px`) | `85.56%` kontainer (`1232px`), Grid Katalog `79.55%` (`980px`) | **3 kolom**: masing-masing `31.84%` (`312px`), gap `2.24%` (`22px`) |
| **Desktop Workspace Internal** | `1440px` (`min 1200px`) | Sidebar Tetap: `17.22%` (`248px / 1440px`) | Padding Stage: `2.68%` (`32px / 1192px`) | `82.78%` (`1192px` fluid), Split Kiri:Kanan **`41% : 59%`** (`W01`) atau **`47% : 53%`** (`W02`) | Kartu `100%` tinggi proporsional; gap antar kartu `20px–24px` |
| **Tablet Portrait** | `834px` (`768px–1199px`) | Icon Rail Kiri: `8.63%` (`72px`) | `2.88%` (`24px`) | `85.61%` (`714px`) | **2 kolom**: masing-masing `48.5%`, gap `3%` |
| **Mobile** | `390px` (`< 768px`) | Bottom Bar (`56px` tinggi) | `4.10%` (`16px`) | `91.79%` (`358px`) | **1 kolom** (`100%`), stack vertikal, gap `12px–16px` |

### B. Rasio Padding Internal Kartu & Jarak Elemen
Semua padding mengikuti kelipatan **grid `4px`** dengan rasio proporsional terhadap lebar kartu induk:
- **Padding Kartu Standar (`430px–680px`):** `24px` (`~3.5% – 5.5%` dari lebar kartu), atau secara responsif CSS: `padding: clamp(16px, 3.5%, 24px);`.
- **Padding Kartu Katalog Ringkas (`312px`):** Visual wrapper `12px` (`3.85%`), body teks `14px`–`16px` (`4.5%–5.1%`).
- **Padding Kotak Sub-Panel / Timeline Card:** `14px 16px` (`~3%` lebar box), dengan `gap: 12px` antar elemen dalam kotak.
- **Tinggi Input Form & CTA Utama:** `42px` (input, radius `8px`, padding horizontal `14px`) dan `44px–46px` (tombol CTA utama).
- **Ukuran Ikon Trigger (`Icon-Only`):**
  - Pada baris tabel padat: `26×26px` (`radius: 6px`, ukuran vektor `14×14px` — rasio isi `~54%` kotak).
  - Pada header kartu / kotak aksi dokumen: `32×32px` (`radius: 8px`, ukuran vektor `18×18px` — rasio isi `~56%` kotak).

---

## 2. Tipografi Pairing Intensional (Anti-Monoculture) & Skala 6 Level

Untuk menghindari kesan *AI slop* akibat pemakaian satu jenis huruf datar di seluruh elemen, standar v2.3 menggunakan **3 pasangan font fungsional**:
- **Display / Judul Kartu / Angka KPI:** **`Plus Jakarta Sans`** (`SemiBold 600` / `Bold 700`, tracking rapat `-0.3px` s/d `-0.5px`) untuk karakter enterprise modern yang tegas.
- **Teks Isi / Label Form / Tabel:** **`Inter`** (`Regular 400` / `SemiBold 600`, tanpa `Medium 500`).
- **Data Teknis (*Tabular/Monospace*):** **`Cascadia Mono`** (`Regular 400` / `SemiBold 600`) khusus untuk IP Address, SHA-256 Hash, kode Pass/OTP, NIB/NPWP, timestamp timeline, dan skor performa agar kolom angka sejajar vertikal.

| Level | Ukuran (Desktop -> Mobile `clamp`) | Font Family & Bobot | Penggunaan Wajib |
| :--- | :--- | :---: | :--- |
| **Hero / Display** | `26px` (`clamp(20px, 2vw, 26px)`) | `Plus Jakarta Sans` Bold (`700`) | Judul banner hero utama halaman publik |
| **KPI / Angka Utama** | `20px–22px` (`clamp(18px, 1.5vw, 22px)`) | `Plus Jakarta Sans` Bold (`700`) | Angka metrik KPI dan judul halaman topbar (`20px`) |
| **Card Title** | `16px` seragam (`15px` kartu katalog) | `Plus Jakarta Sans` SemiBold/Bold (`600–700`) | Seluruh judul kartu operasional & analitik |
| **Body & Input Value** | `13px` | `Inter` Regular/SemiBold (`Cascadia Mono` utk ID/skor) | Nama entitas baris tabel, label CTA, nilai field input |
| **Meta / Deskripsi** | `12px` | `Inter` Regular (`400`) | Deskripsi kartu, isi timeline, subjudul form |
| **Caption / Badge / Toast** | `11px` | `Inter` SemiBold / `Cascadia Mono` (timestamp/hash) | Header tabel, pill status, timestamp, isi **Hover Toast** |

---

## 3. Kontrak Interaksi: **Icon-Only Trigger -> Pure-Text Hover Toast**

Untuk menghindari *clutter* teks tanpa membuat pengguna bingung, sistem memisahkan secara tegas antara **elemen berbasis ikon** dan **tombol berlabel teks**:

1. **Pemicu Berbasis Ikon (*Icon-Only Triggers*):**
   - Digunakan untuk aksi berulang di baris tabel, status verifikasi teknis, dan kontrol sekunder (*Beri Skor* ★, *Blacklist* ⊘, *Isolated* 🔒, *Pulihkan* ↻, *Preview* 👁, *Cetak PDF* 🖨, *Sync DocApproval* ✓, *Shield Hash SHA-256*, serta sel izin pada *Matriks RBAC*).
   - Saat di-hover (`:hover` / `:focus-visible`), sistem memunculkan **Floating Dark Toast (`#0F172A`, teks `#F8FAFC` `11px`, `border-radius: 8px`, padding `7px 12px`)**.
2. **Aturan Konten Toast (Wajib Ditaati):**
   - **Pure Text Only:** Isi hover toast hanya berupa teks penjelas singkat (`≤ 7 kata`). **Dilarang** menaruh ikon tambahan di dalam kotak toast agar informasi tidak berulang (*redundant*).
   - **Zero Redundant Toast:** Tombol yang sudah memiliki teks eksplisit yang jelas (misal `"Cetak Surat Jalan Resmi →"`, `"Simpan & Verifikasi Rekanan KYC →"`, `"Lanjutkan dengan Google OAuth"`) **TIDAK BOLEH** ditambah hover toast penjelas lagi.

---

## 4. Standar Komponen Timeline Kronologis (Histori Berurutan)

Digunakan untuk **Histori Penilaian Vendor**, **Jejak Approval LOA**, dan **Timeline Penyelesaian Lot** (acuan visual pada `11-kyc-vendor-scoring-blacklist.png`):
- **Header Timeline:** Judul uppercase (`12px` Bold `#334155`) di kiri + pill ringkasan jumlah log (`11px` `#4338CA` di atas `#EEF2FF`) di kanan.
- **Rel Penghubung Vertikal:** Garis tipis `2px` (`#CBD5E1`) yang menghubungkan pusat simpul urutan dari item pertama hingga terakhir.
- **Simpul Urutan Bernomor (`22×22px` lingkaran):** Nomor urut kronologis (`1`, `2`, `3`, ...) dengan warna semantik status:
  - Positif / Lulus: `#DCFCE7` + border `#86EFAC` + angka `#166534`.
  - Normal / Netral: `#CCFBF1` + border `#5EEAD4` + angka `#097174`.
  - Peringatan / Penalti / Blacklist: `#FEE2E2` + border `#FCA5A5` + angka `#991B1B`.
- **Kartu Item Timeline (`radius: 8px`, padding `12px 14px`):**
  - Baris atas: Nama entitas (`13px` Bold) + badge delta/skor (`+94 / 100` atau `-40 pts • BLACKLIST`) + timestamp rata kanan (`08 Des 2026 • 14:20`, `11px` `Cascadia Mono`).
  - Baris bawah: Alasan atau ringkasan kejadian (`12px` Regular).

---

## 5. Checklist Anti-AI-Slop (*Impeccable* + *UI/UX Pro Max* Rules)
1. **60-30-10 Tinted Neutrals (No Skittles Soup):** Kanvas `60%` netral `#F7F8FA`, permukaan kartu `30%` putih `#FFFFFF` + hairline `#E4E7EC`, aksen brand `#097174` maksimal `10%` hanya pada CTA utama, item aktif sidebar, dan 1 metrik fokus utama (`Total Berat Konversi KG`).
2. **No Russian-Doll Nesting:** Gunakan garis pemisah `1px` (`#EAECF0`) untuk memisahkan timeline histori atau legenda pada kartu putih tanpa membungkus kotak di dalam kotak secara berlebihan.
3. **Calm RBAC & Audit Surfaces:** Pada matriks hak akses RBAC, peran yang tidak berhak cukup ditandai **`—` (`#64748B`)** tanpa kotak merah menyala; warna crimson `#FEF2F2`/`#991B1B` hanya dipakai untuk *security alert* (`403`), limbah B3, atau status blacklist nyata.
4. **No Raw Enum Leaks / Meta Copy:** Dilarang memunculkan konstanta internal (`PAID_CLEARED`, `CSR_ALL`, `BIDDER_CORPORATE`) atau instruksi meta (*"Hover ikon untuk info"*, *"Icon-First"*) pada copywriting UI.
5. **Semantic Icons Only:** Setiap kartu kategori/status wajib memakai ikon domain akurat (mis. Open Book untuk Deadstock Buku).
