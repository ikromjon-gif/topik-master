import { AdminGate, AdminTabs } from "@/components/admin/admin-shell";
import { AudioRowActions, AudioUploadForm, SourceForm } from "@/components/admin/audio-forms";
import { PageContainer } from "@/components/layout/page-container";
import { routeMetadata } from "@/components/layout/route-placeholder";
import { Badge } from "@/components/ui/badge";
import { Card, CardHeader } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { HeadphonesIcon, InfoIcon, ShieldIcon, VolumeIcon } from "@/components/ui/icons";
import { RIGHTS_LABEL } from "@/lib/admin/audio";
import { STATUS_LABEL } from "@/lib/admin/kinds";
import { getAdminContext, listRecordingSources, listVocabAudio } from "@/lib/admin/queries";

export const metadata = routeMetadata("/admin/audio");
export const dynamic = "force-dynamic";

export default async function AdminAudioPage() {
  const ctx = await getAdminContext();
  const title = "Audio";
  const description = "Lug‘at talaffuzi uchun native yozuvlar.";
  if (ctx.state !== "staff") {
    return (
      <PageContainer title={title} description={description}>
        <AdminGate ctx={ctx} next="/admin/audio" />
      </PageContainer>
    );
  }

  const [assets, sources] = await Promise.all([listVocabAudio(ctx.supabase), listRecordingSources(ctx.supabase)]);
  const isAdmin = ctx.role === "admin";

  return (
    <PageContainer title={title} description={description}>
      <AdminTabs active="/admin/audio" role={ctx.role} />
      <div className="flex flex-col gap-5">
        <Card>
          <CardHeader
            title="Yozuv yuklash"
            icon={<VolumeIcon />}
            description="Fayl yopiq bucket'ga yuklanadi. O‘quvchiga faqat huquqi tasdiqlangan va ko‘rib chiqilgan yozuv chiqadi."
          />
          <AudioUploadForm sources={sources.map((s) => ({ id: s.id, name: s.name, license_status: s.license_status }))} />
        </Card>

        <Card padded={false}>
          <div className="p-5 sm:p-6">
            <CardHeader title="Yozuvlar" icon={<HeadphonesIcon />} description={`${assets.length} ta`} className="mb-0" />
          </div>
          {assets.length === 0 ? (
            <EmptyState icon={<HeadphonesIcon />} title="Hali yozuv yo‘q" description="Birinchi talaffuz yozuvini yuqoridagi forma orqali yuklang." />
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[760px] text-left text-body">
                <caption className="sr-only">Talaffuz yozuvlari</caption>
                <thead className="border-y border-border bg-surface-muted text-caption text-muted">
                  <tr>
                    <th scope="col" className="px-5 py-2.5 font-semibold">So‘z</th>
                    <th scope="col" className="px-3 py-2.5 font-semibold">Tinglash</th>
                    <th scope="col" className="px-3 py-2.5 font-semibold">Manba</th>
                    <th scope="col" className="px-3 py-2.5 font-semibold">Holat</th>
                    <th scope="col" className="px-5 py-2.5 font-semibold"><span className="sr-only">Amallar</span></th>
                  </tr>
                </thead>
                <tbody>
                  {assets.map((a) => (
                    <tr key={a.id} className="border-b border-border align-top last:border-0">
                      <td className="px-5 py-3">
                        {a.words.map((w) => (
                          <p key={w.key}>
                            <span lang="ko" className="font-semibold text-foreground">{w.term}</span>{" "}
                            <span className="font-mono text-xs text-muted">{w.key}</span>
                          </p>
                        ))}
                        <p className="font-mono text-xs text-muted">{a.key}</p>
                      </td>
                      <td className="px-3 py-3">
                        {a.playUrl ? (
                          <audio controls preload="none" src={a.playUrl} className="h-9 w-56" aria-label={`${a.key} yozuvini tinglash`} />
                        ) : (
                          <span className="text-caption text-muted">Fayl topilmadi</span>
                        )}
                      </td>
                      <td className="px-3 py-3 text-caption">
                        <p className="text-foreground">{a.source?.name ?? "—"}</p>
                        {a.source?.license_status !== "granted" && <p className="text-warning">Manba litsenziyasi berilmagan</p>}
                        {!a.proof_url && !a.source?.proof_url && <p className="text-warning">Ruxsat dalili yo‘q</p>}
                      </td>
                      <td className="px-3 py-3">
                        <div className="flex flex-col items-start gap-1">
                          <Badge size="sm" tone={a.rights_status === "verified" ? "success" : "warning"}>{RIGHTS_LABEL[a.rights_status]}</Badge>
                          <Badge size="sm" tone={a.status === "draft" ? "neutral" : "primary"}>{STATUS_LABEL[a.status]}</Badge>
                        </div>
                      </td>
                      <td className="px-5 py-3">
                        <AudioRowActions assetId={a.id} assetKey={a.key} status={a.status} rights={a.rights_status} isAdmin={isAdmin} />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </Card>

        <div className="grid gap-5 xl:grid-cols-3">
          <Card className="xl:col-span-2">
            <CardHeader title="Yozuv manbalari" icon={<ShieldIcon />} description="Ovoz egasi bilan shartnoma yoki litsenziya. Har bir yozuv shulardan biriga bog‘lanadi." />
            {sources.length > 0 && (
              <ul className="mb-5 flex flex-col divide-y divide-border rounded-control border border-border">
                {sources.map((s) => (
                  <li key={s.id} className="flex flex-wrap items-center justify-between gap-2 px-4 py-2.5 text-caption">
                    <span className="text-foreground">
                      {s.name} <span className="font-mono text-muted">{s.key}</span>
                    </span>
                    <span className="flex gap-1.5">
                      <Badge size="sm" tone={s.license_status === "granted" ? "success" : "warning"}>{s.license_status === "granted" ? "Ruxsat berilgan" : s.license_status}</Badge>
                      {!s.proof_url && <Badge size="sm" tone="warning">Dalil yo‘q</Badge>}
                    </span>
                  </li>
                ))}
              </ul>
            )}
            {isAdmin ? <SourceForm /> : <p className="text-caption text-muted">Yangi manbani administrator qo‘shadi.</p>}
          </Card>
          <Card>
            <CardHeader title="Tartib" icon={<InfoIcon />} />
            <ol className="flex list-decimal flex-col gap-2 pl-5 text-caption text-muted">
              <li>Ovoz egasi bilan yozma shartnoma — <span className="text-foreground">manba</span> sifatida qo‘shiladi (dalil: <code>legal/…</code>).</li>
              <li>Faylni yuklang va so‘zga bog‘lang.</li>
              <li>Administrator <span className="text-foreground">huquqni tasdiqlaydi</span> — dalil va (kerak bo‘lsa) muallif nomi bo‘lmasa baza rad etadi.</li>
              <li>Talaffuzni eshitib, <span className="text-foreground">Ko‘rib chiqildi</span> qiling.</li>
              <li>Shundan keyin lug‘atda shu so‘z yonida native ovoz chalinadi; yo‘q bo‘lsa — qurilmaning sintez ovozi.</li>
            </ol>
          </Card>
        </div>
      </div>
    </PageContainer>
  );
}
