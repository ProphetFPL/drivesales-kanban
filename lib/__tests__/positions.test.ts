import { describe, expect, it } from "vitest";
import { positionAtEnd, positionAtStart, positionBetween, POSITION_PATTERN } from "@/lib/positions";
import { comparePositions } from "@/lib/utils";

describe("fractional positions", () => {
  it("creates a key between two neighbours", () => {
    const a = positionBetween(null, null);
    const c = positionBetween(a, null);
    const b = positionBetween(a, c);
    expect(comparePositions(a, b)).toBe(-1);
    expect(comparePositions(b, c)).toBe(-1);
  });

  it("matches the database's initial keys (a0, a1, ...)", () => {
    expect(positionBetween(null, null)).toBe("a0");
    expect(positionBetween("a0", null)).toBe("a1");
  });

  it("only produces characters allowed by the database check", () => {
    let prev: string | null = null;
    for (let i = 0; i < 200; i++) {
      const next = positionBetween(prev, null);
      expect(next).toMatch(POSITION_PATTERN);
      prev = next;
    }
  });

  it("stays ordered when inserting repeatedly between the same two items", () => {
    const lo = "a0";
    let hi = "a1";
    for (let i = 0; i < 50; i++) {
      const mid = positionBetween(lo, hi);
      expect(comparePositions(lo, mid)).toBe(-1);
      expect(comparePositions(mid, hi)).toBe(-1);
      hi = mid;
    }
  });

  it("falls back gracefully when neighbours are equal (concurrent inserts)", () => {
    const key = positionBetween("a1", "a1");
    expect(comparePositions(key, "a1")).toBe(1);
  });

  it("appends and prepends relative to existing items", () => {
    const items = [{ position: "a3" }, { position: "a1" }, { position: "a2" }];
    expect(comparePositions(positionAtEnd(items), "a3")).toBe(1);
    expect(comparePositions(positionAtStart(items), "a1")).toBe(-1);
    expect(positionAtEnd([])).toBe("a0");
  });
});
