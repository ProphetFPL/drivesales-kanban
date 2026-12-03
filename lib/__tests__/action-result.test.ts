import { describe, expect, it } from "vitest";
import { friendlyError } from "@/lib/action-result";

describe("friendlyError", () => {
  it("hides raw RLS errors behind a permission message", () => {
    expect(friendlyError({ code: "42501", message: 'new row violates row-level security policy for table "cards"' })).toBe(
      "You don't have permission to do that.",
    );
  });
  it("keeps our own readable permission messages", () => {
    expect(friendlyError({ code: "42501", message: "Only workspace administrators can create boards." })).toBe(
      "Only workspace administrators can create boards.",
    );
  });
  it("passes through business-rule messages raised by the database", () => {
    expect(friendlyError({ code: "P0001", message: "This list still has cards." })).toBe("This list still has cards.");
  });
  it("maps constraint errors to plain language", () => {
    expect(friendlyError({ code: "23505", message: "duplicate key" })).toBe("That already exists.");
    expect(friendlyError({ code: "23514", message: "check" })).toBe("Some of the values aren't valid.");
  });
  it("falls back for unknown errors", () => {
    expect(friendlyError({ code: "XX000", message: "boom" }, "Couldn't save.")).toBe("Couldn't save.");
    expect(friendlyError(null)).toMatch(/try again/);
  });
});
