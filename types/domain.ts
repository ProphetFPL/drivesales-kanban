/**
 * Row types for the tables in supabase/migrations. Keep in sync with the
 * schema. (Once a Supabase project is linked, `npm run db:types` generates the
 * full typed client in src/types/database.generated.ts.)
 */

export type AppRole = "workspace_admin" | "member";

export type NotificationType = "card_assigned" | "card_unassigned" | "card_comment" | "card_moved" | "account_created";

export const NOTIFICATION_TYPES: NotificationType[] = ["card_assigned", "card_unassigned", "card_comment", "card_moved", "account_created"];

export type LabelColor = "green" | "yellow" | "orange" | "red" | "purple" | "blue" | "sky" | "lime" | "pink" | "gray";

export interface Profile {
  id: string;
  full_name: string;
  email: string;
  avatar_url: string | null;
  role: AppRole;
  is_active: boolean;
  must_change_password: boolean;
  created_at: string;
  updated_at: string;
}

export type Person = Pick<Profile, "id" | "full_name" | "avatar_url">;

export interface Workspace {
  id: string;
  name: string;
  description: string | null;
  allowed_email_domain: string | null;
}

export interface Board {
  id: string;
  workspace_id: string;
  name: string;
  description: string | null;
  created_by: string;
  created_at: string;
  updated_at: string;
}

export interface BoardSummary {
  id: string;
  name: string;
  description: string | null;
  created_at: string;
  updated_at: string;
  created_by: string;
  active_card_count: number;
  admins: Person[];
}

export interface BoardList {
  id: string;
  board_id: string;
  name: string;
  position: string;
  is_done_list: boolean;
}

export interface Label {
  id: string;
  board_id: string;
  name: string;
  color: LabelColor;
  description: string | null;
}

/** A card as shown on the Kanban board. */
export interface CardTile {
  id: string;
  board_id: string;
  list_id: string;
  title: string;
  position: string;
  has_description: boolean;
  completed_at: string | null;
  assignee_ids: string[];
  label_ids: string[];
  comment_count: number;
  attachment_count: number;
}

export interface CardDetail {
  id: string;
  board_id: string;
  list_id: string | null;
  title: string;
  description: TiptapDoc | null;
  position: string;
  is_archived: boolean;
  archived_at: string | null;
  completed_at: string | null;
  created_by: string;
  created_at: string;
  updated_at: string;
}

export interface TiptapDoc {
  type: "doc";
  content?: unknown[];
  [key: string]: unknown;
}

export interface Attachment {
  id: string;
  card_id: string;
  board_id: string;
  uploaded_by: string;
  file_name: string;
  file_path: string;
  file_type: string;
  file_size: number;
  created_at: string;
}

export interface Comment {
  id: string;
  card_id: string;
  user_id: string;
  content: string;
  created_at: string;
  updated_at: string;
}

export interface ActivityEntry {
  id: string;
  user_id: string | null;
  board_id: string;
  card_id: string | null;
  action_type: string;
  action_description: string;
  created_at: string;
}

export interface AppNotification {
  id: string;
  user_id: string;
  actor_id: string | null;
  type: NotificationType;
  title: string;
  message: string;
  related_card_id: string | null;
  related_board_id: string | null;
  is_read: boolean;
  created_at: string;
}

export interface NotificationPreference {
  user_id: string;
  notification_type: NotificationType;
  in_app_enabled: boolean;
  email_enabled: boolean;
}

export interface Template {
  id: string;
  name: string;
  description: string | null;
  template_lists: { id: string; name: string; position: number; is_done_list: boolean }[];
}

export interface BoardPermissions {
  is_workspace_admin: boolean;
  is_board_admin: boolean;
  can_manage: boolean;
}
