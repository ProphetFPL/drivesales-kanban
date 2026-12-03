"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import type { Workspace } from "@/types/domain";
import { updateWorkspace } from "./actions";

export function WorkspaceForm({ workspace }: { workspace: Workspace }) {
  const router = useRouter();
  const [name, setName] = useState(workspace.name);
  const [description, setDescription] = useState(workspace.description ?? "");
  const [domain, setDomain] = useState(workspace.allowed_email_domain ?? "");
  const [pending, startTransition] = useTransition();

  return (
    <form
      className="grid gap-4"
      onSubmit={(e) => {
        e.preventDefault();
        startTransition(async () => {
          const res = await updateWorkspace({ name, description, allowedEmailDomain: domain });
          if (!res.ok) toast.error(res.error);
          else {
            toast.success("Workspace settings saved");
            router.refresh();
          }
        });
      }}
    >
      <div className="grid gap-1.5">
        <Label htmlFor="ws-name">Workspace name</Label>
        <Input id="ws-name" value={name} onChange={(e) => setName(e.target.value)} maxLength={100} required />
      </div>
      <div className="grid gap-1.5">
        <Label htmlFor="ws-desc">Description</Label>
        <Textarea id="ws-desc" value={description} onChange={(e) => setDescription(e.target.value)} maxLength={1000} rows={2} />
      </div>
      <div className="grid gap-1.5">
        <Label htmlFor="ws-domain">Company email domain</Label>
        <Input id="ws-domain" value={domain} onChange={(e) => setDomain(e.target.value)} placeholder="drivesales.com" />
        <p className="text-xs text-muted-foreground">
          Only email addresses at this domain can have an account. Leave empty to turn the check off.
        </p>
      </div>
      <div>
        <Button type="submit" disabled={pending}>
          {pending ? "Saving…" : "Save workspace"}
        </Button>
      </div>
    </form>
  );
}
