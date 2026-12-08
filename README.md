# Platform Website Lelang Asset Manajemen & Barang Rosok
**AI Agentic Framework v0.9 — Software Development (Single Project, Multi User)**

Repositori ini telah diinisiasi menggunakan **Interactive Wizard v0.9** dengan supervisi Main Agent (**Antigravity**) dan Sub-Agent System Analyst (**`@sa-i`**).

---

## 1. Profil Proyek (5W1H)

| Dimensi | Deskripsi |
| :--- | :--- |
| **What** | **Website Lelang Asset Manajemen & Barang Rosok** — Platform lelang digital terpadu untuk pengelolaan pelepasan/likuidasi aset perusahaan (aset tetap, inventaris eks-operasional, kendaraan, mesin, IT) serta penjualan barang rosok/scrap (logam, kabel, kardus, sparepart bekas, limbah bernilai ekonomis) dengan mekanisme **Blind/Sealed Highest-Bid** (penawaran tertinggi disembunyikan dari seluruh bidder dan hanya dapat dibuka oleh Admin). |
| **Why** | Menstandarkan proses pelepasan aset lintas departemen agar akuntabel, mempercepat likuidasi barang rosok/idle asset, mencegah manipulasi atau kolusi harga antar pelelang melalui penyembunyian *highest bid*, serta menyediakan jejak audit (*audit trail*) end-to-end dari pengajuan departemen hingga berita acara serah terima. |
| **Who** | **1. User Internal Department:** Staf/PIC Departemen Pemilik Aset, Tim Asset Management / GA, Approver/Manajemen, dan **Admin / Panitia Lelang** (satu-satunya role yang berwenang membuka *highest bid*).<br>**2. User Calon Pelelang (Bidder):** Pelelang Eksternal (Perorangan maupun Badan Usaha/Vendor Pengepul Rosok) yang terverifikasi (KYC) untuk mengajukan penawaran harga. |
| **When** | Tahap 1: Inisiasi Framework & Penyusunan PRD + SRS/SLS per Modul -> Tahap 2: Desain ERD/UI-UX & Pengembangan Core MVP -> Tahap 3: Pengujian Keamanan Blind-Bid (UAT) & Go-Live. |
| **Where** | Web Application (Responsive Desktop & Mobile Browser), siap di-deploy pada lingkungan Cloud / Containerized (Docker). |
| **How** | Modular Specification-Driven & Agile Iterative Development dengan pengawasan **Human-In-The-Loop (HITL)**. |

---

## 2. Peta Struktur Direktori & Acuan Framework v0.9

Repositori ini mematuhi spesifikasi standar **AI Agentic Framework v0.9** (mode **Multi User** & **Single Project - Flat**):

```text
root-workspace/
├── README.md                          # Profil proyek 5W1H & aturan kerja repositori
├── AGENTS.md                          # Konsensus seluruh agen & Guardrails HITL
├── USER.md                            # Profil lokal HITL (diabaikan di .gitignore)
├── .gitignore                         # Mengabaikan USER.md, .ai.framework/, dan .agents/*
├── .gitlab-ci.yml                     # Pipeline validasi kepatuhan framework v0.9
├── .agents/                           # Konfigurasi agen lokal (diabaikan di Git pada mode Multi User)
│   ├── AGENT.md                       # Konfigurasi Main Agent (Antigravity) & Registry Sub-Agent
│   ├── SOUL.md                        # Karakter & prinsip kerja Antigravity
│   └── .rooms/                        # Ruangan divisi kerja sub-agent
│       ├── MAIN.Room/                 # Ruangan khusus Main Agent
│       └── SA.Room/                   # Divisi System Analyst (@sa-i)
│           ├── sa-i.agent.md          # Spesifikasi agen @sa-i
│           └── sa-i.agent/            # Folder kerja terisolasi (docs, skills, tools, logs)
├── .tools/                            # Perkakas global lintas agen (1 folder per aplikasi)
└── projects/                          # Wadah utama proyek (Single Project - Flat)
    ├── docs/                          # Pusat dokumentasi rekayasa perangkat lunak
    │   ├── PRD/                       # Product Requirements Document
    │   ├── SRS/                       # Software Requirements / System-Level Specification per Modul
    │   ├── ERD/                       # Entity Relationship Diagram & Kamus Data
    │   ├── UML/                       # Use Case, Activity, Sequence, & State Diagram
    │   ├── UI-UX/                     # Wireframe, Mockup, & Prototipe Antarmuka
    │   ├── Tech-Stack/                # Arsitektur teknis & keputusan teknologi
    │   ├── Test-Case/                 # Skenario pengujian fungsional & keamanan blind-bid
    │   ├── Task-Board/                # Backlog & pembagian tugas pengembangan
    │   ├── WI/                        # Work Instructions / SOP penggunaan sistem
    │   ├── Proposal/                  # Dokumen proposal proyek
    │   ├── Instruction/               # Standar pengkodean (frontend, backend, database)
    │   ├── Standard/                  # Standar kepatuhan & keamanan
    │   └── Draft/                     # Dokumen draf sementara
    ├── src/                           # Source code aplikasi
    └── test/                          # Automated tests (unit, integration, security)
```

---

## 3. Aturan Umum & Guardrails Framework
1. **Routing Prompt:** Setiap instruksi tanpa `@mention` dikelola langsung oleh **Antigravity** (Main Agent). Gunakan `@sa-i` untuk memanggil fokus analisis spesifikasi sistem.
2. **Git Commit Protection (HITL):** Tidak ada agen yang diizinkan melakukan `git commit` atau `git push` tanpa perintah dan persetujuan eksplisit dari User.
3. **Boundary Rule:** Dilarang menaruh skrip eksperimen atau perkakas internal agen di dalam `projects/`. Gunakan `.tools/` atau `.agents/.rooms/<ROOM>/<agent>.agent/tools/`.
