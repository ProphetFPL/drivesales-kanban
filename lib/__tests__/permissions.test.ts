import { describe, expect, it } from "vitest";
import { can } from "@/lib/permissions";

const viewer = { role: "member" as const };
const wsAdmin = { role: "workspace_admin" as const };
const none = { is_workspace_admin: false, is_board_admin: false, can_manage: false };
const boardAdmin = { is_workspace_admin: false, is_board_admin: true, can_manage: true };

describe("UI permission mirror", () => {
  it("viewers can only comment", () => {
    expect(can(viewer, none, "comment")).toBe(true);
    for (const a of ["edit_cards", "manage_lists", "manage_labels", "manage_attachments", "edit_board", "delete_board"] as const) {
      expect(can(viewer, none, a)).toBe(false);
    }
  });
  it("board admins manage their board but cannot delete it or appoint admins", () => {
    expect(can(viewer, boardAdmin, "edit_cards")).toBe(true);
    expect(can(viewer, boardAdmin, "manage_lists")).toBe(true);
    expect(can(viewer, boardAdmin, "delete_board")).toBe(false);
    expect(can(viewer, boardAdmin, "appoint_board_admins")).toBe(false);
  });
  it("workspace admins can do everything", () => {
    expect(can(wsAdmin, none, "delete_board")).toBe(true);
    expect(can(wsAdmin, none, "edit_cards")).toBe(true);
  });
});
