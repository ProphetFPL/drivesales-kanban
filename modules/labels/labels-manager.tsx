"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { PencilIcon, PlusIcon, Trash2Icon } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Card, CardHeader } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { LABEL_COLORS, labelClass } from "@/lib/labels";
import { cn } from "@/lib/utils";
import type { Label, LabelColor } from "@/types/domain";
import { createLabel, deleteLabel, updateLabel } from "./actions";

interface Draft {
  id: string | null;
  name: string;
  color: LabelColor;
  description: string;
}

export function LabelsManager({ boardId, labels }: { boardId: string; labels: Label[] }) {
  const router = useRouter();
  const [draft, setDraft] = useState<Draft | null>(null);
  const [pending, startTransition] = useTransition();

  function save() {
    if (!draft) return;
    startTransition(async () => {
      const res = draft.id
        ? await updateLabel({ labelId: draft.id, name: draft.name, color: draft.color, description: draft.description })
        : await createLabel({ boardId, name: draft.name, color: draft.color, description: draft.description });
      if (!res.ok) {
        toast.error(res.error);
        return;
      }
      setDraft(null);
      router.refresh();
    });
  }

  function remove(l: Label) {
    if (!window.confirm(`Delete the label “${l.name}”? It will be removed from every card on this board.`)) return;
    startTransition(async () => {
      const res = await deleteLabel({ labelId: l.id });
      if (!res.ok) toast.error(res.error);
      router.refresh();
    });
  }

  return (
    <Card>
      <CardHeader title="Labels" description="Labels help categorise cards on this board." />
      <ul className="grid gap-2">
        {labels.map((l) => (
          <li key={l.id} className="flex items-center gap-3">
            <span className={cn("min-w-24 rounded px-2 py-1 text-xs font-semibold", labelClass(l.color))}>{l.name}</span>
            <span className="flex-1 truncate text-sm text-muted-foreground">{l.description}</span>
            <Button
              variant="ghost"
              size="icon-sm"
              aria-label={`Edit ${l.name}`}
              onClick={() => setDraft({ id: l.id, name: l.name, color: l.color, description: l.description ?? "" })}
            >
              <PencilIcon />
            </Button>
            <Button variant="ghost" size="icon-sm" aria-label={`Delete ${l.name}`} disabled={pending} onClick={() => remove(l)}>
              <Trash2Icon />
            </Button>
          </li>
        ))}
        {!labels.length && <li className="text-sm text-muted-foreground">No labels yet.</li>}
      </ul>

      {draft ? (
        <div className="mt-4 grid gap-3 rounded-lg border p-3">
          <div className="grid gap-2 sm:grid-cols-2">
            <Input
              value={draft.name}
              onChange={(e) => setDraft({ ...draft, name: e.target.value })}
              placeholder="Name"
              maxLength={50}
              autoFocus
            />
            <Input
              value={draft.description}
              onChange={(e) => setDraft({ ...draft, description: e.target.value })}
              placeholder="Description (optional)"
              maxLength={500}
            />
          </div>
          <div className="flex flex-wrap gap-1.5" role="radiogroup" aria-label="Label colour">
            {LABEL_COLORS.map((c) => (
              <button
                key={c.value}
                type="button"
                role="radio"
                aria-checked={draft.color === c.value}
                aria-label={c.name}
                title={c.name}
                onClick={() => setDraft({ ...draft, color: c.value })}
                className={cn("size-7 rounded", c.swatch, draft.color === c.value && "ring-2 ring-foreground ring-offset-2")}
              />
            ))}
          </div>
          <div className="flex gap-2">
            <Button size="sm" onClick={save} disabled={pending || !draft.name.trim()}>
              {draft.id ? "Save label" : "Create label"}
            </Button>
            <Button size="sm" variant="ghost" onClick={() => setDraft(null)}>
              Cancel
            </Button>
          </div>
        </div>
      ) : (
        <Button
          variant="outline"
          size="sm"
          className="mt-4"
          onClick={() => setDraft({ id: null, name: "", color: "blue", description: "" })}
        >
          <PlusIcon /> New label
        </Button>
      )}
    </Card>
  );
}
