"use client";

import { useMemo, useState } from "react";
import { CheckIcon } from "lucide-react";
import { Input } from "@/components/ui/input";
import { UserAvatar } from "@/components/ui/avatar";
import { cn } from "@/lib/utils";
import type { Person } from "@/types/domain";

/** Searchable checklist of employees. */
export function PeoplePicker({
  people,
  selected,
  onToggle,
  disabled,
}: {
  people: Person[];
  selected: string[];
  onToggle: (id: string, next: boolean) => void;
  disabled?: boolean;
}) {
  const [q, setQ] = useState("");
  const filtered = useMemo(() => {
    const n = q.trim().toLowerCase();
    return n ? people.filter((p) => p.full_name.toLowerCase().includes(n)) : people;
  }, [people, q]);

  return (
    <div className="grid gap-2">
      <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search employees" className="h-8" autoFocus />
      <ul className="max-h-60 overflow-y-auto" role="listbox" aria-multiselectable="true">
        {filtered.map((p) => {
          const isOn = selected.includes(p.id);
          return (
            <li key={p.id}>
              <button
                type="button"
                role="option"
                aria-selected={isOn}
                disabled={disabled}
                onClick={() => onToggle(p.id, !isOn)}
                className={cn(
                  "flex w-full items-center gap-2 rounded-md px-2 py-1.5 text-left text-sm hover:bg-muted disabled:opacity-50",
                  isOn && "bg-primary/5",
                )}
              >
                <UserAvatar person={p} className="size-6 text-[0.65rem]" />
                <span className="flex-1 truncate">{p.full_name}</span>
                {isOn && <CheckIcon className="size-4 text-primary" />}
              </button>
            </li>
          );
        })}
        {!filtered.length && <li className="px-2 py-3 text-center text-sm text-muted-foreground">No employees found</li>}
      </ul>
    </div>
  );
}
