import importedVariants from "./variants.imported.json";
import { peugeotVariants } from "./peugeot";
import { renaultVariants } from "./renault";
import { volkswagenVariants } from "./volkswagen";
import { fiatVariants } from "./fiat";
import { bmwVariants } from "./bmw";
import { opelVariants } from "./opel";
import { citroenVariants } from "./citroen";
import { hyundaiVariants } from "./hyundai";
import { hyundai2021Variants } from "./hyundai-2021";
import { cupraVariants } from "./cupra";
import { nissanVariants } from "./nissan";

export type VehicleVariant = {
  year: number;
  brand: string;
  model: string;
  engine: string;
  fuelType: string;
  transmission: string;
  version: string;
  trim: string;
  factoryEquipment: string[];
  sourceUrl: string;
  generation?: string;
  yearFrom?: number;
  yearTo?: number;
  bodyType?: string;
  displacementCc?: number;
  powerHp?: number;
  motorPowerKw?: number;
  driveType?: string;
  verified?: boolean;
  verifiedLevel?: "official" | "trusted" | "unverified";
  lastUpdated?: string;
  sourceUrls?: string[];
  market?: "TR";
  sourceDocument?: string;
  verifiedAt?: string;
  verificationStatus?: "verified" | "needs_review" | "unverified";
};

// Source-backed examples only. This is not a complete Turkish vehicle catalog.
const sourceUrl = "https://www.toyota.com.tr/content/dam/toyota/nmsc/turkey/cars/e-brosur/corolla/TOYOTA_YeniCorolla_Teknik_Ozellikler_2024.pdf";
const corolla2026Source = "https://www.toyota.com.tr/content/dam/toyota/nmsc/turkey/cars/e-brosur/corolla/Corolla-Teknik-ve-Donanim-Ozellikleri-01-2026.pdf";
const petrolTrims = ["Vision Plus", "Dream", "Dream X-Pack", "Flame X-Pack", "Passion X-Pack"];
const focus2021Source = "https://www.ford.com.tr/getmedia/625ffaeb-98d7-466f-8f27-904488e636f2/focus-teknikfoy-kasim-2020-3.pdf.aspx?ext=.pdf";
const focus2021 = [
  { engine: "1.5 Ti-VCT 123 PS", fuelType: "Benzin", transmission: "6 ileri Otomatik" },
  { engine: "1.5 EcoBlue 120 PS", fuelType: "Dizel", transmission: "8 ileri Otomatik" },
];
const hybridTrims = ["Hybrid Dream", "Hybrid Dream X-Pack", "Hybrid Flame X-Pack", "Hybrid Passion X-Pack"];
const qashqai2019Source = "https://www.nissan.com.tr/content/dam/Nissan/turkey/brochures/Nissan-Qashqai-Brosuru-Haziran-2019.pdf";
const qashqai2019 = [
  { engine: "1.3 DIG-T 160 PS", fuelType: "Benzin", transmission: "6 ileri Manuel", trims: ["Visia", "Tekna", "Sky Pack"] },
  { engine: "1.3 DIG-T 160 PS", fuelType: "Benzin", transmission: "7 ileri DCT", trims: ["Visia", "Tekna", "Sky Pack", "Platinum Premium"] },
  { engine: "1.5 dCi 115 PS", fuelType: "Dizel", transmission: "6 ileri Manuel", trims: ["Visia", "Tekna", "Sky Pack"] },
  { engine: "1.5 dCi 115 PS", fuelType: "Dizel", transmission: "7 ileri DCT", trims: ["Visia", "Tekna", "Sky Pack", "Platinum Premium Pack"] },
];
const clio2020Source = "https://www.oyak-renault.com/wp-content/uploads/2020/06/OYAK-Grup-Sirketleri-Otomobil-Kampanyasi-Fiyat-Listesi-2020.pdf";
const clio2020 = [
  { trim: "Joy", engine: "1.0 SCe 72 bg", fuelType: "Benzin", transmission: "5 ileri Manuel" },
  { trim: "Joy", engine: "1.0 TCe 100 bg", fuelType: "Benzin", transmission: "X-Tronic" },
  { trim: "Joy", engine: "1.5 Blue dCi 85 bg", fuelType: "Dizel", transmission: "Manuel" },
  { trim: "Touch", engine: "1.0 TCe 100 bg", fuelType: "Benzin", transmission: "5 ileri Manuel" },
  { trim: "Touch", engine: "1.0 TCe 100 bg", fuelType: "Benzin", transmission: "X-Tronic" },
  { trim: "Touch", engine: "1.3 TCe 130 bg", fuelType: "Benzin", transmission: "EDC" },
  { trim: "Touch", engine: "1.5 Blue dCi 115 bg", fuelType: "Dizel", transmission: "Manuel" },
  { trim: "Icon", engine: "1.0 TCe 100 bg", fuelType: "Benzin", transmission: "5 ileri Manuel" },
  { trim: "Icon", engine: "1.0 TCe 100 bg", fuelType: "Benzin", transmission: "X-Tronic" },
  { trim: "Icon", engine: "1.3 TCe 130 bg", fuelType: "Benzin", transmission: "EDC" },
  { trim: "Icon", engine: "1.5 Blue dCi 115 bg", fuelType: "Dizel", transmission: "Manuel" },
];

const curatedVariants: VehicleVariant[] = [
  ...focus2021.flatMap((option) => ["Trend X", "Titanium"].map((trim) => ({
    ...option, year: 2021, brand: "Ford", model: "Focus", generation: "Focus IV",
    version: `${option.engine} · ${option.transmission}`, trim, factoryEquipment: [], sourceUrl: focus2021Source,
  }))),
  ...["Vision Plus", "Dream X-Pack", "Passion X-Pack"].map((trim) => ({ year: 2026, brand: "Toyota", model: "Corolla", engine: "1.5 L", fuelType: "Benzin", transmission: "Multidrive S", version: "1.5L Benzinli Multidrive S", trim, factoryEquipment: [], sourceUrl: corolla2026Source })),
  ...petrolTrims.map((trim) => ({ year: 2024, brand: "Toyota", model: "Corolla", engine: "1.5 L", fuelType: "Benzin", transmission: "Multidrive S", version: "1.5L Benzinli Multidrive S", trim, factoryEquipment: [], sourceUrl })),
  ...hybridTrims.map((trim) => ({ year: 2024, brand: "Toyota", model: "Corolla", engine: "1.8 L", fuelType: "Hibrit", transmission: "e-CVT", version: "1.8L Hybrid e-CVT", trim, factoryEquipment: [], sourceUrl })),
  ...qashqai2019.flatMap(({ engine, fuelType, transmission, trims }) => trims.map((trim) => ({ year: 2019, brand: "Nissan", model: "Qashqai", engine, fuelType, transmission, version: `${engine} · ${transmission}`, trim, factoryEquipment: [], sourceUrl: qashqai2019Source }))),
  ...clio2020.map(({ engine, fuelType, transmission, trim }) => ({ year: 2020, brand: "Renault", model: "Clio", engine, fuelType, transmission, version: `${engine} · ${transmission}`, trim, factoryEquipment: [], sourceUrl: clio2020Source })),
];

const curatedWithGeneration = curatedVariants.map((variant): VehicleVariant => ({
  ...variant,
  generation: variant.generation ?? (variant.brand === "Renault" ? "Clio V" : variant.brand === "Nissan" ? "Qashqai J11" : "Corolla E210"),
  yearFrom: variant.year,
  yearTo: variant.year,
  sourceUrls: [variant.sourceUrl],
  verified: true,
  verifiedLevel: "official",
  lastUpdated: "2026-09-21",
}));

export const verifiedVariants: VehicleVariant[] = [...new Map([...curatedWithGeneration, ...peugeotVariants, ...renaultVariants, ...volkswagenVariants, ...fiatVariants, ...bmwVariants, ...opelVariants, ...citroenVariants, ...hyundaiVariants, ...hyundai2021Variants, ...cupraVariants, ...nissanVariants, ...(importedVariants as VehicleVariant[])].filter((variant) => variant.verifiedLevel === "official" || variant.verifiedLevel === "trusted").map((variant) => [[variant.year, variant.brand, variant.model, variant.generation, variant.engine, variant.fuelType, variant.transmission, variant.version, variant.trim].join("|"), variant])).values()];
