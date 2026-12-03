import { requirePageUser } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { AppSidebar } from "@/components/layout/sidebar";
import { Providers } from "@/components/providers";

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const user = await requirePageUser();
  const supabase = await createClient();
  const [{ data: workspace }, { count }] = await Promise.all([
    supabase.from("workspace").select("name").maybeSingle<{ name: string }>(),
    supabase.from("notifications").select("id", { count: "exact", head: true }).eq("user_id", user.id).eq("is_read", false),
  ]);

  return (
    <Providers>
      <div className="flex min-h-svh flex-col lg:flex-row">
        <AppSidebar user={user} workspaceName={workspace?.name ?? "DriveSales"} initialUnread={count ?? 0} />
        <div className="flex min-w-0 flex-1 flex-col">{children}</div>
      </div>
    </Providers>
  );
}
