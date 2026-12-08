# Task Board Proyek — Website Lelang Write-Off Deadstock 2026, Asset Manajemen & Barang Rosok

| ID | Modul / Fase | Deskripsi Tugas | Agen Penanggung Jawab | Status |
| :--- | :---: | :--- | :---: | :---: |
| `TSK-01` | Framework | Inisiasi AI Agentic Framework v0.9 (Multi User, Single Project Flat, Guardrails HITL) | `Antigravity` | `DONE` |
| `TSK-02` | `PRD` & `SRS` v1 | Penyusunan PRD & Spesifikasi Modular SRS/SLS awal (`MOD-01` s/d `MOD-06`) | `@sa-i` | `DONE` |
| `TSK-03` | Desain Sistem v1 | Penyusunan `ERD`, `UML`, `Tech-Stack`, dan `UI-UX` Portal awal | `@sa-i` & `@dev-i` | `DONE` |
| `TSK-04` | QA & SOP v1 | Penyusunan `Test-Case` awal & `WI` Panduan Operasional | `@tes-i` | `DONE` |
| `TSK-05` | Backend & DB v1 | Implementasi Skema SQL, Transactional Store, Enkripsi `AES-256-GCM`, RBAC & Hash-Chain | `@dev-i` | `DONE` |
| `TSK-06` | Frontend SPA v1 | Implementasi Portal Bidder, Portal Internal Dept, & Admin Bid-Opening Room awal | `@dev-i` | `DONE` |
| `TSK-07` | Testing v1 | Eksekusi Automated Integration & Blind-Bid Security Tests (`7/7 PASS`) | `@tes-i` | `DONE` |
| `TSK-08` | UI/UX FigCraft v2 | Pembuatan & pembaruan desain responsif Desktop/Tablet/Mobile + 4 layar Write-Off Deadstock 2026 (`14 PNG`, audit score `100.0`) | `@uiux-ai` | `DONE` |
| `TSK-09` | Backend & Schema v2 | Penambahan kategori Write-Off Deadstock (`WDS-BOOK`/`WDS-NONBOOK`), Kalkulator Buku, CSR, Multi-Entity, Buyer/Supplier, Scoring/Blacklist, Survei GA, LOA DocApproval, Auto-Extend Anti-Sniping, SPK/BAST/Surat Jalan | `@dev-i` | `DONE` |
| `TSK-10` | Frontend SPA v2 | Rombak SPA ke Design System Putih + `#097174` beserta seluruh antarmuka v2.0 | `@dev-i` | `DONE` |
| `TSK-11` | QA Testing v2 | Perluasan ke 15 automated tests (`TC-01` s/d `TC-20`) & smoke-test HTTP server (`15/15 PASS`) | `@tes-i` | `DONE` |
| `TSK-12` | Docs Sync v2 | Pembaruan seluruh 15 berkas dokumentasi (`PRD`, `SRS`, `ERD`, `UML`, `UI-UX`, `Tech-Stack`, `Test-Case`, `WI`, `Task-Board`) ke v2.0 | `@sa-i` | `DONE` |
| `TSK-13` | RBAC Matrix v2.1 | Penyusunan [`rbac.js`](../../src/constants/rbac.js) (13 Role + `PERMISSIONS`), endpoint `GET /api/v1/rbac/matrix`, & [`RBAC-Matriks-dan-Otentikasi.md`](../Standard/RBAC-Matriks-dan-Otentikasi.md) | `@sa-i` & `@dev-i` | `DONE` |
| `TSK-14` | Auth OAuth & WA | Dukungan Google OAuth 2.0, OTP Email, & wajib verifikasi nomor WhatsApp + guardrails partisipasi lelang (`TC-21` s/d `TC-23`) | `@dev-i` & `@tes-i` | `DONE` |
| `TSK-15` | UI Icon-First & Toast | Pembaruan 15 mockup FigCraft (termasuk `15-auth-oauth-whatsapp-rbac.png`), simplifikasi teks dengan ikon, & floating hover toast pada Web SPA | `@uiux-ai` & `@dev-i` | `DONE` |
| `TSK-16` | SA Spec v2.2 (Agnostic) | Penyusunan [`Design-Token-dan-Responsive-Spec.md`](../Standard/Design-Token-dan-Responsive-Spec.md) (proporsi `%`, skala font, pola toast, & timeline) serta pembaruan [`Tech-Stack-dan-Arsitektur.md`](../Tech-Stack/Tech-Stack-dan-Arsitektur.md) agar agnostik terhadap perubahan tech stack | `@sa-i` | `DONE` |
| `TSK-17` | FigCraft Polish v2.2 | Konversi tombol ke **icon-only + pure-text hover toast** pada `01`, `11..15` dan perancangan ulang **Histori Penilaian Vendor** menjadi timeline vertikal berurutan (`1 -> 2 -> 3`) dengan skor audit `100.0` | `@uiux-ai` | `DONE` |
| `TSK-18` | Anti-AI-Slop Craft v2.3 | Penerapan prinsip `Impeccable`, `UI/UX Pro Max`, & `frontend-design` (skill `anti-slop-uiux`, 3-font pairing `Plus Jakarta Sans` + `Inter` + `Cascadia Mono`, eliminasi *Skittles KPIs*, *Russian-doll boxes*, & raw enum leaks) pada seluruh mockup `01`, `11..15` (`design.audit` `100.0`) | `@uiux-ai` & `@sa-i` | `DONE` |
