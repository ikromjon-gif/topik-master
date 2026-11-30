import { AdminGate, AdminTabs } from "@/components/admin/admin-shell";
import { RoleSelect } from "@/components/admin/role-select";
import { PageContainer } from "@/components/layout/page-container";
import { routeMetadata } from "@/components/layout/route-placeholder";
import { Badge } from "@/components/ui/badge";
import { Card } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { ShieldIcon, UserIcon } from "@/components/ui/icons";
import { getAdminContext, listUsers } from "@/lib/admin/queries";

export const metadata = routeMetadata("/admin/users");
export const dynamic = "force-dynamic";

const dateFmt = new Intl.DateTimeFormat("uz-UZ", { dateStyle: "medium", timeZone: "Asia/Seoul" });

export default async function AdminUsersPage() {
  const ctx = await getAdminContext();
  const title = "Foydalanuvchilar";
  const description = "Rollarni boshqarish. Faqat administrator uchun.";
  if (ctx.state !== "staff") {
    return (
      <PageContainer title={title} description={description}>
        <AdminGate ctx={ctx} next="/admin/users" />
      </PageContainer>
    );
  }
  if (ctx.role !== "admin") {
    return (
      <PageContainer title={title} description={description}>
        <AdminTabs active="/admin/users" role={ctx.role} />
        <Card>
          <EmptyState icon={<ShieldIcon />} title="Faqat administrator uchun" description="Foydalanuvchilar va rollarni faqat administrator ko‘radi." />
        </Card>
      </PageContainer>
    );
  }

  const users = await listUsers(ctx.supabase);

  return (
    <PageContainer title={title} description={description}>
      <AdminTabs active="/admin/users" role={ctx.role} />
      {!users ? (
        <Card>
          <EmptyState icon={<UserIcon />} title="Ro‘yxatni yuklab bo‘lmadi" description="Bazada admin_list_users funksiyasi borligini tekshiring." />
        </Card>
      ) : (
        <div className="overflow-x-auto rounded-card border border-border bg-surface">
          <table className="w-full min-w-[640px] text-left text-body">
            <caption className="sr-only">Foydalanuvchilar va rollar</caption>
            <thead className="bg-surface-muted text-caption text-muted">
              <tr>
                <th scope="col" className="px-4 py-2.5 font-semibold">Email</th>
                <th scope="col" className="px-4 py-2.5 font-semibold">Ism</th>
                <th scope="col" className="px-4 py-2.5 font-semibold">Ro‘yxatdan o‘tgan</th>
                <th scope="col" className="px-4 py-2.5 font-semibold">Rol</th>
              </tr>
            </thead>
            <tbody>
              {users.map((u) => (
                <tr key={u.id} className="border-t border-border align-top">
                  <td className="px-4 py-3">
                    <span className="text-foreground">{u.email ?? "—"}</span>
                    {u.id === ctx.userId && <Badge size="sm" tone="primary" className="ml-2">Siz</Badge>}
                    {!u.email_confirmed && <Badge size="sm" tone="warning" className="ml-2">Tasdiqlanmagan</Badge>}
                  </td>
                  <td className="px-4 py-3 text-muted">{u.display_name ?? "—"}</td>
                  <td className="px-4 py-3 text-muted tabular-nums">{dateFmt.format(new Date(u.created_at))}</td>
                  <td className="px-4 py-3">
                    <RoleSelect userId={u.id} role={u.role} label={u.email ?? u.id} isSelf={u.id === ctx.userId} />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </PageContainer>
  );
}
