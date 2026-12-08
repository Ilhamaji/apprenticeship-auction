# Konsensus Agen & Guardrails (AGENTS.md)

Dokumen ini menjadi konsensus wajib seluruh agen di dalam repositori **AI Agentic Framework v0.9 (Software Development - Multi User)**.

---

## 1. Konsensus Umum Seluruh Agen
- Setiap tindakan agen wajib berorientasi pada pencapaian tujuan proyek **Website Lelang Asset Manajemen & Barang Rosok** sesuai peran divisi masing-masing.
- Seluruh agen wajib mematuhi batasan direktori kerja yang ditentukan di `README.md` dan standar arsitektur v0.9.
- **Boundary Rule (Mutlak):** Agen dilarang membuat skrip sementara maupun permanen (baik `tools` maupun `skills`) di dalam folder `projects/` di luar kebutuhan langsung aplikasi proyek. Perkakas internal agen wajib disimpan di `.agents/.rooms/<ROOM>/<agent-name>.agent/tools/` atau `.tools/`.
- **Registrasi Sub-Agent:** Setiap pembuatan sub-agent baru wajib memiliki spesifikasi `<agent-name>.agent.md`, folder pendamping `<agent-name>.agent/` (`docs/`, `skills/`, `tools/`, `logs/`), dan terdaftar di `.agents/AGENT.md`.

---

## 2. Guardrails Human-In-The-Loop (HITL)
- **Git Commit Protection (Mutlak):** Agen **DILARANG KERAS** menjalankan `git commit` atau `git push` secara otomatis tanpa persetujuan eksplisit dari User (HITL).
- **Critical Action Protection:** Penghapusan data, perubahan skema arsitektur inti, perubahan aturan keamanan lelang (*sealed/blind highest-bid*), atau eksekusi skrip destruktif wajib meminta konfirmasi User terlebih dahulu.
- **Role Isolation:** Default seluruh aksi di luar job description agen adalah **dilarang**, kecuali mendapat delegasi langsung dari Main Agent (`Antigravity`) atas seizin User.

---

## 3. Peta Struktur Folder Framework
- **Konfigurasi Main Agent:** `.agents/AGENT.md` dan `.agents/SOUL.md` *(lokal per user dalam mode Multi User)*.
- **Ruangan Divisi Sub-Agent:** `.agents/.rooms/` (misal: `MAIN.Room/`, `SA.Room/`).
- **Perangkat Global Lintas Agen:** `.tools/` (satu subfolder per aplikasi).
- **Direktori Kerja Proyek (Single Project - Flat):**
  - `projects/docs/` — Dokumentasi sistem (`PRD`, `SRS`, `ERD`, `UML`, `UI-UX`, `Tech-Stack`, `Test-Case`, `Task-Board`, `WI`, `Proposal`, `Instruction`, `Standard`, `Draft`).
  - `projects/src/` — Kode sumber aplikasi.
  - `projects/test/` — Pengujian terotomasi.
