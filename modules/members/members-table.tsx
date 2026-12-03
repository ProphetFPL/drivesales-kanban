"use client";

import Link from "next/link";
import { useMemo, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { SearchIcon } from "lucide-react";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { NativeSelect } from "@/components/ui/select";
import { UserAvatar } from "@/components/ui/avatar";
import type { AppRole } from "@/types/domain";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { resetEmployeePassword, setEmployeeActive, setEmployeeRole } from "./actions";
import { TempPasswordNotice } from "./temp-password-notice";

export interface MemberRow {
  id: string;
  full_name: string;
  email: string;
  avatar_url: string | null;
  role: AppRole;
  is_active: boolean;
  created_at: string;
  boards: { id: string; name: string }[];
}

export function MembersTable({ members, isAdmin, currentUserId }: { members: MemberRow[]; isAdmin: boolean; currentUserId: string }) {
  const [q, setQ] = useState("");
  const [showInactive, setShowInactive] = useState(false);
  const filtered = useMemo(() => {
    const n = q.trim().toLowerCase();
    return members.filter(
      (m) => (showInactive || m.is_active) && (!n || m.full_name.toLowerCase().includes(n) || m.email.toLowerCase().includes(n)),
    );
  }, [members, q, showInactive]);
  const inactiveCount = members.filter((m) => !m.is_active).length;

  return (
    <div className="grid gap-4">
      <div className="flex flex-wrap items-center gap-3">
        <div className="relative w-full max-w-sm">
          <SearchIcon className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="Find an employee"
            className="pl-9"
            aria-label="Find an employee"
          />
        </div>
        {inactiveCount > 0 && (
          <label className="flex items-center gap-2 text-sm text-muted-foreground">
            <input type="checkbox" checked={showInactive} onChange={(e) => setShowInactive(e.target.checked)} />
            Show deactivated ({inactiveCount})
          </label>
        )}
      </div>
      <ul className="divide-y rounded-xl border bg-background">
        {filtered.map((m) => (
          <MemberItem key={m.id} member={m} isAdmin={isAdmin} isSelf={m.id === currentUserId} />
        ))}
        {!filtered.length && <li className="p-6 text-center text-sm text-muted-foreground">No employees match.</li>}
      </ul>
    </div>
  );
}

function MemberItem({ member, isAdmin, isSelf }: { member: MemberRow; isAdmin: boolean; isSelf: boolean }) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [newPassword, setNewPassword] = useState<string | null>(null);

  function resetPassword() {
    if (!window.confirm(`Give ${member.full_name} a new temporary password? Their current password stops working immediately.`)) return;
    startTransition(async () => {
      const res = await resetEmployeePassword({ userId: member.id });
      if (!res.ok) toast.error(res.error);
      else setNewPassword(res.data.tempPassword);
    });
  }

  function changeRole(role: AppRole) {
    startTransition(async () => {
      const res = await setEmployeeRole({ userId: member.id, role });
      if (!res.ok) toast.error(res.error);
      else toast.success(`${member.full_name} is now ${role === "workspace_admin" ? "a workspace admin" : "a member"}`);
      router.refresh();
    });
  }

  function toggleActive() {
    if (
      member.is_active &&
      !window.confirm(`Deactivate ${member.full_name}? They won't be able to sign in. Their comments and history are kept.`)
    )
      return;
    startTransition(async () => {
      const res = await setEmployeeActive({ userId: member.id, active: !member.is_active });
      if (!res.ok) toast.error(res.error);
      else toast.success(member.is_active ? "Account deactivated" : "Account reactivated");
      router.refresh();
    });
  }

  return (
    <li className="flex flex-col gap-3 p-4 sm:flex-row sm:items-center">
      <div className="flex min-w-0 flex-1 items-center gap-3">
        <UserAvatar person={member} className="size-10 text-sm ring-0" />
        <div className="min-w-0">
          <p className="flex flex-wrap items-center gap-2 font-medium">
            {member.full_name}
            {isSelf && <Badge variant="muted">You</Badge>}
            {member.role === "workspace_admin" && <Badge>Workspace admin</Badge>}
            {!member.is_active && <Badge variant="warning">Deactivated</Badge>}
          </p>
          <p className="truncate text-sm text-muted-foreground">{member.email}</p>
          {member.boards.length > 0 && (
            <p className="mt-0.5 text-xs text-muted-foreground">
              Board admin of{" "}
              {member.boards.map((b, i) => (
                <span key={b.id}>
                  {i > 0 && ", "}
                  <Link href={`/boards/${b.id}`} className="text-primary hover:underline">
                    {b.name}
                  </Link>
                </span>
              ))}
            </p>
          )}
        </div>
      </div>
      {isAdmin && (
        <div className="flex items-center gap-2">
          <NativeSelect
            aria-label={`Role of ${member.full_name}`}
            value={member.role}
            disabled={pending || !member.is_active}
            onChange={(e) => changeRole(e.target.value as AppRole)}
            className="h-8 w-44"
          >
            <option value="member">Member</option>
            <option value="workspace_admin">Workspace admin</option>
          </NativeSelect>
          {!isSelf && member.is_active && (
            <Button variant="outline" size="sm" disabled={pending} onClick={resetPassword}>
              Reset password
            </Button>
          )}
          {!isSelf && (
            <Button variant="outline" size="sm" disabled={pending} onClick={toggleActive}>
              {member.is_active ? "Deactivate" : "Reactivate"}
            </Button>
          )}
        </div>
      )}
      <Dialog open={newPassword !== null} onOpenChange={(o) => !o && setNewPassword(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>New temporary password</DialogTitle>
          </DialogHeader>
          {newPassword && <TempPasswordNotice email={member.email} password={newPassword} />}
          <DialogFooter>
            <Button onClick={() => setNewPassword(null)}>Done</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </li>
  );
}
