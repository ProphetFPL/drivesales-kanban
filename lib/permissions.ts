import type { BoardPermissions, Profile } from "@/types/domain";

/**
 * UI-side mirror of the database rules, used ONLY to decide which controls to
 * show. The database (RLS) enforces the same rules on every request.
 */
export type BoardAction =
  | "edit_cards"
  | "manage_lists"
  | "manage_labels"
  | "manage_attachments"
  | "edit_board"
  | "appoint_board_admins"
  | "delete_board"
  | "view_activity"
  | "comment";

export function can(user: Pick<Profile, "role">, perms: BoardPermissions, action: BoardAction): boolean {
  const wsAdmin = user.role === "workspace_admin" || perms.is_workspace_admin;
  switch (action) {
    case "comment":
      return true;
    case "appoint_board_admins":
    case "delete_board":
      return wsAdmin;
    default:
      return wsAdmin || perms.can_manage;
  }
}
