"use client";

import { useState, useTransition } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { CheckIcon, PlusIcon } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { LABEL_COLORS, labelClass } from "@/lib/labels";
import { cn } from "@/lib/utils";
import type { Label, LabelColor } from "@/types/domain";
import { boardKey } from "@/modules/boards/board-data";
import { createLabel } from "./actions";

/** Toggle a card's labels, or create a new board label on the spot. */
export function LabelPicker({
  boardId,
  labels,
  selected,
  onToggle,
}: {
  boardId: string;
  labels: Label[];
  selected: string[];
  onToggle: (labelId: string, on: boolean) => void;
}) {
  const qc = useQueryClient();
  const [creating, setCreating] = useState(false);
  const [name, setName] = useState("");
  const [color, setColor] = useState<LabelColor>("blue");
  const [pending, startTransition] = useTransition();

  function create() {
    startTransition(async () => {
      const res = await createLabel({ boardId, name, color });
      if (!res.ok) {
        toast.error(res.error);
        return;
      }
      await qc.invalidateQueries({ queryKey: boardKey(boardId) });
      onToggle(res.data.id, true);
      setName("");
      setCreating(false);
    });
  }

  return (
    <div className="grid gap-2">
      <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">Labels</p>
      <ul className="grid max-h-56 gap-1 overflow-y-auto">
        {labels.map((l) => {
          const on = selected.includes(l.id);
          return (
            <li key={l.id}>
              <button
                type="button"
                onClick={() => onToggle(l.id, !on)}
                aria-pressed={on}
                className="flex w-full items-center gap-2 rounded-md p-1 text-left hover:bg-muted"
              >
                <span className={cn("flex-1 truncate rounded px-2 py-1 text-xs font-semibold", labelClass(l.color))}>{l.name}</span>
                <CheckIcon className={cn("size-4 text-primary", !on && "invisible")} />
              </button>
            </li>
          );
        })}
        {!labels.length && <li className="text-sm text-muted-foreground">This board has no labels yet.</li>}
      </ul>
      {creating ? (
        <div className="grid gap-2 border-t pt-2">
          <Input value={name} onChange={(e) => setName(e.target.value)} placeholder="Label name" maxLength={50} autoFocus className="h-8" />
          <div className="flex flex-wrap gap-1.5" role="radiogroup" aria-label="Label colour">
            {LABEL_COLORS.map((c) => (
              <button
                key={c.value}
                type="button"
                role="radio"
                aria-checked={color === c.value}
                aria-label={c.name}
                title={c.name}
                onClick={() => setColor(c.value)}
                className={cn("size-6 rounded", c.swatch, color === c.value && "ring-2 ring-foreground ring-offset-1")}
              />
            ))}
          </div>
          <div className="flex gap-2">
            <Button size="sm" onClick={create} disabled={pending || !name.trim()}>
              Create
            </Button>
            <Button size="sm" variant="ghost" onClick={() => setCreating(false)}>
              Cancel
            </Button>
          </div>
        </div>
      ) : (
        <Button variant="ghost" size="sm" className="justify-start" onClick={() => setCreating(true)}>
          <PlusIcon /> Create a new label
        </Button>
      )}
    </div>
  );
}
