"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { PlusIcon } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { PeoplePicker } from "@/components/people-picker";
import { cn } from "@/lib/utils";
import type { Person, Template } from "@/types/domain";
import { createBoard } from "./actions";

export function CreateBoardDialog({ templates, people }: { templates: Template[]; people: Person[] }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [pending, startTransition] = useTransition();
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [templateId, setTemplateId] = useState<string | null>(templates[0]?.id ?? null);
  const [adminIds, setAdminIds] = useState<string[]>([]);

  function reset() {
    setName("");
    setDescription("");
    setTemplateId(templates[0]?.id ?? null);
    setAdminIds([]);
  }

  function submit(e: React.FormEvent) {
    e.preventDefault();
    startTransition(async () => {
      const res = await createBoard({ name, description, templateId, adminIds });
      if (!res.ok) {
        toast.error(res.error);
        return;
      }
      toast.success("Board created");
      setOpen(false);
      reset();
      router.push(`/boards/${res.data.id}`);
    });
  }

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button>
          <PlusIcon /> New board
        </Button>
      </DialogTrigger>
      <DialogContent className="max-w-xl">
        <form onSubmit={submit} className="grid gap-5">
          <DialogHeader>
            <DialogTitle>Create a board</DialogTitle>
            <DialogDescription>Start blank or from a template. You can change lists afterwards.</DialogDescription>
          </DialogHeader>

          <div className="grid gap-1.5">
            <Label htmlFor="board-name">Name</Label>
            <Input
              id="board-name"
              value={name}
              onChange={(e) => setName(e.target.value)}
              maxLength={100}
              required
              placeholder="e.g. Survey Team"
            />
          </div>
          <div className="grid gap-1.5">
            <Label htmlFor="board-desc">Description (optional)</Label>
            <Textarea id="board-desc" value={description} onChange={(e) => setDescription(e.target.value)} maxLength={2000} rows={2} />
          </div>

          <fieldset className="grid gap-2">
            <legend className="mb-1 text-sm font-medium">Starting lists</legend>
            <div className="grid gap-2 sm:grid-cols-2">
              <TemplateOption selected={templateId === null} onSelect={() => setTemplateId(null)} title="Blank board" subtitle="No lists" />
              {templates.map((t) => (
                <TemplateOption
                  key={t.id}
                  selected={templateId === t.id}
                  onSelect={() => setTemplateId(t.id)}
                  title={t.name}
                  subtitle={[...t.template_lists]
                    .sort((a, b) => a.position - b.position)
                    .map((l) => l.name)
                    .join(" → ")}
                />
              ))}
            </div>
          </fieldset>

          <div className="grid gap-1.5">
            <Label>Board administrators (optional)</Label>
            <p className="text-xs text-muted-foreground">
              They can manage cards, lists and labels on this board. Everyone can still view it.
            </p>
            <div className="rounded-md border p-2">
              <PeoplePicker
                people={people}
                selected={adminIds}
                onToggle={(id, next) => setAdminIds((cur) => (next ? [...cur, id] : cur.filter((x) => x !== id)))}
              />
            </div>
          </div>

          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => setOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" disabled={pending || !name.trim()}>
              {pending ? "Creating…" : "Create board"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

function TemplateOption({
  selected,
  onSelect,
  title,
  subtitle,
}: {
  selected: boolean;
  onSelect: () => void;
  title: string;
  subtitle: string;
}) {
  return (
    <button
      type="button"
      onClick={onSelect}
      aria-pressed={selected}
      className={cn(
        "rounded-lg border p-3 text-left transition hover:border-primary/50",
        selected ? "border-primary bg-primary/5 ring-1 ring-primary" : "bg-background",
      )}
    >
      <p className="text-sm font-medium">{title}</p>
      <p className="mt-0.5 line-clamp-2 text-xs text-muted-foreground">{subtitle}</p>
    </button>
  );
}
