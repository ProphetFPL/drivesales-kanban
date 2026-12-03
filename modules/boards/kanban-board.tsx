"use client";

import { useMemo, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import {
  DndContext,
  DragOverlay,
  KeyboardSensor,
  MeasuringStrategy,
  PointerSensor,
  TouchSensor,
  closestCenter,
  closestCorners,
  useSensor,
  useSensors,
  type CollisionDetection,
  type DragEndEvent,
  type DragOverEvent,
  type DragStartEvent,
} from "@dnd-kit/core";
import { SortableContext, arrayMove, horizontalListSortingStrategy, sortableKeyboardCoordinates } from "@dnd-kit/sortable";
import { KanbanSquareIcon } from "lucide-react";
import { toast } from "sonner";
import { EmptyState } from "@/components/ui/empty-state";
import { positionBetween } from "@/lib/positions";
import { comparePositions } from "@/lib/utils";
import type { Label, Person } from "@/types/domain";
import { moveCard } from "@/modules/cards/actions";
import { updateList } from "@/modules/lists/actions";
import { CardTileView } from "@/modules/cards/card-tile";
import { boardKey, type BoardData } from "./board-data";
import { AddListComposer, ListColumn } from "./list-column";

type Columns = Record<string, string[]>; // list id -> ordered card ids

const LIST_PREFIX = "list:";
const listDndId = (id: string) => `${LIST_PREFIX}${id}`;

function buildColumns(data: BoardData): Columns {
  const cols: Columns = {};
  for (const l of data.lists) cols[l.id] = [];
  for (const c of [...data.cards].sort((a, b) => comparePositions(a.position, b.position))) {
    (cols[c.list_id] ??= []).push(c.id);
  }
  return cols;
}

function findContainer(id: string, cols: Columns): string | undefined {
  if (id.startsWith(LIST_PREFIX)) return id.slice(LIST_PREFIX.length);
  return Object.keys(cols).find((k) => cols[k].includes(id));
}

export function KanbanBoard({
  data,
  peopleById,
  canManage,
  onOpenCard,
}: {
  data: BoardData;
  peopleById: Map<string, Person>;
  canManage: boolean;
  onOpenCard: (cardId: string) => void;
}) {
  const qc = useQueryClient();
  const key = boardKey(data.board.id);
  const [activeCardId, setActiveCardId] = useState<string | null>(null);
  const [activeListId, setActiveListId] = useState<string | null>(null);
  const [dragColumns, setDragColumns] = useState<Columns | null>(null);

  const serverColumns = useMemo(() => buildColumns(data), [data]);
  const columns = dragColumns ?? serverColumns;
  const cardsById = useMemo(() => new Map(data.cards.map((c) => [c.id, c])), [data.cards]);
  const labelsById = useMemo(() => new Map<string, Label>(data.labels.map((l) => [l.id, l])), [data.labels]);
  const listDndIds = useMemo(() => data.lists.map((l) => listDndId(l.id)), [data.lists]);

  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 6 } }),
    useSensor(TouchSensor, { activationConstraint: { delay: 200, tolerance: 6 } }),
    // Space picks up / drops (Enter is kept for opening a card).
    useSensor(KeyboardSensor, {
      coordinateGetter: sortableKeyboardCoordinates,
      keyboardCodes: { start: ["Space"], cancel: ["Escape"], end: ["Space"] },
    }),
  );

  // Lists only collide with lists; cards collide with cards and list bodies.
  const collisionDetection: CollisionDetection = (args) => {
    if (args.active.data.current?.type === "list") {
      return closestCenter({
        ...args,
        droppableContainers: args.droppableContainers.filter((c) => c.data.current?.type === "list"),
      });
    }
    return closestCorners(args);
  };

  function onDragStart(e: DragStartEvent) {
    const type = e.active.data.current?.type;
    if (type === "card") {
      setActiveCardId(String(e.active.id));
      setDragColumns(serverColumns);
    } else if (type === "list") {
      setActiveListId(String(e.active.id).slice(LIST_PREFIX.length));
    }
  }

  function onDragOver(e: DragOverEvent) {
    const { active, over } = e;
    if (!over || active.data.current?.type !== "card") return;
    const activeId = String(active.id);
    const overId = String(over.id);

    setDragColumns((prev) => {
      const cols = prev ?? serverColumns;
      const from = findContainer(activeId, cols);
      const to = findContainer(overId, cols);
      if (!from || !to || from === to) return prev;

      const toItems = [...cols[to]];
      let index = overId.startsWith(LIST_PREFIX) ? toItems.length : toItems.indexOf(overId);
      if (!overId.startsWith(LIST_PREFIX)) {
        const translated = active.rect.current.translated;
        const below = translated && translated.top > over.rect.top + over.rect.height / 2;
        if (below) index += 1;
      }
      if (index < 0) index = toItems.length;
      toItems.splice(index, 0, activeId);
      return { ...cols, [from]: cols[from].filter((id) => id !== activeId), [to]: toItems };
    });
  }

  function resetDrag() {
    setActiveCardId(null);
    setActiveListId(null);
    setDragColumns(null);
  }

  async function onDragEnd(e: DragEndEvent) {
    const { active, over } = e;
    const type = active.data.current?.type;

    if (type === "list") {
      resetDrag();
      if (!over) return;
      const fromIndex = data.lists.findIndex((l) => listDndId(l.id) === active.id);
      const toIndex = data.lists.findIndex((l) => listDndId(l.id) === over.id);
      if (fromIndex < 0 || toIndex < 0 || fromIndex === toIndex) return;
      const reordered = arrayMove(data.lists, fromIndex, toIndex);
      const moved = reordered[toIndex];
      const position = positionBetween(reordered[toIndex - 1]?.position, reordered[toIndex + 1]?.position);
      qc.setQueryData<BoardData>(key, (old) =>
        old ? { ...old, lists: reordered.map((l) => (l.id === moved.id ? { ...l, position } : l)) } : old,
      );
      const res = await updateList({ listId: moved.id, position });
      if (!res.ok) toast.error(res.error);
      qc.invalidateQueries({ queryKey: key });
      return;
    }

    if (type !== "card") {
      resetDrag();
      return;
    }

    const activeId = String(active.id);
    const cols = { ...(dragColumns ?? serverColumns) };
    const container = findContainer(activeId, cols);
    if (!over || !container) {
      resetDrag();
      return;
    }

    const overId = String(over.id);
    const overContainer = findContainer(overId, cols);
    if (overContainer === container && !overId.startsWith(LIST_PREFIX)) {
      const oldIndex = cols[container].indexOf(activeId);
      const newIndex = cols[container].indexOf(overId);
      if (oldIndex !== newIndex && newIndex >= 0) cols[container] = arrayMove(cols[container], oldIndex, newIndex);
    }

    const ids = cols[container];
    const idx = ids.indexOf(activeId);
    const prev = idx > 0 ? cardsById.get(ids[idx - 1]) : undefined;
    const next = idx < ids.length - 1 ? cardsById.get(ids[idx + 1]) : undefined;
    const original = cardsById.get(activeId);
    resetDrag();
    if (!original) return;

    const originalIds = serverColumns[original.list_id] ?? [];
    const oi = originalIds.indexOf(activeId);
    const unchanged = original.list_id === container && originalIds[oi - 1] === prev?.id && originalIds[oi + 1] === next?.id;
    if (unchanged) return;

    const position = positionBetween(prev?.position, next?.position);
    const targetList = data.lists.find((l) => l.id === container);
    qc.setQueryData<BoardData>(key, (old) =>
      old
        ? {
            ...old,
            cards: old.cards
              .map((c) =>
                c.id === activeId
                  ? {
                      ...c,
                      list_id: container,
                      position,
                      completed_at: targetList?.is_done_list ? (c.list_id === container ? c.completed_at : new Date().toISOString()) : null,
                    }
                  : c,
              )
              .sort((a, b) => comparePositions(a.position, b.position)),
          }
        : old,
    );

    const res = await moveCard({ cardId: activeId, listId: container, position });
    if (!res.ok) toast.error(res.error);
    qc.invalidateQueries({ queryKey: key });
  }

  const activeCard = activeCardId ? cardsById.get(activeCardId) : undefined;
  const activeList = activeListId ? data.lists.find((l) => l.id === activeListId) : undefined;

  return (
    <DndContext
      id={`board-${data.board.id}`} // stable ids so server and client HTML match
      sensors={sensors}
      collisionDetection={collisionDetection}
      measuring={{ droppable: { strategy: MeasuringStrategy.Always } }}
      onDragStart={onDragStart}
      onDragOver={onDragOver}
      onDragEnd={onDragEnd}
      onDragCancel={resetDrag}
      accessibility={{
        screenReaderInstructions: {
          draggable:
            "To pick up a card or list, press space. Use the arrow keys to move it, space to drop, escape to cancel. Press enter to open a card.",
        },
      }}
    >
      <div className="board-scroll flex min-h-0 flex-1 items-start gap-3 overflow-x-auto p-3 sm:p-4">
        <SortableContext items={listDndIds} strategy={horizontalListSortingStrategy}>
          {data.lists.map((list) => (
            <ListColumn
              key={list.id}
              list={list}
              dndId={listDndId(list.id)}
              cardIds={columns[list.id] ?? []}
              cardsById={cardsById}
              labelsById={labelsById}
              peopleById={peopleById}
              canManage={canManage}
              activeCardId={activeCardId}
              boardId={data.board.id}
              onOpenCard={onOpenCard}
            />
          ))}
        </SortableContext>

        {canManage ? (
          <AddListComposer boardId={data.board.id} lists={data.lists} />
        ) : (
          !data.lists.length && (
            <EmptyState
              icon={KanbanSquareIcon}
              title="This board has no lists yet"
              description="A board administrator can add lists."
              className="w-80 bg-background"
            />
          )
        )}
      </div>

      <DragOverlay dropAnimation={{ duration: 180, easing: "ease-out" }}>
        {activeCard ? (
          <CardTileView card={activeCard} labelsById={labelsById} peopleById={peopleById} overlay className="w-[17rem]" />
        ) : activeList ? (
          <div className="w-72 rotate-2 rounded-xl bg-list p-3 shadow-xl">
            <p className="text-sm font-semibold">{activeList.name}</p>
            <p className="mt-1 text-xs text-muted-foreground">{(serverColumns[activeList.id] ?? []).length} cards</p>
          </div>
        ) : null}
      </DragOverlay>
    </DndContext>
  );
}
