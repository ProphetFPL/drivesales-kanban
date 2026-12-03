"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { ArrowDownIcon, ArrowUpIcon, CheckCircle2Icon, PencilIcon, PlusIcon, Trash2Icon, XIcon } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Checkbox } from "@/components/ui/checkbox";
import type { Template } from "@/types/domain";
import { deleteTemplate, saveTemplate } from "./actions";

interface Draft {
  id: string | null;
  name: string;
  description: string;
  lists: { key: string; name: string; isDoneList: boolean }[];
}

let keySeq = 0;
const newKey = () => `l${++keySeq}`;

function toDraft(t: Template): Draft {
  return {
    id: t.id,
    name: t.name,
    description: t.description ?? "",
    lists: [...t.template_lists]
      .sort((a, b) => a.position - b.position)
      .map((l) => ({ key: newKey(), name: l.name, isDoneList: l.is_done_list })),
  };
}

export function TemplatesManager({ templates }: { templates: Template[] }) {
  const router = useRouter();
  const [draft, setDraft] = useState<Draft | null>(null);
  const [pending, startTransition] = useTransition();

  function save() {
    if (!draft) return;
    startTransition(async () => {
      const res = await saveTemplate({
        templateId: draft.id,
        name: draft.name,
        description: draft.description,
        lists: draft.lists.map((l) => ({ name: l.name, isDoneList: l.isDoneList })),
      });
      if (!res.ok) {
        toast.error(res.error);
        return;
      }
      toast.success("Template saved");
      setDraft(null);
      router.refresh();
    });
  }

  function remove(t: Template) {
    if (!window.confirm(`Delete the template “${t.name}”? Boards already created from it are not affected.`)) return;
    startTransition(async () => {
      const res = await deleteTemplate({ templateId: t.id });
      if (!res.ok) toast.error(res.error);
      router.refresh();
    });
  }

  function updateList(i: number, patch: Partial<Draft["lists"][number]>) {
    setDraft((d) => (d ? { ...d, lists: d.lists.map((l, j) => (j === i ? { ...l, ...patch } : l)) } : d));
  }

  function moveList(i: number, dir: -1 | 1) {
    setDraft((d) => {
      if (!d) return d;
      const lists = [...d.lists];
      const j = i + dir;
      if (j < 0 || j >= lists.length) return d;
      [lists[i], lists[j]] = [lists[j], lists[i]];
      return { ...d, lists };
    });
  }

  if (draft) {
    return (
      <Card className="grid gap-4">
        <h2 className="font-semibold">{draft.id ? "Edit template" : "New template"}</h2>
        <div className="grid gap-1.5">
          <Label htmlFor="t-name">Name</Label>
          <Input id="t-name" value={draft.name} onChange={(e) => setDraft({ ...draft, name: e.target.value })} maxLength={100} autoFocus />
        </div>
        <div className="grid gap-1.5">
          <Label htmlFor="t-desc">Description</Label>
          <Textarea
            id="t-desc"
            value={draft.description}
            onChange={(e) => setDraft({ ...draft, description: e.target.value })}
            maxLength={1000}
            rows={2}
          />
        </div>
        <div className="grid gap-2">
          <Label>Lists, in order</Label>
          <ol className="grid gap-2">
            {draft.lists.map((l, i) => (
              <li key={l.key} className="flex items-center gap-2">
                <span className="w-5 text-right text-xs text-muted-foreground">{i + 1}.</span>
                <Input
                  value={l.name}
                  onChange={(e) => updateList(i, { name: e.target.value })}
                  maxLength={100}
                  className="h-8"
                  aria-label={`List ${i + 1} name`}
                />
                <label
                  className="flex shrink-0 items-center gap-1.5 text-xs text-muted-foreground"
                  title="Cards in this list count as completed"
                >
                  <Checkbox checked={l.isDoneList} onCheckedChange={(v) => updateList(i, { isDoneList: v === true })} />
                  Completed
                </label>
                <Button variant="ghost" size="icon-sm" aria-label="Move up" disabled={i === 0} onClick={() => moveList(i, -1)}>
                  <ArrowUpIcon />
                </Button>
                <Button
                  variant="ghost"
                  size="icon-sm"
                  aria-label="Move down"
                  disabled={i === draft.lists.length - 1}
                  onClick={() => moveList(i, 1)}
                >
                  <ArrowDownIcon />
                </Button>
                <Button
                  variant="ghost"
                  size="icon-sm"
                  aria-label="Remove list"
                  disabled={draft.lists.length === 1}
                  onClick={() => setDraft({ ...draft, lists: draft.lists.filter((_, j) => j !== i) })}
                >
                  <XIcon />
                </Button>
              </li>
            ))}
          </ol>
          <div>
            <Button
              variant="outline"
              size="sm"
              disabled={draft.lists.length >= 30}
              onClick={() => setDraft({ ...draft, lists: [...draft.lists, { key: newKey(), name: "", isDoneList: false }] })}
            >
              <PlusIcon /> Add list
            </Button>
          </div>
        </div>
        <div className="flex gap-2 border-t pt-4">
          <Button onClick={save} disabled={pending || !draft.name.trim() || draft.lists.some((l) => !l.name.trim())}>
            {pending ? "Saving…" : "Save template"}
          </Button>
          <Button variant="ghost" onClick={() => setDraft(null)}>
            Cancel
          </Button>
        </div>
      </Card>
    );
  }

  return (
    <div className="grid gap-4">
      <div>
        <Button
          onClick={() =>
            setDraft({
              id: null,
              name: "",
              description: "",
              lists: [
                { key: newKey(), name: "To Do", isDoneList: false },
                { key: newKey(), name: "Completed", isDoneList: true },
              ],
            })
          }
        >
          <PlusIcon /> New template
        </Button>
      </div>
      <ul className="grid gap-3">
        {templates.map((t) => (
          <li key={t.id}>
            <Card className="flex flex-col gap-3 sm:flex-row sm:items-center">
              <div className="min-w-0 flex-1">
                <p className="font-semibold">{t.name}</p>
                {t.description && <p className="text-sm text-muted-foreground">{t.description}</p>}
                <p className="mt-1 flex flex-wrap items-center gap-1 text-xs text-muted-foreground">
                  {[...t.template_lists]
                    .sort((a, b) => a.position - b.position)
                    .map((l, i) => (
                      <span key={l.id} className="flex items-center gap-1">
                        {i > 0 && "→"}
                        <span className="rounded bg-muted px-1.5 py-0.5">{l.name}</span>
                        {l.is_done_list && <CheckCircle2Icon className="size-3 text-emerald-600" />}
                      </span>
                    ))}
                </p>
              </div>
              <div className="flex gap-1">
                <Button variant="outline" size="sm" onClick={() => setDraft(toDraft(t))}>
                  <PencilIcon /> Edit
                </Button>
                <Button variant="ghost" size="sm" disabled={pending} onClick={() => remove(t)}>
                  <Trash2Icon /> Delete
                </Button>
              </div>
            </Card>
          </li>
        ))}
        {!templates.length && <li className="text-sm text-muted-foreground">No templates yet.</li>}
      </ul>
    </div>
  );
}
