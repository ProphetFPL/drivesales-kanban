"use client";

import { forwardRef } from "react";
import { AlignLeftIcon, CheckCircle2Icon, MessageSquareIcon, PaperclipIcon } from "lucide-react";
import { AvatarStack } from "@/components/ui/avatar";
import { labelClass } from "@/lib/labels";
import { cn } from "@/lib/utils";
import type { CardTile, Label, Person } from "@/types/domain";

export interface CardTileViewProps extends React.HTMLAttributes<HTMLDivElement> {
  card: CardTile;
  labelsById: Map<string, Label>;
  peopleById: Map<string, Person>;
  dragging?: boolean;
  overlay?: boolean;
}

/** The card as it appears on the board: labels, title, assignees, small indicators. */
export const CardTileView = forwardRef<HTMLDivElement, CardTileViewProps>(function CardTileView(
  { card, labelsById, peopleById, dragging, overlay, className, ...rest },
  ref,
) {
  const labels = card.label_ids.map((id) => labelsById.get(id)).filter((l): l is Label => Boolean(l));
  const assignees = card.assignee_ids.map((id) => peopleById.get(id)).filter((p): p is Person => Boolean(p));
  const hasFooter =
    card.has_description || card.comment_count > 0 || card.attachment_count > 0 || assignees.length > 0 || card.completed_at;

  return (
    <div
      ref={ref}
      className={cn(
        "group cursor-pointer select-none rounded-lg border border-transparent bg-background p-2.5 text-left shadow-[0_1px_1px_rgba(9,30,66,0.2)] outline-none transition hover:border-primary/40 focus-visible:ring-2 focus-visible:ring-ring",
        dragging && "opacity-40",
        overlay && "rotate-2 cursor-grabbing shadow-xl ring-1 ring-primary/30",
        className,
      )}
      {...rest}
    >
      {labels.length > 0 && (
        <div className="mb-1.5 flex flex-wrap gap-1">
          {labels.map((l) => (
            <span
              key={l.id}
              className={cn("max-w-full truncate rounded px-1.5 py-0.5 text-[0.68rem] font-semibold leading-none", labelClass(l.color))}
            >
              {l.name}
            </span>
          ))}
        </div>
      )}
      <p className="break-words text-sm leading-snug">{card.title}</p>
      {hasFooter && (
        <div className="mt-2 flex items-center gap-2.5 text-xs text-muted-foreground">
          {card.completed_at && (
            <span className="flex items-center gap-1 text-emerald-600" title="Completed">
              <CheckCircle2Icon className="size-3.5" />
            </span>
          )}
          {card.has_description && (
            <span title="Has a description">
              <AlignLeftIcon className="size-3.5" />
            </span>
          )}
          {card.comment_count > 0 && (
            <span className="flex items-center gap-1" title={`${card.comment_count} comments`}>
              <MessageSquareIcon className="size-3.5" />
              {card.comment_count}
            </span>
          )}
          {card.attachment_count > 0 && (
            <span className="flex items-center gap-1" title={`${card.attachment_count} attachments`}>
              <PaperclipIcon className="size-3.5" />
              {card.attachment_count}
            </span>
          )}
          {assignees.length > 0 && (
            <div className="ml-auto">
              <AvatarStack people={assignees} max={3} size="size-6" />
            </div>
          )}
        </div>
      )}
    </div>
  );
});
