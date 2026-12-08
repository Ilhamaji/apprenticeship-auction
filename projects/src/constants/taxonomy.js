'use strict';

/**
 * Taksonomi Lengkap Objek Lelang (MOD-02 v2.0):
 * 1. Write-Off Deadstock 2026 (WRITE_OFF_DEADSTOCK) — Prioritas Terdekat
 * 2. Asset Manajemen (MANAGED_ASSET)
 * 3. Barang Rosok / Scrap (SCRAP_ROSOK)
 */
const ITEM_TAXONOMY = {
  WRITE_OFF_DEADSTOCK: {
    code: 'WRITE_OFF_DEADSTOCK',
    label: 'Write-Off Deadstock 2026 (Prioritas)',
    subCategories: [
      {
        code: 'WDS-BOOK',
        label: 'Deadstock Buku (Write-Off by Kg)',
        examples: 'Buku pelajaran, buku referensi, majalah, arsip cetak (dimensi x halaman x spek kertas)',
        defaultUom: 'KG',
        requiresDataWipe: false,
        requiresB3License: false,
        requiresBookWeightCalc: true,
        requiredAttributes: [
          'dimensi_cm',
          'jumlah_halaman',
          'spek_kertas_gsm',
          'jumlah_stok_eks',
          'berat_estimasi_kg',
          'csr_allocation'
        ]
      },
      {
        code: 'WDS-NONBOOK',
        label: 'Deadstock Non-Buku (ATK, Merchandise, Produk Jadi)',
        examples: 'ATK kemasan, tas/merchandise, mainan edukasi, kemasan produk tidak bergerak',
        defaultUom: 'LOT',
        requiresDataWipe: false,
        requiresB3License: false,
        requiresBookWeightCalc: false,
        requiredAttributes: [
          'jenis_produk',
          'jumlah_stok_riil',
          'kondisi_kemasan',
          'csr_allocation'
        ]
      }
    ]
  },
  MANAGED_ASSET: {
    code: 'MANAGED_ASSET',
    label: 'Asset Manajemen (Aset Tetap & Inventaris)',
    subCategories: [
      {
        code: 'AST-VEH',
        label: 'Kendaraan & Alat Berat Operasional',
        examples: 'Mobil dinas/operasional, motor, truk, pickup, forklift, alat berat',
        defaultUom: 'UNIT',
        requiresDataWipe: false,
        requiresB3License: false,
        requiredAttributes: ['nopol', 'tahun', 'odometer_km', 'status_surat_bpkb_stnk']
      },
      {
        code: 'AST-IT',
        label: 'Perangkat TI, Server & Elektronik Kantor',
        examples: 'Laptop, PC, Workstation, Server, Switch/Router, Printer, Proyektor, Tablet',
        defaultUom: 'LOT',
        requiresDataWipe: true,
        requiresB3License: false,
        requiredAttributes: ['spesifikasi_utama', 'serial_number_summary', 'sertifikat_data_wipe']
      },
      {
        code: 'AST-MCH',
        label: 'Mesin Produksi, Utilitas & Peralatan Teknik',
        examples: 'Genset, kompresor, mesin pabrik, chiller/AC sentral, trafo/panel, las',
        defaultUom: 'UNIT',
        requiresDataWipe: false,
        requiresB3License: false,
        requiredAttributes: ['kapasitas_daya', 'tahun_perolehan', 'kewajiban_bongkar_mandiri']
      },
      {
        code: 'AST-FUR',
        label: 'Furnitur, Rak Gudang & Fasilitas Kantor',
        examples: 'Meja/kursi kantor, brankas, lemari arsip, heavy-duty pallet rack, partisi',
        defaultUom: 'LOT',
        requiresDataWipe: false,
        requiresB3License: false,
        requiredAttributes: ['jumlah_unit_dalam_paket', 'material_utama', 'lokasi_gedung']
      },
      {
        code: 'AST-OBS',
        label: 'Dead-Stock / Sparepart Obsolete Layak Pakai',
        examples: 'Suku cadang baru eks-mesin lama, material sisa proyek utuh',
        defaultUom: 'LOT',
        requiresDataWipe: false,
        requiresB3License: false,
        requiredAttributes: ['daftar_sku', 'kondisi_kemasan']
      }
    ]
  },
  SCRAP_ROSOK: {
    code: 'SCRAP_ROSOK',
    label: 'Barang Rosok (Scrap & Waste Bernilai Ekonomis)',
    subCategories: [
      {
        code: 'SCR-FER',
        label: 'Rosok Logam Ferrous (Besi & Baja)',
        examples: 'Potongan besi WF/pipa, plat baja tua, rangka mesin rongsok, gram bubut besi',
        defaultUom: 'KG',
        requiresDataWipe: false,
        requiresB3License: false,
        requiredAttributes: ['estimasi_berat_kg', 'metode_timbang', 'tingkat_karat_campuran']
      },
      {
        code: 'SCR-NFR',
        label: 'Rosok Logam Non-Ferrous (Tembaga/Aluminium/Kuningan)',
        examples: 'Kabel tembaga bekas/kupasan, aluminium, kuningan, stainless steel, radiator',
        defaultUom: 'KG',
        requiresDataWipe: false,
        requiresB3License: false,
        requiredAttributes: ['jenis_logam', 'kemurnian_kupasan', 'estimasi_berat_kg']
      },
      {
        code: 'SCR-EWASTE',
        label: 'E-Waste / Rosok Elektronik & Elektrikal Rusak Total',
        examples: 'Bangkai CPU/monitor hancur, tumpukan PCB/motherboard mati, dinamo terbakar',
        defaultUom: 'LOT',
        requiresDataWipe: false,
        requiresB3License: false,
        requiredAttributes: ['komposisi_ewaste', 'estimasi_berat_kg']
      },
      {
        code: 'SCR-NONMTL',
        label: 'Rosok Non-Logam & Kemasan Industri',
        examples: 'Kardus/kertas cacah, palet kayu/plastik patah, drum bekas non-B3, ban bekas',
        defaultUom: 'KG',
        requiresDataWipe: false,
        requiresB3License: false,
        requiredAttributes: ['jenis_material', 'kondisi_kering_bersih']
      },
      {
        code: 'SCR-B3',
        label: 'Barang Rosok / Limbah B3 Berizin (Aki & Oli Bekas)',
        examples: 'Aki bekas kendaraan/forklift, oli pelumas bekas, limbah elektronik/kimia B3',
        defaultUom: 'KG',
        requiresDataWipe: false,
        requiresB3License: true,
        requiredAttributes: ['kode_limbah_b3', 'jenis_izin_klhk_wajib', 'kemasan_penyimpanan']
      },
      {
        code: 'SCR-MIX',
        label: 'Paket Borongan Rosok Campuran Gudang (Clearance Lot)',
        examples: 'Pembersihan satu area gudang barang rusak campuran (As-Is Where-Is)',
        defaultUom: 'LOT',
        requiresDataWipe: false,
        requiresB3License: false,
        requiredAttributes: ['luas_atau_volume_tumpukan', 'batas_hari_angkut_bersih']
      }
    ]
  }
};

const LOA_TIERS = {
  MANAGER: { role: 'LOA_MANAGER', label: 'Manager', maxLimitIdr: 50000000 },
  GM: { role: 'LOA_GM', label: 'General Manager (GM)', maxLimitIdr: 250000000 },
  DIRECTOR: { role: 'LOA_DIRECTOR', label: 'Direksi / MD', maxLimitIdr: Number.POSITIVE_INFINITY }
};

/**
 * Kalkulasi berat buku Write-Off Deadstock dalam satuan KG berdasarkan dimensi ukuran,
 * jumlah halaman, spek kertas (GSM), dan jumlah stock riil (stok minus otomatis dinolkan).
 */
function calculateBookWeightKg({
  lengthCm,
  widthCm,
  pages,
  paperGsm,
  coverGsm = 260,
  stockQty
}) {
  const len = Number(lengthCm);
  const wid = Number(widthCm);
  const pg = Number(pages);
  const gsm = Number(paperGsm);
  const covGsm = Number(coverGsm || 260);
  const rawStock = Number(stockQty);

  if (!Number.isFinite(len) || len <= 0 || !Number.isFinite(wid) || wid <= 0) {
    throw new Error('Dimensi panjang dan lebar buku (cm) harus lebih dari 0.');
  }
  if (!Number.isFinite(pg) || pg <= 0 || !Number.isFinite(gsm) || gsm <= 0) {
    throw new Error('Jumlah halaman dan gramatur kertas (GSM) harus lebih dari 0.');
  }

  const realStock = Number.isFinite(rawStock) && rawStock > 0 ? Math.trunc(rawStock) : 0;
  const areaM2 = (len / 100) * (wid / 100);
  const interiorGrams = areaM2 * (pg / 2) * gsm;
  const coverGrams = areaM2 * 2 * covGsm;
  const perBookKg = Number(((interiorGrams + coverGrams) / 1000).toFixed(4));
  const totalWeightKg = Number((perBookKg * realStock).toFixed(2));

  return {
    length_cm: len,
    width_cm: wid,
    pages: Math.trunc(pg),
    paper_gsm: gsm,
    cover_gsm: covGsm,
    raw_stock_qty: Number.isFinite(rawStock) ? rawStock : 0,
    real_stock_qty: realStock,
    stock_minus_zeroed: Number.isFinite(rawStock) && rawStock < 0,
    per_book_kg: perBookKg,
    total_weight_kg: totalWeightKg
  };
}

function findSubCategory(subCategoryCode) {
  for (const group of Object.values(ITEM_TAXONOMY)) {
    const found = group.subCategories.find((s) => s.code === subCategoryCode);
    if (found) {
      return { ...found, itemClass: group.code, itemClassLabel: group.label };
    }
  }
  return null;
}

module.exports = {
  ITEM_TAXONOMY,
  LOA_TIERS,
  calculateBookWeightKg,
  findSubCategory
};
