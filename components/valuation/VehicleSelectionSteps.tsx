"use client";

import { useEffect, useId, useState } from "react";
import type { FormEvent } from "react";
import { Check, ChevronRight, Search, CarFront } from "lucide-react";
import { BrandSelect } from "./BrandSelect";
import { ModelSelect } from "./ModelSelect";
import { selectedVariant, variantsFor, type VehicleSelection } from "@/services/vehicleCatalogService";
import { getPackageSuggestions } from "@/services/vehiclePackageService";
import type { VehicleVariant } from "@/data/vehicle-catalog/variants";
import { transmissionMatches } from "@/services/vehicleOptionNormalization";

type TechnicalVariant = {
  id: number;
  engine: string;
  fuelType: string;
  transmission: string;
  powerHp?: number;
  generation?: string;
};
type OtoApiResult = { variants: TechnicalVariant[]; source: "otoapi" | "disabled"; message?: string; packageDataVerified?: false; retryAfter?: number };
const OTOAPI_CLIENT_CACHE_MS = 5 * 60 * 1000;
const otoApiClientCache = new Map<string, { promise: Promise<OtoApiResult>; expiresAt: number }>();

type Props = {
  phase: number;
  selection: Partial<VehicleSelection>;
  color: string;
  onColor: (color: string) => void;
  onSelect: (field: keyof VehicleSelection, value: string | number) => void;
  onVariant: (variant: VehicleVariant) => void;
  onFallbackVersion: (transmission: string, trim: string) => void;
  onChangePhase: (phase: number) => void;
};

const swatches: Record<string, string> = {
  Siyah: "#17191d", Beyaz: "#fafafa", Gri: "#858991", Gümüş: "#c8cbd0", Füme: "#5c6168",
  Lacivert: "#162c51", Mavi: "#3172ad", Kırmızı: "#b32c38", Bordo: "#653043", Turuncu: "#d27a32",
  Sarı: "#e2ba43", Yeşil: "#39765b", Bej: "#c4ad88", Kahverengi: "#66503e", Şampanya: "#c0aa83",
  Altın: "#c6a15b", Mor: "#72527b", Diğer: "#e9e9e9",
};
const labels = ["Model Yılı", "Marka", "Model", "Vites Tipi", "Yakıt Tipi", "Motor ve Donanım", "Renk"];
const titles = ["Aracınızın model yılı nedir?", "Hangi marka aracı satıyorsunuz?", "Aracınızın modelini seçin", "Vites tipini seçin", "Yakıt tipini seçin", "Motor ve donanım paketini seçin", "Aracınızın rengi"];
const searchLabels = ["Yıla göre ara", "Markaya göre ara", "Modele göre ara", "", "", "Motor ve versiyonda ara", ""];

export function versionLabel(variant: VehicleVariant): string {
  const commercial = variant.version && variant.version !== `${variant.engine} · ${variant.transmission}` ? variant.version : "";
  return commercial ? (commercial.includes(variant.trim) ? commercial : `${commercial} · ${variant.trim}`) : [variant.engine, variant.trim, variant.transmission, variant.bodyType && !["Sedan", "Hatchback"].includes(variant.bodyType) ? variant.bodyType : ""].filter(Boolean).join(" · ");
}

export function VehicleSelectionSteps({ phase, selection, color, onColor, onSelect, onVariant, onFallbackVersion, onChangePhase }: Props) {
  const [query, setQuery] = useState("");

  // ── CSV catalog options (fetched from /api/catalog-options when no verified variants) ──
  const [csvTransmissions, setCsvTransmissions] = useState<string[]>([]);
  const [csvFuels, setCsvFuels] = useState<string[]>([]);
  const [csvEngines, setCsvEngines] = useState<string[]>([]);
  const [technicalVariants, setTechnicalVariants] = useState<TechnicalVariant[]>([]);
  const [otoApiLoading, setOtoApiLoading] = useState(false);

  const variants = variantsFor(selection.year ?? 0, selection.brand ?? "", selection.model ?? "");
  const hasVerified = variants.length > 0;

  // OtoAPI is queried once per year/brand/model and only when the verified TR catalog has no match.
  // Its records are technical variants, never asserted to be commercial trim packages.
  useEffect(() => {
    if (hasVerified || !selection.year || !selection.brand || !selection.model) {
      return;
    }
    let active = true;
    const key = `${selection.year}|${selection.brand}|${selection.model}`;
    const params = new URLSearchParams({ year: String(selection.year), brand: selection.brand, model: selection.model });
    const cached = otoApiClientCache.get(key);
    let pending: Promise<OtoApiResult>;
    if (cached && cached.expiresAt > Date.now()) {
      pending = cached.promise;
    } else {
      pending = fetch(`/api/otoapi-variants?${params}`).then(async (response) => {
        const result = await response.json() as OtoApiResult;
        if (!response.ok && response.status !== 429) throw new Error(result.message || "Harici teknik katalog yüklenemedi.");
        if (response.status === 429) {
          const cooldownMs = (result.retryAfter ?? 15 * 60) * 1000;
          const entry = otoApiClientCache.get(key);
          if (entry) entry.expiresAt = Date.now() + cooldownMs;
        }
        return result;
      });
      otoApiClientCache.set(key, { promise: pending, expiresAt: Date.now() + OTOAPI_CLIENT_CACHE_MS });
    }
    queueMicrotask(() => { if (active) setOtoApiLoading(true); });
    pending.then((result) => {
      if (!active) return;
      setTechnicalVariants(result.variants);
    }).catch(() => {
      otoApiClientCache.delete(key);
      if (!active) return;
      setTechnicalVariants([]);
    }).finally(() => { if (active) setOtoApiLoading(false); });
    return () => { active = false; };
  }, [hasVerified, selection.brand, selection.model, selection.year]);

  // Fetch CSV transmissions when brand/model/year change and no verified variants
  useEffect(() => {
    if (hasVerified || !selection.brand || !selection.model) return;
    const params = new URLSearchParams({ brand: selection.brand, model: selection.model, field: "transmission" });
    if (selection.year) params.set("year", String(selection.year));
    fetch(`/api/catalog-options?${params}`).then((r) => r.json()).then((data) => setCsvTransmissions(data as string[])).catch(() => setCsvTransmissions([]));
  }, [hasVerified, selection.brand, selection.model, selection.year]);

  // Fetch CSV fuel types when transmission changes
  useEffect(() => {
    if (hasVerified || !selection.brand || !selection.model) return;
    const params = new URLSearchParams({ brand: selection.brand, model: selection.model, field: "fuelType" });
    if (selection.year) params.set("year", String(selection.year));
    if (selection.transmission) params.set("transmission", selection.transmission);
    fetch(`/api/catalog-options?${params}`).then((r) => r.json()).then((data) => setCsvFuels(data as string[])).catch(() => setCsvFuels([]));
  }, [hasVerified, selection.brand, selection.model, selection.year, selection.transmission]);

  // Fetch CSV engines when fuelType or transmission changes
  useEffect(() => {
    if (hasVerified || !selection.brand || !selection.model) return;
    const params = new URLSearchParams({ brand: selection.brand, model: selection.model, field: "engine" });
    if (selection.year) params.set("year", String(selection.year));
    if (selection.fuelType) params.set("fuelType", selection.fuelType);
    if (selection.transmission) params.set("transmission", selection.transmission);
    fetch(`/api/catalog-options?${params}`).then((r) => r.json()).then((data) => setCsvEngines(data as string[])).catch(() => setCsvEngines([]));
  }, [hasVerified, selection.brand, selection.model, selection.year, selection.fuelType, selection.transmission]);

  // ── Cascading options ──────────────────────────────────────────────────────
  const remoteTransmissions = [...new Set(technicalVariants.map((item) => item.transmission).filter((item) => item !== "Belirtilmemiş"))];
  const transmissions = hasVerified
    ? [...new Set(variants.map((item) => item.transmission))]
    : [...new Set([...csvTransmissions, ...remoteTransmissions])].length
      ? [...new Set([...csvTransmissions, ...remoteTransmissions])]
      : ["Otomatik", "Manuel", "Yarı otomatik"];

  const byTransmission = variants.filter((item) => item.transmission === selection.transmission);

  const remoteByTransmission = technicalVariants.filter((item) => transmissionMatches(item.transmission, selection.transmission));
  const remoteFuels = [...new Set(remoteByTransmission.map((item) => item.fuelType).filter((item) => item !== "Belirtilmemiş"))];
  const fuels = hasVerified
    ? [...new Set(byTransmission.map((item) => item.fuelType))]
    : [...new Set([...csvFuels, ...remoteFuels])].length
      ? [...new Set([...csvFuels, ...remoteFuels])]
      : ["Benzin", "Dizel", "Hibrit", "Elektrik", "LPG"];

  const byFuel = byTransmission.filter((item) => item.fuelType === selection.fuelType);

  const remoteEngines = technicalVariants
    .filter((item) => transmissionMatches(item.transmission, selection.transmission) && item.fuelType === selection.fuelType)
    .map((item) => item.engine);
  const engines = hasVerified
    ? [...new Set(byFuel.map((item) => item.engine))]
    : [...new Set([...csvEngines, ...remoteEngines])];
  const matches = (text: string) => text.toLocaleLowerCase("tr-TR").includes(query.trim().toLocaleLowerCase("tr-TR"));
  const versions = byFuel.filter((item) => (!selection.engine || item.engine === selection.engine) && matches(versionLabel(item)));
  const packages = getPackageSuggestions(selection.brand ?? "", selection.model ?? "");
  const verifiedCatalogPriorityBrand = ["Volkswagen", "Renault", "Fiat"].includes(selection.brand ?? "");
  // Hibrit filtresi: pakette "hybrid" geçiyorsa yalnızca hibrit yakıt seçiminde göster.
  // Türkçe "Hibrit" / "Mild Hibrit" / "Plug-in Hibrit" kontrolü yapıyoruz.
  const fuelIsHybrid = /hibrit/i.test(selection.fuelType ?? "");
  const filteredPackages = packages
    .filter((item) => {
      const itemIsHybrid = /hybrid/i.test(item);
      // Eğer listede hiç hybrid paketi yoksa filtreleme yapma
      if (!packages.some((p) => /hybrid/i.test(p))) return true;
      // Hibrit yakıt seçildiyse hibrit paketleri göster, diğerleri gizle
      return itemIsHybrid === fuelIsHybrid;
    })
    .filter(matches);
  // Verified versiyonlar: byFuel'de engine eşleşmesi varsa
  const showVerifiedVersions = versions.length > 0;
  // Paket önerileri: verified yoksa veya engine seçildi ama verified match bulunamadıysa
  const showPackageSuggestions = !verifiedCatalogPriorityBrand && !showVerifiedVersions && filteredPackages.length > 0;
  const matched = selectedVariant(selection);
  const motorAndTrim = selection.engine && selection.trim
    ? `${selection.engine} · ${matched ? versionLabel(matched) : selection.trim}`
    : selection.engine;
  const answers = [selection.year, selection.brand, selection.model, selection.transmission, selection.fuelType, motorAndTrim, color];
  const years = Array.from({ length: new Date().getFullYear() + 2 - 1985 }, (_, index) => new Date().getFullYear() + 1 - index).filter((year) => matches(String(year)));

  return (
    <div className="vehicle-selection vehicle-selection--layout">
      <div className="vehicle-selection__main">
        <nav className="selection-trail" aria-label="Araç bilgisi alt adımları">
          {labels.map((label, index) => <button type="button" key={label} disabled={index > phase || !answers[index]} aria-current={index === phase ? "step" : undefined} onClick={() => onChangePhase(index)}><span>{index + 1}</span>{label}</button>)}
        </nav>
        <div className="selection-heading">
          <span className="vehicle-eyebrow">{labels[phase]}</span>
          <h3 tabIndex={-1} data-selection-heading>{titles[phase]}</h3>
          <p>Seçiminizle bir sonraki adıma geçebilirsiniz.</p>
        </div>
        {(phase === 0 || (phase === 5 && engines.length > 0)) && (
          <label className="selection-search">
            <Search size={18} aria-hidden="true" />
            <input aria-label={searchLabels[phase]} type="search" value={query} onChange={(event) => setQuery(event.target.value)} placeholder={searchLabels[phase]} />
          </label>
        )}
        {phase === 0 && <div className="selection-years">{years.map((year) => <Choice key={year} label={String(year)} selected={selection.year === year} onClick={() => onSelect("year", year)} />)}{!years.length && <p>Bu yıl bulunamadı. 1985–{new Date().getFullYear() + 1} arasında arayın.</p>}</div>}
        {phase === 1 && <BrandSelect value={selection.brand ?? ""} onChange={(value) => onSelect("brand", value)} />}
        {phase === 2 && <ModelSelect grid brand={selection.brand ?? ""} value={selection.model ?? ""} onChange={(value) => onSelect("model", value)} />}
        {phase === 1 && <ManualEntry label="Marka" placeholder="Örn. Renault" onSave={(value) => onSelect("brand", value)} />}
        {phase === 2 && <ManualEntry label="Model" placeholder="Örn. Clio" onSave={(value) => onSelect("model", value)} />}
        {(phase === 3 || phase === 4) && (
          <>
            {otoApiLoading && <p className="selection-notice" role="status">Harici teknik araç bilgileri yükleniyor…</p>}
            <div className="vehicle-selection__cards">{(phase === 3 ? transmissions : fuels).map((value) => <Choice key={value} label={value} selected={(phase === 3 ? selection.transmission : selection.fuelType) === value} onClick={() => onSelect(phase === 3 ? "transmission" : "fuelType", value)} />)}</div>
            <ManualEntry key={phase} label={phase === 3 ? "Vites tipi" : "Yakıt tipi"} placeholder={phase === 3 ? "Örn. Otomatik" : "Örn. Benzin"} onSave={(value) => onSelect(phase === 3 ? "transmission" : "fuelType", value)} />
          </>
        )}
        {phase === 5 && (
          <>
            <p className="selection-source">Motoru ve donanım paketini listeden seçin veya ayrı ayrı yazın.</p>
            {otoApiLoading && <p className="selection-notice" role="status">Harici teknik araç bilgileri yükleniyor…</p>}
            {!hasVerified && technicalVariants.length > 0 && <p className="selection-notice"><Check size={14} /> OtoAPI teknik varyantları gösteriliyor. Bunlar Türkiye donanım paketi olarak doğrulanmış değildir.</p>}
            <div className="vehicle-selection__cards">{engines.filter(matches).map((value) => <Choice key={value} label={value} selected={selection.engine === value} onClick={() => onSelect("engine", value)} />)}</div>
            {engines.length > 0 && !engines.filter(matches).length && <p className="vehicle-selection__empty">Arama ile eşleşen motor bulunamadı. Aramayı temizleyin.</p>}
            {selection.transmission && (
              <ManualMotorAndTrim
                key={selection.engine}
                engine={selection.engine}
                trim={selection.trim}
                openByDefault={!engines.length || (!!selection.engine && !showVerifiedVersions)}
                onSave={(engine, trim) => {
                  onSelect("engine", engine);
                  onFallbackVersion(selection.transmission!, trim);
                }}
              />
            )}
            {selection.engine && (
              <>
                {showVerifiedVersions && <p className="selection-source"><Check size={14} /> Uyumlu doğrulanmış versiyon / donanımlar</p>}
                {!showVerifiedVersions && showPackageSuggestions && <p className="selection-notice">Model ailesi için {filteredPackages.join(", ")} adları öneri listesinde bulunuyor; ancak seçilen yıl ve motorla eşleşmeleri doğrulanmadığı için kesin donanım seçeneği olarak sunulmuyor.</p>}
                {!showVerifiedVersions && technicalVariants.length > 0 && <p className="selection-notice">Teknik varyant seçildi. OtoAPI ticari donanım paketini doğrulamadığı için paketinizi aşağıdan manuel girin.</p>}
                {!showVerifiedVersions && !showPackageSuggestions && !technicalVariants.length && <p className="selection-notice">Bu motor kombinasyonu için doğrulanmış veya önerilen paket bulunamadı. Aşağıdan kendiniz ekleyebilirsiniz.</p>}
                <div className="vehicle-selection__cards vehicle-selection__cards--versions">
                  {showVerifiedVersions
                    ? versions.map((item) => <Choice key={[item.generation, item.engine, item.version, item.trim, item.bodyType].join("|")} label={versionLabel(item)} detail={`${item.fuelType} · ${item.transmission}`} selected={matched === item} onClick={() => onVariant(item)} />)
                    : null}
                </div>
              </>
            )}
            {!selection.engine && engines.length > 0 && (
              <p className="selection-notice">Versiyon / donanım seçeneklerini görmek için bir motor seçin.</p>
            )}
          </>
        )}
        {phase === 6 && (
          <div className="vehicle-selection__colors" role="group" aria-label="Araç rengi">
            {Object.entries(swatches).map(([name, swatch]) => (
              <button type="button" key={name} aria-pressed={color === name} className={color === name ? "vehicle-selection__color is-selected" : "vehicle-selection__color"} onClick={() => onColor(name)}>
                <i style={{ backgroundColor: swatch }} aria-hidden="true" />
                {name}
                {color === name && <Check size={14} />}
              </button>
            ))}
          </div>
        )}
      </div>
      <aside className="vehicle-selection__summary" aria-label="Seçilen araç özeti">
        <details open>
          <summary><CarFront size={20} aria-hidden="true" /> Araç özetini göster / gizle</summary>
          <div className="selection-car"><CarFront size={66} strokeWidth={1} aria-hidden="true" /><span>D CARS</span></div>
          <span className="vehicle-eyebrow">ARAÇ ÖZETİ</span>
          <h4>{selection.brand ? `${selection.brand} ${selection.model ?? ""}` : "Seçtikçe özet dolacak."}</h4>
          <dl>
            {labels.map((label, index) => (
              <div key={label}>
                <dt>{label}</dt>
                <dd>{answers[index] ? <button type="button" onClick={() => onChangePhase(index)} aria-label={`${label} değiştir: ${answers[index]}`}>{answers[index]}<ChevronRight size={13} /></button> : "—"}</dd>
              </div>
            ))}
          </dl>
          <p>Seçtiğiniz bir bilgiyi değiştirmek için üzerine dokunun.</p>
        </details>
      </aside>
    </div>
  );
}

function ManualMotorAndTrim({ engine = "", trim = "", openByDefault, onSave }: {
  engine?: string;
  trim?: string;
  openByDefault: boolean;
  onSave: (engine: string, trim: string) => void;
}) {
  const [motor, setMotor] = useState(engine);
  const [packageName, setPackageName] = useState(trim);
  const ready = !!motor.trim() && !!packageName.trim();

  return (
    <details open={openByDefault}>
      <summary className="vehicle-selection__unknown">Motor ve paketi elle gir</summary>
      <form className="manual-version" onSubmit={(event) => {
        event.preventDefault();
        if (ready) onSave(motor.trim(), packageName.trim());
      }}>
        <label className="valuation-field">
          <span>Motor</span>
          <input required value={motor} onChange={(event) => setMotor(event.target.value)} placeholder="Örn. 1.3 DIG-T" />
        </label>
        <label className="valuation-field">
          <span>Paket / versiyon</span>
          <input required value={packageName} onChange={(event) => setPackageName(event.target.value)} placeholder="Örn. Skypack" />
        </label>
        <button type="submit" disabled={!ready}>Renk seçimine geç</button>
      </form>
    </details>
  );
}

function ManualEntry({ label, placeholder, onSave }: {
  label: string;
  placeholder: string;
  onSave: (value: string) => void;
}) {
  const inputId = useId();
  const [value, setValue] = useState("");

  function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const trimmed = value.trim();
    if (trimmed) onSave(trimmed);
  }

  return (
    <details>
      <summary className="vehicle-selection__unknown">{label} · Elle gir</summary>
      <form className="manual-version" onSubmit={save}>
        <label htmlFor={inputId}>{label}</label>
        <div>
          <input id={inputId} value={value} onChange={(event) => setValue(event.target.value)} placeholder={placeholder} />
          <button type="submit" disabled={!value.trim()}>Kullan</button>
        </div>
      </form>
    </details>
  );
}

function Choice({ label, detail, selected, onClick }: { label: string; detail?: string; selected: boolean; onClick: () => void }) {
  return (
    <button type="button" className={`vehicle-selection__card${selected ? " is-selected" : ""}`} aria-pressed={selected} onClick={onClick}>
      <strong>{label}</strong>
      {detail && <span>{detail}</span>}
      <ChevronRight className="choice-arrow" size={17} aria-hidden="true" />
    </button>
  );
}
