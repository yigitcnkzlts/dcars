import type { ValuationRequest } from "@/types/valuation";
import { valuationRequests } from "@/db/schema";
import { selectedVariant } from "@/services/vehicleCatalogService";

export async function createValuationRequest(payload: ValuationRequest, photoUpload?: { hash: string; slots: number; expiresAt: number }) {
  const { getDb } = await import("@/db");
  const db = getDb();
  const [request] = await db.insert(valuationRequests).values({
    year: payload.year,
    brand: payload.brand ?? "",
    model: payload.model ?? "",
    details: {
      photoUpload,
      mileage: payload.mileage,
      fuelType: payload.fuelType,
      transmission: payload.transmission,
      engine: payload.engine,
      trim: payload.trim,
      color: payload.color,
      version: payload.version,
      generation: payload.generation,
      catalogMatched: payload.catalogMatched ?? false,
      inspection: payload.inspection,
      factoryEquipment: payload.catalogMatched ? selectedVariant(payload)?.factoryEquipment ?? [] : [],
      catalogSource: payload.catalogMatched ? selectedVariant(payload)?.sourceUrl ?? null : null,
      optionalEquipment: payload.optionalEquipment,
      equipmentNotes: payload.equipmentNotes,
      sunroof: payload.sunroof,
      chassisWork: payload.chassisWork,
      mechanicalIssue: payload.mechanicalIssue,
      preferredContactMethod: payload.preferredContactMethod,
      replacedParts: payload.replacedParts,
      paintedParts: payload.paintedParts,
      damageAmount: payload.damageAmount,
      severeDamage: payload.severeDamage,
      condition: payload.condition,
      accidentStatus: payload.accidentStatus,
      damageNotes: payload.damageNotes,
      customerNotes: payload.customerNotes,
      expectedPrice: payload.expectedPrice,
      saleTiming: payload.saleTiming,
      city: payload.city,
      plate: payload.plate,
      callRequested: payload.callRequested,
      preferredContactTime: payload.preferredContactTime,
    },
    firstName: payload.firstName,
    lastName: payload.lastName,
    phone: payload.phone.replace(/\s/g, ""),
    email: payload.email ?? "",
  }).returning();
  return request;
}
