import Link from "next/link";
import { AdminGate, AdminTabs } from "@/components/admin/admin-shell";
import { PageContainer } from "@/components/layout/page-container";
import { routeMetadata } from "@/components/layout/route-placeholder";
import { Card, CardHeader } from "@/components/ui/card";
import { InfoIcon, LayersIcon } from "@/components/ui/icons";
import { CONTENT_STATUSES, KINDS, KIND_KEYS, STATUS_LABEL } from "@/lib/admin/kinds";
import { getAdminContext, getStatusCounts } from "@/lib/admin/queries";

export const metadata = routeMetadata("/admin");
export const dynamic = "force-dynamic";

export default async function AdminPage() {
  const ctx = await getAdminContext();
  const title = "Admin panel";
  const description = "Kontentni ko‘rib chiqish va foydalanuvchilar.";
  if (ctx.state !== "staff") {
    return (
      <PageContainer title={title} description={description}>
        <AdminGate ctx={ctx} next="/admin" />
      </PageContainer>
    );
  }

  const counts = await getStatusCounts(ctx.supabase);
  const totalDraft = KIND_KEYS.reduce((n, k) => n + counts[k].draft, 0);

  return (
    <PageContainer title={title} description={description}>
      <AdminTabs active="/admin" role={ctx.role} />
      <div className="grid gap-5 xl:grid-cols-3">
        <Card className="xl:col-span-2" padded={false}>
          <div className="p-5 sm:p-6">
            <CardHeader
              title="Kontent holati"
              icon={<LayersIcon />}
              description={`${totalDraft} ta yozuv ko‘rib chiqilishini kutmoqda`}
              className="mb-0"
            />
          </div>
          <div className="overflow-x-auto">
            <table className="w-full min-w-[520px] text-left text-body">
              <caption className="sr-only">Kontent turlari bo‘yicha holatlar soni</caption>
              <thead className="border-y border-border bg-surface-muted text-caption text-muted">
                <tr>
                  <th scope="col" className="px-5 py-2.5 font-semibold sm:px-6">Tur</th>
                  {CONTENT_STATUSES.map((s) => (
                    <th key={s} scope="col" className="px-3 py-2.5 text-right font-semibold">{STATUS_LABEL[s]}</th>
                  ))}
                  <th scope="col" className="px-5 py-2.5 sm:px-6"><span className="sr-only">Havola</span></th>
                </tr>
              </thead>
              <tbody>
                {KIND_KEYS.map((k) => (
                  <tr key={k} className="border-b border-border last:border-0">
                    <th scope="row" className="px-5 py-3 font-medium text-foreground sm:px-6">{KINDS[k].label}</th>
                    {CONTENT_STATUSES.map((s) => (
                      <td key={s} className="px-3 py-3 text-right tabular-nums text-foreground">
                        {counts[k][s] > 0 ? (
                          <Link href={`/admin/content?kind=${k}&status=${s}`} className="hover:text-primary hover:underline">
                            {counts[k][s]}
                          </Link>
                        ) : (
                          <span className="text-muted">0</span>
                        )}
                      </td>
                    ))}
                    <td className="px-5 py-3 text-right sm:px-6">
                      <Link href={`/admin/content?kind=${k}&status=draft`} className="text-caption font-semibold text-primary hover:underline">
                        Ko‘rib chiqish
                      </Link>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>

        <Card>
          <CardHeader title="Qoidalar" icon={<InfoIcon />} />
          <ul className="flex list-disc flex-col gap-2 pl-5 text-caption text-muted">
            <li><span className="font-semibold text-foreground">Qoralama</span> — o‘quvchiga ko‘rinmaydi.</li>
            <li><span className="font-semibold text-foreground">Ko‘rib chiqilgan</span> — o‘quvchiga ko‘rinadi, “Tekshirilmoqda” belgisi bilan. Muharrir yoki administrator beradi.</li>
            <li><span className="font-semibold text-foreground">Mutaxassis tasdiqlagan</span> — faqat koreys tili mutaxassisi beradi. AI yozgan kontent ham shu qoidaga bo‘ysunadi.</li>
            <li>Kontent matni o‘zgarsa, versiya oshadi va holat avtomatik qoralamaga qaytadi.</li>
            <li>Holat o‘zgarganda misollar, variantlar, izohlar, matnlar va tarjimalar ham birga o‘zgaradi.</li>
          </ul>
        </Card>
      </div>
    </PageContainer>
  );
}
