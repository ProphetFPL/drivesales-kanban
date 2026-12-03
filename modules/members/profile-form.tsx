"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { updateMyName } from "./actions";

export function ProfileForm({ fullName }: { fullName: string }) {
  const router = useRouter();
  const [name, setName] = useState(fullName);
  const [pending, startTransition] = useTransition();
  return (
    <form
      className="flex flex-col gap-3 sm:flex-row sm:items-end"
      onSubmit={(e) => {
        e.preventDefault();
        startTransition(async () => {
          const res = await updateMyName({ fullName: name });
          if (!res.ok) toast.error(res.error);
          else {
            toast.success("Name saved");
            router.refresh();
          }
        });
      }}
    >
      <div className="grid flex-1 gap-1.5">
        <Label htmlFor="full-name">Display name</Label>
        <Input id="full-name" value={name} onChange={(e) => setName(e.target.value)} maxLength={120} required />
      </div>
      <Button type="submit" disabled={pending || name.trim() === fullName}>
        Save
      </Button>
    </form>
  );
}
