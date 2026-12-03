"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { UserPlusIcon } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { createEmployee } from "./actions";
import { TempPasswordNotice } from "./temp-password-notice";

export function AddEmployeeDialog({ domain }: { domain: string | null }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [fullName, setFullName] = useState("");
  const [email, setEmail] = useState("");
  const [created, setCreated] = useState<{ email: string; password: string } | null>(null);
  const [pending, startTransition] = useTransition();

  function close(next: boolean) {
    setOpen(next);
    if (!next) {
      setCreated(null);
      setFullName("");
      setEmail("");
    }
  }

  return (
    <Dialog open={open} onOpenChange={close}>
      <DialogTrigger asChild>
        <Button>
          <UserPlusIcon /> Add employee
        </Button>
      </DialogTrigger>
      <DialogContent>
        {created ? (
          <div className="grid gap-4">
            <DialogHeader>
              <DialogTitle>Account created</DialogTitle>
            </DialogHeader>
            <TempPasswordNotice email={created.email} password={created.password} />
            <DialogFooter>
              <Button onClick={() => close(false)}>Done</Button>
            </DialogFooter>
          </div>
        ) : (
          <form
            className="grid gap-4"
            onSubmit={(e) => {
              e.preventDefault();
              startTransition(async () => {
                const res = await createEmployee({ fullName, email });
                if (!res.ok) {
                  toast.error(res.error);
                  return;
                }
                setCreated({ email: email.trim().toLowerCase(), password: res.data.tempPassword });
                router.refresh();
              });
            }}
          >
            <DialogHeader>
              <DialogTitle>Add an employee</DialogTitle>
              <DialogDescription>
                You&apos;ll get a temporary password to give them. New employees start as members: they can view every board and comment.
                Make them board administrators from a board&apos;s settings.
              </DialogDescription>
            </DialogHeader>
            <div className="grid gap-1.5">
              <Label htmlFor="emp-name">Full name</Label>
              <Input id="emp-name" value={fullName} onChange={(e) => setFullName(e.target.value)} required maxLength={120} />
            </div>
            <div className="grid gap-1.5">
              <Label htmlFor="emp-email">Work email</Label>
              <Input
                id="emp-email"
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                required
                placeholder={domain ? `name@${domain}` : "name@company.com"}
              />
            </div>
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => close(false)}>
                Cancel
              </Button>
              <Button type="submit" disabled={pending}>
                {pending ? "Creating…" : "Create account"}
              </Button>
            </DialogFooter>
          </form>
        )}
      </DialogContent>
    </Dialog>
  );
}
