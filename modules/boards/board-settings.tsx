"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { UserMinusIcon, UserPlusIcon } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Card, CardHeader } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { UserAvatar } from "@/components/ui/avatar";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { PeoplePicker } from "@/components/people-picker";
import {
  AlertDialog,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
import type { Board, Person } from "@/types/domain";
import { addBoardAdmin, deleteBoard, removeBoardAdmin, updateBoard } from "./actions";

export function BoardDetailsForm({ board }: { board: Board }) {
  const router = useRouter();
  const [name, setName] = useState(board.name);
  const [description, setDescription] = useState(board.description ?? "");
  const [pending, startTransition] = useTransition();

  return (
    <Card>
      <CardHeader title="Details" />
      <form
        className="grid gap-4"
        onSubmit={(e) => {
          e.preventDefault();
          startTransition(async () => {
            const res = await updateBoard({ boardId: board.id, name, description });
            if (!res.ok) toast.error(res.error);
            else {
              toast.success("Board saved");
              router.refresh();
            }
          });
        }}
      >
        <div className="grid gap-1.5">
          <Label htmlFor="name">Name</Label>
          <Input id="name" value={name} onChange={(e) => setName(e.target.value)} maxLength={100} required />
        </div>
        <div className="grid gap-1.5">
          <Label htmlFor="description">Description</Label>
          <Textarea id="description" value={description} onChange={(e) => setDescription(e.target.value)} maxLength={2000} rows={3} />
        </div>
        <div>
          <Button type="submit" disabled={pending}>
            {pending ? "Saving…" : "Save changes"}
          </Button>
        </div>
      </form>
    </Card>
  );
}

export function BoardAdminsManager({
  boardId,
  adminIds,
  people,
  canEdit,
}: {
  boardId: string;
  adminIds: string[];
  people: Person[];
  canEdit: boolean;
}) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const byId = new Map(people.map((p) => [p.id, p]));
  const admins = adminIds.map((id) => byId.get(id)).filter((p): p is Person => Boolean(p));

  function toggle(userId: string, on: boolean) {
    startTransition(async () => {
      const res = on ? await addBoardAdmin({ boardId, userId }) : await removeBoardAdmin({ boardId, userId });
      if (!res.ok) toast.error(res.error);
      router.refresh();
    });
  }

  return (
    <Card>
      <CardHeader
        title="Board administrators"
        description="Board administrators manage cards, lists, labels and attachments on this board. Everyone can still view it and comment."
      />
      <ul className="grid gap-2">
        {admins.map((p) => (
          <li key={p.id} className="flex items-center gap-3">
            <UserAvatar person={p} className="size-8 text-xs ring-0" />
            <span className="flex-1 text-sm">{p.full_name}</span>
            {canEdit && (
              <Button variant="ghost" size="sm" disabled={pending} onClick={() => toggle(p.id, false)}>
                <UserMinusIcon /> Remove
              </Button>
            )}
          </li>
        ))}
        {!admins.length && (
          <li className="text-sm text-muted-foreground">No board administrators. Workspace administrators manage this board.</li>
        )}
      </ul>
      {canEdit ? (
        <Popover>
          <PopoverTrigger asChild>
            <Button variant="outline" size="sm" className="mt-4">
              <UserPlusIcon /> Appoint administrators
            </Button>
          </PopoverTrigger>
          <PopoverContent>
            <PeoplePicker people={people} selected={adminIds} disabled={pending} onToggle={toggle} />
          </PopoverContent>
        </Popover>
      ) : (
        <p className="mt-3 text-xs text-muted-foreground">Only workspace administrators can appoint or remove board administrators.</p>
      )}
    </Card>
  );
}

export function DeleteBoardSection({ boardId, boardName }: { boardId: string; boardName: string }) {
  const router = useRouter();
  const [confirm, setConfirm] = useState("");
  const [pending, startTransition] = useTransition();

  return (
    <Card className="border-destructive/40">
      <CardHeader
        title="Delete this board"
        description="Permanently deletes the board with all its lists, cards, comments, labels and files. This can't be undone. To keep history, archive cards instead."
      />
      <AlertDialog>
        <AlertDialogTrigger asChild>
          <Button variant="destructive">Delete board…</Button>
        </AlertDialogTrigger>
        <AlertDialogContent>
          <AlertDialogTitle>Delete “{boardName}” permanently?</AlertDialogTitle>
          <AlertDialogDescription>
            Everything on this board will be deleted, including archived cards and uploaded files. Type the board name to confirm.
          </AlertDialogDescription>
          <Input value={confirm} onChange={(e) => setConfirm(e.target.value)} placeholder={boardName} aria-label="Board name" />
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <Button
              variant="destructive"
              disabled={pending || confirm.trim() !== boardName.trim()}
              onClick={() =>
                startTransition(async () => {
                  const res = await deleteBoard({ boardId, confirmName: confirm });
                  if (!res.ok) {
                    toast.error(res.error);
                    return;
                  }
                  toast.success("Board deleted");
                  router.push("/boards");
                })
              }
            >
              {pending ? "Deleting…" : "Delete permanently"}
            </Button>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </Card>
  );
}
