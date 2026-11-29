import { describe, expect, it } from "vitest";
import { isSnapshotStale } from "@/utils/formatters";

describe("snapshot freshness", () => {
  it("marks snapshots stale only when they are more than two hours old", () => {
    const nowMs = Date.parse("2026-11-28T15:30:00.000Z");
    const twoHoursMs = 2 * 60 * 60 * 1000;

    expect(isSnapshotStale(new Date(nowMs - twoHoursMs).toISOString(), nowMs)).toBe(false);
    expect(isSnapshotStale(new Date(nowMs - twoHoursMs - 1).toISOString(), nowMs)).toBe(true);
  });
});
