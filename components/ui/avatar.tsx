"use client";

import * as React from "react";
import { Avatar as AvatarPrimitive } from "radix-ui";
import { cn, initials } from "@/lib/utils";

const COLORS = [
  "bg-blue-600",
  "bg-emerald-600",
  "bg-violet-600",
  "bg-amber-600",
  "bg-rose-600",
  "bg-cyan-600",
  "bg-indigo-600",
  "bg-teal-600",
];

function colorFor(id: string) {
  let h = 0;
  for (let i = 0; i < id.length; i++) h = (h * 31 + id.charCodeAt(i)) >>> 0;
  return COLORS[h % COLORS.length];
}

export function UserAvatar({
  person,
  className,
}: {
  person: { id: string; full_name: string; avatar_url?: string | null } | undefined;
  className?: string;
}) {
  const name = person?.full_name ?? "Unknown";
  return (
    <AvatarPrimitive.Root
      title={name}
      className={cn("relative flex size-8 shrink-0 overflow-hidden rounded-full ring-2 ring-background", className)}
    >
      {person?.avatar_url && (
        <AvatarPrimitive.Image
          src={person.avatar_url}
          alt={name}
          referrerPolicy="no-referrer"
          className="aspect-square size-full object-cover"
        />
      )}
      <AvatarPrimitive.Fallback
        delayMs={person?.avatar_url ? 400 : 0}
        className={cn("flex size-full items-center justify-center text-[0.7em] font-semibold text-white", colorFor(person?.id ?? name))}
      >
        {initials(name)}
      </AvatarPrimitive.Fallback>
    </AvatarPrimitive.Root>
  );
}

export function AvatarStack({
  people,
  max = 4,
  size = "size-7",
}: {
  people: { id: string; full_name: string; avatar_url?: string | null }[];
  max?: number;
  size?: string;
}) {
  const shown = people.slice(0, max);
  const extra = people.length - shown.length;
  return (
    <div className="flex -space-x-1">
      {shown.map((p) => (
        <UserAvatar key={p.id} person={p} className={cn(size, "text-xs")} />
      ))}
      {extra > 0 && (
        <span
          className={cn(size, "flex items-center justify-center rounded-full bg-muted text-[0.65rem] font-semibold ring-2 ring-background")}
        >
          +{extra}
        </span>
      )}
    </div>
  );
}
