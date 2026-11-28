"use client";

import Image from "next/image";
import { Camera, Images, Maximize2, Plus, RefreshCw, Trash2, X } from "lucide-react";
import { useRef, useState } from "react";

const categories = [
  ["Önden görünüm", "Ön görünüm"], ["Arkadan görünüm", "Arka görünüm"],
  ["Sol yan", "Sol yan"], ["Sağ yan", "Sağ yan"], ["Ön iç konsol", "Ön iç konsol"],
  ["Kilometre göstergesi", "Kilometre göstergesi"], ["Motor bölümü", "Motor"],
  ["Hasarlı bölge", "Hasarlı bölgeler"], ["Ek fotoğraflar", "Diğer fotoğraflar"],
] as const;

export const maxVehiclePhotos = 15;
export const maxVehiclePhotoBytes = 4 * 1024 * 1024;
export const vehiclePhotoTypes = ["image/jpeg", "image/png", "image/webp"];
export type VehiclePhoto = { file: File; url: string; area: string };

type Props = {
  photos: VehiclePhoto[];
  error: string;
  onAdd: (files: File[], area: string) => void;
  onReplace: (photo: VehiclePhoto, file: File) => void;
  onRemove: (url: string) => void;
};

export function VehiclePhotoUpload({ photos, error, onAdd, onReplace, onRemove }: Props) {
  const [category, setCategory] = useState<(typeof categories)[number][0]>("Önden görünüm");
  const [dragging, setDragging] = useState(false);
  const [preview, setPreview] = useState<VehiclePhoto>();
  const gallery = useRef<HTMLInputElement>(null);
  const camera = useRef<HTMLInputElement>(null);
  const replacement = useRef<HTMLInputElement>(null);
  const replacedPhoto = useRef<VehiclePhoto>(null);
  const dialog = useRef<HTMLDialogElement>(null);
  const atLimit = photos.length >= maxVehiclePhotos;
  const accept = vehiclePhotoTypes.join(",");
  const categoryName = (area: string) => categories.find(([value]) => value === area)?.[1] ?? area;

  return (
    <section className="vehicle-photo-upload" aria-labelledby="vehicle-photo-title">
      <header className="vehicle-photo-header">
        <div>
          <h4 id="vehicle-photo-title">Araç fotoğrafları <span>İsteğe bağlı</span></h4>
          <p>Bir kategori seçip fotoğraflarınızı ekleyin.</p>
        </div>
        <span className="vehicle-photo-count" aria-live="polite">{photos.length} / {maxVehiclePhotos} fotoğraf</span>
      </header>
      <fieldset className="vehicle-photo-categories">
        <legend>Fotoğraf kategorisi</legend>
        {categories.map(([value, label]) => {
          const count = photos.filter((photo) => photo.area === value).length;
          return (
            <label key={value}>
              <input type="radio" name="vehicle-photo-category" checked={category === value} onChange={() => setCategory(value)} />
              <span>{label}{count > 0 && <small>{count}</small>}</span>
            </label>
          );
        })}
      </fieldset>
      <div className="vehicle-photo-drop" data-dragging={dragging}
        onDragOver={(event) => {
          event.preventDefault();
          event.dataTransfer.dropEffect = atLimit ? "none" : "copy";
          setDragging(!atLimit);
        }}
        onDragLeave={(event) => {
          if (!(event.relatedTarget instanceof Node) || !event.currentTarget.contains(event.relatedTarget)) setDragging(false);
        }}
        onDrop={(event) => {
          event.preventDefault();
          setDragging(false);
          onAdd(Array.from(event.dataTransfer.files), category);
        }}>
        <span className="vehicle-photo-camera"><Camera size={26} aria-hidden="true" /></span>
        <strong>{categoryName(category)}</strong>
        <p>{atLimit ? "15 fotoğraf sınırına ulaştınız. Yeni fotoğraf eklemek için birini kaldırın." : "Fotoğrafları buraya sürükleyip bırakın."}</p>
        <div className="vehicle-photo-actions">
          <button type="button" className="vehicle-photo-add" disabled={atLimit} onClick={() => gallery.current?.click()}>
            <Plus size={18} aria-hidden="true" /> Fotoğraf Ekle
          </button>
          <button type="button" disabled={atLimit} onClick={() => camera.current?.click()}><Camera size={16} aria-hidden="true" /> Kameradan çek</button>
          <button type="button" disabled={atLimit} onClick={() => gallery.current?.click()}><Images size={16} aria-hidden="true" /> Galeriden seç</button>
        </div>
        <small>JPG, PNG veya WebP · Fotoğraf başına en fazla 4 MB</small>
        <input hidden ref={gallery} type="file" accept={accept} multiple onChange={(event) => {
          onAdd(Array.from(event.currentTarget.files ?? []), category);
          event.currentTarget.value = "";
        }} />
        <input hidden ref={camera} type="file" accept="image/*" capture="environment" onChange={(event) => {
          onAdd(Array.from(event.currentTarget.files ?? []), category);
          event.currentTarget.value = "";
        }} />
        <input hidden ref={replacement} type="file" accept={accept} onChange={(event) => {
          const file = event.currentTarget.files?.[0];
          if (file && replacedPhoto.current) onReplace(replacedPhoto.current, file);
          event.currentTarget.value = "";
          replacedPhoto.current = null;
        }} />
      </div>
      {error && <p className="vehicle-photo-error" role="alert">{error}</p>}
      {photos.length > 0 && (
        <ul className="vehicle-photo-grid" aria-label="Eklenen fotoğraflar">
          {photos.map((photo) => (
            <li key={photo.url}>
              <button type="button" className="vehicle-photo-thumbnail" aria-label={`${photo.file.name} fotoğrafını büyüt`} onClick={() => {
                setPreview(photo);
                dialog.current?.showModal();
              }}>
                <Image src={photo.url} alt="" width={240} height={160} unoptimized />
                <Maximize2 size={16} aria-hidden="true" />
              </button>
              <strong>{categoryName(photo.area)}</strong>
              <span className="vehicle-photo-filename" title={photo.file.name}>{photo.file.name}</span>
              <div className="vehicle-photo-card-actions">
                <button type="button" aria-label={`${photo.file.name} fotoğrafını değiştir`} onClick={() => {
                  replacedPhoto.current = photo;
                  replacement.current?.click();
                }}><RefreshCw size={14} aria-hidden="true" /> Değiştir</button>
                <button type="button" aria-label={`${photo.file.name} fotoğrafını kaldır`} onClick={() => onRemove(photo.url)}><Trash2 size={14} aria-hidden="true" /> Kaldır</button>
              </div>
            </li>
          ))}
        </ul>
      )}
      <dialog ref={dialog} className="vehicle-photo-preview" aria-label="Fotoğraf önizlemesi" onClose={() => setPreview(undefined)}>
        <button type="button" aria-label="Önizlemeyi kapat" onClick={() => dialog.current?.close()}><X size={22} aria-hidden="true" /></button>
        {preview && <Image src={preview.url} alt={categoryName(preview.area)} width={1200} height={800} unoptimized />}
      </dialog>
    </section>
  );
}
