import { eq } from "drizzle-orm";
import { consentRecords, valuationPhotos, valuationRequests } from "@/db/schema";
import { createValuationRequest } from "@/services/valuationService";
import type { ValuationRequest } from "@/types/valuation";
import { selectedVariant } from "@/services/vehicleCatalogService";
import { rateLimit, rateLimited, sameOrigin, sha256 } from "@/lib/security";
import { enqueueNotification, notificationText } from "@/services/notificationService";
import { sanitizeImage } from "@/services/imageSecurity";
import { databaseUnavailableResponse, isDatabaseUnavailable } from "@/lib/runtime-errors";

const maxPhotos = 15;
const maxPhotoBytes = 4 * 1024 * 1024;
const areas = new Set(["Önden görünüm", "Arkadan görünüm", "Sağ yan", "Sol yan", "Ön iç konsol", "Koltuklar", "Kilometre göstergesi", "Motor bölümü", "Hasarlı bölge", "Ek fotoğraflar"]);

function validImage(bytes: Uint8Array, type: string) {
  if (type === "image/jpeg") return bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff;
  if (type === "image/png") return bytes[0] === 0x89 && bytes[1] === 0x50 && bytes[2] === 0x4e && bytes[3] === 0x47;
  if (type === "image/webp") return String.fromCharCode(...bytes.slice(0, 4)) === "RIFF" && String.fromCharCode(...bytes.slice(8, 12)) === "WEBP";
  return false;
}

export async function POST(request: Request) {
  let requestId: number | undefined;
  let bucket: R2Bucket | undefined;
  const storedKeys: string[] = [];
  try {
    if (!sameOrigin(request)) return Response.json({ error: "Geçersiz istek kaynağı." }, { status: 403 });
    const limited = await rateLimit(request, "valuation-create", 5, 3600);
    if (!limited.allowed) return rateLimited(limited.retryAfter);
    if (Number(request.headers.get("content-length") || 0) > 62 * 1024 * 1024) return Response.json({ error: "Fotoğrafların toplam boyutu çok büyük." }, { status: 413 });
    if (!request.headers.get("content-type")?.includes("multipart/form-data")) return Response.json({ error: "Geçersiz başvuru biçimi." }, { status: 415 });
    const data = await request.formData();
    const raw = data.get("payload");
    if (typeof raw !== "string") return Response.json({ error: "Araç bilgileri eksik." }, { status: 400 });
    const payload = JSON.parse(raw) as Partial<ValuationRequest>;
    if (!payload.year || !payload.brand?.trim() || !payload.model?.trim() || !Number.isFinite(Number(payload.mileage)) || Number(payload.mileage) < 0 || !payload.firstName?.trim() || !payload.lastName?.trim() || !payload.city?.trim() || !payload.saleTiming?.trim() || payload.privacyNoticeAccepted !== true || !/^0?5\d{9}$/.test((payload.phone ?? "").replace(/\s/g, "")) || (payload.email && !/^\S+@\S+\.\S+$/.test(payload.email)) || JSON.stringify(payload).length > 16_000) return Response.json({ error: "Zorunlu alanları ve aydınlatma bildiriminizi kontrol edin." }, { status: 400 });
    if ((payload.catalogMatched !== undefined && typeof payload.catalogMatched !== "boolean") ||
        (payload.generation !== undefined && (typeof payload.generation !== "string" || payload.generation.length > 80)) ||
        (payload.version !== undefined && (typeof payload.version !== "string" || payload.version.length > 120)) ||
        (payload.city !== undefined && (typeof payload.city !== "string" || payload.city.length > 80)) ||
        (payload.plate !== undefined && (typeof payload.plate !== "string" || payload.plate.length > 20)) ||
        (payload.callRequested !== undefined && typeof payload.callRequested !== "boolean") ||
        (payload.optionalEquipment !== undefined && (!Array.isArray(payload.optionalEquipment) || payload.optionalEquipment.length > 20 || !payload.optionalEquipment.every((item) => typeof item === "string" && item.length <= 80))) ||
        ([payload.equipmentNotes, payload.damageNotes, payload.customerNotes].some((value) => value !== undefined && (typeof value !== "string" || value.length > 1200))) ||
        ([payload.sunroof, payload.chassisWork, payload.mechanicalIssue].some((value) => value !== undefined && (typeof value !== "string" || value.length > 40))) ||
        (payload.inspection !== undefined && (typeof payload.inspection !== "object" || payload.inspection === null || Array.isArray(payload.inspection) || Object.keys(payload.inspection).length > 13 || !Object.values(payload.inspection).every((value) => ["Orijinal", "Lokal Boyalı", "Boyalı", "Değişen"].includes(value)))) ||
        (payload.preferredContactMethod !== undefined && !["Telefon", "WhatsApp", "E-posta"].includes(payload.preferredContactMethod))) return Response.json({ error: "Araç detaylarını kontrol edin." }, { status: 400 });
    if (payload.catalogMatched && !selectedVariant(payload)) return Response.json({ error: "Seçilen katalog versiyonu doğrulanamadı." }, { status: 400 });
    if (payload.preferredContactMethod === "E-posta" && !payload.email) return Response.json({ error: "E-posta ile dönüş için e-posta adresi girin." }, { status: 400 });
    const photos = data.getAll("photos");
    if (photos.length > maxPhotos) return Response.json({ error: "En fazla 15 fotoğraf ekleyebilirsiniz." }, { status: 400 });
    const prepared: { file: File; bytes: ArrayBuffer; area: string }[] = [];
    for (let index = 0; index < photos.length; index++) {
      const file = photos[index];
      if (!(file instanceof File) || file.size === 0 || file.size > maxPhotoBytes) return Response.json({ error: "Fotoğraflar JPG, PNG veya WebP biçiminde ve en fazla 4 MB olmalıdır." }, { status: 400 });
      const area = data.get(`photoArea${index}`);
      const original = await file.arrayBuffer();
      if (typeof area !== "string" || !areas.has(area) || !validImage(new Uint8Array(original), file.type)) return Response.json({ error: "Bir fotoğrafın biçimi veya bölge bilgisi geçersiz." }, { status: 400 });
      const bytes = sanitizeImage(original, file.type);
      prepared.push({ file, bytes, area });
    }
    if (prepared.length > 0) {
      const { env } = await import("cloudflare:workers");
      bucket = env.BUCKET;
      if (!bucket) return Response.json({ error: "Fotoğraf yükleme şu an kullanılamıyor. Lütfen daha sonra tekrar deneyin." }, { status: 503 });
    }
    const slots = Number(data.get("photoSlots") ?? 0);
    if (!Number.isInteger(slots) || slots < 0 || slots > maxPhotos || (slots && photos.length)) {
      return Response.json({ error: "Fotoğraf sayısı geçersiz." }, { status: 400 });
    }
    const uploadToken = slots ? crypto.randomUUID() : undefined;
    const photoUpload = uploadToken ? { hash: await sha256(uploadToken), slots, expiresAt: Date.now() + 60 * 60 * 1000 } : undefined;
    const result = await createValuationRequest(payload as ValuationRequest, photoUpload);
    requestId = result.id;
    const subjectRef = await sha256(`${payload.phone!.replace(/\s/g, "")}:${result.id}`);
    const { getDb } = await import("@/db");
    await getDb().insert(consentRecords).values([
      { requestId, subjectRef, purpose: "valuation_processing_notice", granted: true, documentSlug: "aydinlatma-metni", documentVersion: "2026-10-26", source: "valuation_form" },
      { requestId, subjectRef, purpose: "marketing", granted: payload.marketingConsent === true, documentSlug: "pazarlama-izni", documentVersion: "2026-10-26", source: "valuation_form" },
    ]);
    for (const { file, bytes, area } of prepared) {
      const key = `valuation/${requestId}/${crypto.randomUUID()}`;
      storedKeys.push(key);
      await bucket!.put(key, bytes, { httpMetadata: { contentType: file.type } });
      await getDb().insert(valuationPhotos).values({ requestId, objectKey: key, area, fileName: file.name.slice(0, 120), contentType: file.type });
    }
    const message = notificationText.received(result.id);
    try { await enqueueNotification({ type: "valuation_received", referenceType: "valuation", referenceId: result.id, dedupeKey: `valuation:${result.id}:received`, payload: { message }, channels: [{ channel: "in_app" }, ...(payload.email ? [{ channel: "email" as const, destination: payload.email }] : []), { channel: "sms", destination: payload.phone }] }); } catch (notificationError) { console.error("Notification enqueue failed", { requestId: result.id, error: notificationError instanceof Error ? notificationError.message : "unknown" }); }
    return Response.json({ id: requestId, photoCount: prepared.length, uploadToken }, { status: 201, headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    console.error("Valuation request failed", { requestId, errorType: error instanceof Error ? error.name : "unknown" });
    for (const key of storedKeys) { try { await bucket?.delete(key); } catch (cleanupError) { console.error("Photo cleanup failed", cleanupError); } }
    if (requestId) { try { const { getDb } = await import("@/db"); await getDb().delete(valuationPhotos).where(eq(valuationPhotos.requestId, requestId)); await getDb().delete(consentRecords).where(eq(consentRecords.requestId, requestId)); await getDb().delete(valuationRequests).where(eq(valuationRequests.id, requestId)); } catch (cleanupError) { console.error("Request cleanup failed", cleanupError); } }
    if (isDatabaseUnavailable(error)) return databaseUnavailableResponse("Başvuru sistemi");
    return Response.json({ error: "Talep kaydedilemedi. Bilgileriniz ekranda duruyor; tekrar deneyin." }, { status: 500 });
  }
}

export async function PUT(request: Request) {
  try {
    if (!sameOrigin(request)) return Response.json({ error: "Geçersiz istek kaynağı." }, { status: 403 });
    const limit = await rateLimit(request, "valuation-photo-upload", 120, 3600);
    if (!limit.allowed) return rateLimited(limit.retryAfter);
    const url = new URL(request.url);
    const id = Number(url.searchParams.get("id"));
    const slot = Number(url.searchParams.get("slot") ?? -1);
    const token = request.headers.get("x-photo-upload-token");
    if (!Number.isSafeInteger(id) || id < 1 || !Number.isInteger(slot) || slot < 0 || !token || token.length !== 36) {
      return Response.json({ error: "Fotoğraf yükleme bilgileri geçersiz." }, { status: 400 });
    }
    const { getDb } = await import("@/db");
    const db = getDb();
    const [record] = await db.select({ details: valuationRequests.details }).from(valuationRequests).where(eq(valuationRequests.id, id)).limit(1);
    const grant = record?.details.photoUpload as { hash: string; expiresAt: number; slots: number } | undefined;
    if (!grant || grant.expiresAt <= Date.now() || slot >= grant.slots || grant.hash !== await sha256(token)) {
      return Response.json({ error: "Fotoğraf yükleme izni geçersiz veya süresi doldu." }, { status: 403 });
    }
    if (Number(request.headers.get("content-length") || 0) > maxPhotoBytes + 64 * 1024) {
      return Response.json({ error: "Fotoğraf en fazla 4 MB olmalıdır." }, { status: 413 });
    }
    const data = await request.formData();
    const file = data.get("photo");
    const area = data.get("area");
    if (!(file instanceof File) || file.size === 0 || file.size > maxPhotoBytes || typeof area !== "string" || !areas.has(area)) {
      return Response.json({ error: "Fotoğraf veya bölge bilgisi geçersiz." }, { status: 400 });
    }
    const original = await file.arrayBuffer();
    if (!validImage(new Uint8Array(original), file.type)) return Response.json({ error: "Fotoğraf biçimi geçersiz." }, { status: 400 });
    const { env } = await import("cloudflare:workers");
    const key = `valuation/${id}/upload-${slot}`;
    const bucket = env.BUCKET;
    if (!bucket) return Response.json({ error: "Fotoğraf depolama şu an kullanılamıyor." }, { status: 503 });
    const object = await bucket.put(key, sanitizeImage(original, file.type), {
      onlyIf: { etagDoesNotMatch: "*" },
      httpMetadata: { contentType: file.type },
      customMetadata: { area, fileName: file.name.slice(0, 120) },
    }) ?? await bucket.head(key);
    if (!object) return Response.json({ error: "Fotoğraf geçici olarak yüklenemedi." }, { status: 503 });
    await db.insert(valuationPhotos).values({
      requestId: id, objectKey: key, area: object.customMetadata?.area ?? area,
      fileName: object.customMetadata?.fileName ?? file.name.slice(0, 120),
      contentType: object.httpMetadata?.contentType ?? file.type,
    }).onConflictDoNothing({ target: valuationPhotos.objectKey });
    return Response.json({ uploaded: true });
  } catch (error) {
    if (isDatabaseUnavailable(error)) return databaseUnavailableResponse("Fotoğraf yükleme");
    return Response.json({ error: "Fotoğraf yüklenemedi. Tekrar deneyebilirsiniz." }, { status: 503 });
  }
}
