import { LegalPage } from "@/components/layout/LegalPage";
import { PrivacyControls } from "@/components/legal/PrivacyControls";

export default function Page() { return <LegalPage eyebrow="WEB SİTESİ" title="Çerez ve Yerel Depolama Politikası" updatedAt="13 Ekim 2026"><h2>Sitedeki depolama</h2><p>Gönderilmemiş değerleme formu taslakları ile çerez tercihiniz kullandığınız tarayıcının yerel depolamasında tutulur. Formu gönderdiğinizde ilgili araç taslağı silinir.</p><h2>Analiz ve reklam ölçümü</h2><p>Onay vermeniz halinde Google Analytics 4 ve Meta Pixel, sayfa görüntüleme ve reklam dönüşümü ölçümü için etkinleştirilebilir. Reddettiğinizde bu isteğe bağlı ölçüm kodları yüklenmez. Tercihinizi tarayıcı verilerini temizleyerek sıfırlayabilirsiniz.</p><h2>Teknik çerezler</h2><p>Barındırma veya güvenlik hizmetleri, sitenin çalışması için gerekli teknik çerezler kullanabilir.</p><PrivacyControls /></LegalPage>; }
export const metadata = { alternates: { canonical: "/cerez-politikasi" } };
