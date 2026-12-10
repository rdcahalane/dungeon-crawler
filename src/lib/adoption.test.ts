import { describe, it, expect } from "vitest";
import { computeAdoption, isoWeekStart } from "./adoption";

const d = (s: string) => new Date(s);
const NOW = d("2026-12-10T12:00:00Z"); // Thursday

const users = [
  { id: "u-secret-1", createdAt: d("2026-11-02T10:00:00Z") },
  { id: "u-secret-2", createdAt: d("2026-12-01T10:00:00Z") },
  { id: "u-secret-3", createdAt: d("2026-12-08T10:00:00Z") },
  { id: "u-secret-4", createdAt: d("2026-11-20T10:00:00Z") },
];
const saves = [
  { userId: "u-secret-1", floor: 12, playtime: 7200, createdAt: d("2026-11-02T11:00:00Z"), updatedAt: d("2026-12-09T11:00:00Z") },
  { userId: "u-secret-1", floor: 3, playtime: 3600, createdAt: d("2026-11-03T11:00:00Z"), updatedAt: d("2026-11-03T12:00:00Z") },
  { userId: "u-secret-2", floor: 1, playtime: 1800, createdAt: d("2026-12-01T11:00:00Z"), updatedAt: d("2026-12-01T11:30:00Z") },
  { userId: "u-secret-3", floor: 5, playtime: 5400, createdAt: d("2026-12-08T11:00:00Z"), updatedAt: d("2026-12-09T11:00:00Z") },
];

describe("isoWeekStart", () => {
  it("returns Monday 00:00 UTC", () => {
    expect(isoWeekStart(d("2026-12-10T12:00:00Z")).toISOString()).toBe("2026-12-07T00:00:00.000Z");
    expect(isoWeekStart(d("2026-12-06T23:59:00Z")).toISOString()).toBe("2026-11-30T00:00:00.000Z");
  });
});

describe("computeAdoption", () => {
  const r = computeAdoption(users, saves, NOW);

  it("counts accounts and signup windows", () => {
    expect(r.totalAccounts).toBe(4);
    expect(r.newLast7).toBe(1);
    expect(r.newLast14).toBe(2);
    expect(r.newPrior14).toBe(1); // Nov 20 is 20 days ago
    expect(r.newLast30).toBe(3);
  });

  it("fills empty weeks and keeps a running total", () => {
    expect(r.weeks[0].weekStart).toBe("2026-11-02");
    expect(r.weeks.at(-1)!.weekStart).toBe("2026-12-07");
    expect(r.weeks).toHaveLength(6);
    const empty = r.weeks.find((w) => w.weekStart === "2026-11-09")!;
    expect(empty.signups).toBe(0);
    expect(empty.cumulative).toBe(1);
    expect(r.weeks.at(-1)!.cumulative).toBe(4);
  });

  it("counts players, activity and floor buckets per player", () => {
    expect(r.playersWhoSaved).toBe(3);
    expect(r.active7).toBe(2);
    expect(r.active30).toBe(3);
    const f = Object.fromEntries(r.floorDistribution.map((b) => [b.label, b.players]));
    expect(f["1"]).toBe(1);
    expect(f["4-6"]).toBe(1);
    expect(f["11-15"]).toBe(1); // deepest save per player, not the shallow one
    expect(r.weeks.at(-1)!.activePlayers).toBe(2);
  });

  it("computes playtime and retention", () => {
    expect(r.totalPlaytimeHours).toBe(5); // 3h + 0.5h + 1.5h + 0 shallow
    expect(r.medianPlaytimeHours).toBe(1.5);
    expect(r.retention).toEqual({ eligible: 3, returned: 2, rate: 66.7 });
  });

  it("never contains an email, a name or a user id", () => {
    const json = JSON.stringify(r);
    expect(json).not.toContain("u-secret");
    expect(json).not.toMatch(/@/);
    expect(Object.keys(r)).not.toContain("email");
  });

  it("handles empty input", () => {
    const e = computeAdoption([], [], NOW);
    expect(e.totalAccounts).toBe(0);
    expect(e.weeks).toEqual([]);
    expect(e.retention.rate).toBeNull();
    expect(e.medianPlaytimeHours).toBe(0);
  });
});
