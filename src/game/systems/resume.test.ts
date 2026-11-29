import { describe, expect, it, vi } from "vitest";

vi.mock("../native", () => ({ isNativeApp: () => false }));

import { createResume } from "./resume";
import type { PlayerStats } from "../entities/Player";

const stats = { classKey: "thief", floor: 3, level: 2 } as unknown as PlayerStats;

function tab() {
  const data = new Map<string, string>();
  return {
    getItem: (k: string) => data.get(k) ?? null,
    setItem: (k: string, v: string) => void data.set(k, v),
    removeItem: (k: string) => void data.delete(k),
  };
}
const signedIn = (id: string | null) => async () => ({ ok: true, json: async () => (id ? { user: { id } } : null) });

describe("resume after a refresh", () => {
  it("hands the place back once, to the same player", async () => {
    const storage = tab();
    const before = createResume({ storage, fetch: signedIn("a") });
    await before.boot();
    before.write(2, stats, { floor: 3, tx: 10, ty: 12 });
    const after = createResume({ storage, fetch: signedIn("a") });
    expect(await after.boot()).toMatchObject({ slot: 2, at: { floor: 3, tx: 10, ty: 12 }, stats: { floor: 3 } });
    expect(await after.boot()).toBeNull();
  });

  it("drops the note once play carries on, but not before boot has read it", async () => {
    const storage = tab();
    const before = createResume({ storage, fetch: signedIn("a") });
    await before.boot();
    before.write(1, stats);
    createResume({ storage, fetch: signedIn("a") }).cameBack();
    expect(storage.getItem("dc-resume")).not.toBeNull();
    before.cameBack();
    expect(storage.getItem("dc-resume")).toBeNull();
  });

  it("never gives one account another's character, or a guest's", async () => {
    for (const [from, to] of [["a", "b"], [null, "a"], ["a", null]]) {
      const storage = tab();
      const before = createResume({ storage, fetch: signedIn(from) });
      await before.boot();
      before.write(1, stats);
      expect(await createResume({ storage, fetch: signedIn(to) }).boot(), `${from} to ${to}`).toBeNull();
    }
  });

  it("does nothing when the player is unknown, and forgets when cleared", async () => {
    const storage = tab();
    const lost = createResume({ storage, fetch: async () => { throw new Error("offline"); } });
    await lost.boot();
    lost.write(1, stats);
    expect(storage.getItem("dc-resume")).toBeNull();
    const known = createResume({ storage, fetch: signedIn(null) });
    await known.boot();
    known.write(1, stats);
    known.clear();
    expect(await known.boot()).toBeNull();
  });
});
