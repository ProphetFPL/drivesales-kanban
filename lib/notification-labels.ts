import type { NotificationType } from "@/types/domain";

export const NOTIFICATION_LABELS: Record<NotificationType, { label: string; description: string; emailDefault: boolean }> = {
  card_assigned: { label: "Assigned to a card", description: "Someone assigns you to a card.", emailDefault: true },
  card_unassigned: { label: "Removed from a card", description: "Someone removes you from a card.", emailDefault: true },
  card_comment: { label: "New comment", description: "Someone comments on a card you're assigned to.", emailDefault: true },
  card_moved: { label: "Card moved", description: "A card you're assigned to moves to another list.", emailDefault: false },
  account_created: { label: "Account created", description: "Your account is created.", emailDefault: true },
};
