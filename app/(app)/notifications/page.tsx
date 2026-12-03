import type { Metadata } from "next";
import { requirePageUser } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { PageHeader } from "@/components/ui/page-header";
import { NotificationCenter } from "@/modules/notifications/notification-center";
import type { AppNotification } from "@/types/domain";

export const metadata: Metadata = { title: "Notifications" };

export default async function NotificationsPage() {
  const user = await requirePageUser();
  const supabase = await createClient();
  const { data } = await supabase
    .from("notifications")
    .select("*")
    .eq("user_id", user.id)
    .order("created_at", { ascending: false })
    .limit(100);

  return (
    <main className="mx-auto w-full max-w-3xl flex-1 p-4 sm:p-6 lg:p-8">
      <PageHeader title="Notifications" description="Assignments, comments and moves on your cards." />
      <NotificationCenter userId={user.id} initial={(data ?? []) as AppNotification[]} />
    </main>
  );
}
