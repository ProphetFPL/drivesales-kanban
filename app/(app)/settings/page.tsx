import type { Metadata } from "next";
import Link from "next/link";
import { ChevronRightIcon, LayoutTemplateIcon } from "lucide-react";
import { requirePageUser } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { Card, CardHeader } from "@/components/ui/card";
import { PageHeader } from "@/components/ui/page-header";
import { ProfileForm } from "@/modules/members/profile-form";
import { SetPasswordForm } from "@/modules/auth/set-password-form";
import { NotificationPreferencesForm } from "@/modules/notifications/preferences-form";
import { WorkspaceForm } from "@/modules/workspace/workspace-form";
import type { NotificationPreference, Workspace } from "@/types/domain";

export const metadata: Metadata = { title: "Settings" };

export default async function SettingsPage() {
  const user = await requirePageUser();
  const supabase = await createClient();
  const isAdmin = user.role === "workspace_admin";
  const [{ data: prefs }, { data: workspace }] = await Promise.all([
    supabase.from("notification_preferences").select("*").eq("user_id", user.id),
    supabase.from("workspace").select("id, name, description, allowed_email_domain").maybeSingle<Workspace>(),
  ]);

  return (
    <main className="mx-auto w-full max-w-3xl flex-1 p-4 sm:p-6 lg:p-8">
      <PageHeader title="Settings" />
      <div className="grid gap-6">
        <Card>
          <CardHeader title="Your profile" description={`Signed in as ${user.email}`} />
          <ProfileForm fullName={user.full_name} />
        </Card>

        <Card>
          <CardHeader title="Password" description="Change the password you use to sign in." />
          <div className="max-w-sm">
            <SetPasswordForm />
          </div>
        </Card>

        <Card>
          <CardHeader
            title="Notifications"
            description="Choose which notifications you get in the app and by email. You're never notified about your own actions."
          />
          <NotificationPreferencesForm initial={(prefs ?? []) as NotificationPreference[]} />
        </Card>

        {isAdmin && workspace && (
          <>
            <Card>
              <CardHeader title="Workspace" description="Company-wide settings. Only workspace administrators see this section." />
              <WorkspaceForm workspace={workspace} />
            </Card>
            <Link
              href="/settings/templates"
              className="flex items-center gap-3 rounded-xl border bg-background p-5 shadow-xs transition hover:border-primary/40"
            >
              <LayoutTemplateIcon className="size-5 text-muted-foreground" />
              <div className="flex-1">
                <p className="font-semibold">Board templates</p>
                <p className="text-sm text-muted-foreground">Reusable list structures for new boards</p>
              </div>
              <ChevronRightIcon className="size-4 text-muted-foreground" />
            </Link>
          </>
        )}
      </div>
    </main>
  );
}
