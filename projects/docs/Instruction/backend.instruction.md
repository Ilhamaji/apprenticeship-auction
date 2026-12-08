# Standar Instruksi Backend (`backend.instruction.md`)

## 1. Keamanan Mekanisme Blind / Sealed Highest-Bid (Prioritas Kritis)
- **Zero-Leak API Payload:** Endpoint detail lelang dan daftar bid untuk role `BIDDER` maupun `INTERNAL_DEPT` **DILARANG KERAS** mengembalikan field `highest_bid_amount`, `leading_bidder_id`, atau daftar nominal bid peserta lain di response JSON, WebSocket, maupun GraphQL.
- **Strict RBAC & Bid-Opening Gate:**
  - Hanya pengguna dengan role `AUCTION_ADMIN` (Admin / Panitia Lelang berwenang) yang dapat memanggil endpoint pembukaan/inspeksi bid tertinggi (`POST /api/v1/admin/auctions/{id}/open-bids` atau `GET /api/v1/admin/auctions/{id}/ranked-bids`).
  - Setiap aksi pembukaan bid tertinggi oleh Admin **wajib** mencatat jejak audit (*immutable audit log*) berisi `admin_user_id`, `timestamp`, `ip_address`, `auction_id`, dan alasan/tahap pembukaan.
- **Enkripsi / Proteksi Nilai Bid:** Nominal bid disarankan disimpan terenkripsi (*application-level encryption* / *sealed payload*) atau diisolasi pada tabel terbatas sehingga query katalog standar tidak pernah mengekspos kolom nilai bid.

## 2. Konkurensi & Integritas Transaksi
- Gunakan transaksi database atomik dan validasi timestamp server ketat saat menerima bid (`server_received_at <= auction_end_at`).
- Tolak seluruh penawaran dari bidder yang belum lulus verifikasi KYC atau belum memenuhi syarat uang jaminan (*earnest money/deposit*) pada sesi lelang yang mewajibkannya.
