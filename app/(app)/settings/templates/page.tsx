import type { Metadata } from "next";
import Link from "next/link";
import { ArrowLeftIcon, LockIcon } from "lucide-react";
import { requirePageUser } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { PageHeader } from "@/components/ui/page-header";
import { EmptyState } from "@/components/ui/empty-state";
import { TemplatesManager } from "@/modules/templates/templates-manager";
import type { Template } from "@/types/domain";

export const metadata: Metadata = { title: "Board templates" };

export default async function TemplatesPage() {
  const user = await requirePageUser();
  const supabase = await createClient();
  const { data } = await supabase
    .from("board_templates")
    .select("id, name, description, template_lists(id, name, position, is_done_list)")
    .order("name");

  return (
    <main className="mx-auto w-full max-w-3xl flex-1 p-4 sm:p-6 lg:p-8">
      <Link href="/settings" className="mb-4 inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground">
        <ArrowLeftIcon className="size-4" /> Settings
      </Link>
      <PageHeader
        title="Board templates"
        description="When a board is created from a template, its lists are copied. Editing a template later never changes existing boards."
      />
      {user.role === "workspace_admin" ? (
        <TemplatesManager templates={(data ?? []) as Template[]} />
      ) : (
        <EmptyState icon={LockIcon} title="Only workspace administrators manage templates" />
      )}
    </main>
  );
}
