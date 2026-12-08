'use strict';

/**
 * Taksonomi Lengkap Objek Lelang (MOD-02):
 * 1. Asset Manajemen (MANAGED_ASSET)
 * 2. Barang Rosok / Scrap (SCRAP_ROSOK)
 */
const ITEM_TAXONOMY = {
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
  findSubCategory
};
