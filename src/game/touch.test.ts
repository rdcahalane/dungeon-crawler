import { describe, expect, it, vi } from "vitest";
import { KEY_TABLE, SWING_REPEAT_MS, buildKeyInit, detectTouch, holdSwings, keySpecFor, pressAction, tapAction, TAP_HOLD_MS, type TouchAction } from "./touch";
import { PAD_BOTTOM, PAD_BTN_H, PAD_BTN_W, padButtons, padRect } from "./scenes/ui/touchPadLayout";

describe("detectTouch", () => {
  const phone = { search: "", maxTouchPoints: 5, coarsePointer: true };
  const desktop = { search: "", maxTouchPoints: 0, coarsePointer: false };

  it("follows the device by default", () => {
    expect(detectTouch(phone)).toBe(true);
    expect(detectTouch(desktop)).toBe(false);
    expect(detectTouch({ ...desktop, coarsePointer: true })).toBe(true);
    expect(detectTouch({ ...desktop, maxTouchPoints: 1 })).toBe(true);
  });

  it("?touch=1 forces it on and ?touch=0 forces it off", () => {
    expect(detectTouch({ ...desktop, search: "?touch=1" })).toBe(true);
    expect(detectTouch({ ...phone, search: "?touch=0" })).toBe(false);
    expect(detectTouch({ ...desktop, search: "?quick=fighter&touch=1&floor=3" })).toBe(true);
    expect(detectTouch({ ...phone, search: "?floor=3&touch=0" })).toBe(false);
  });

  it("ignores values that are not 0 or 1", () => {
    expect(detectTouch({ ...desktop, search: "?touch=yes" })).toBe(false);
    expect(detectTouch({ ...phone, search: "?touch=2" })).toBe(true);
    expect(detectTouch({ ...desktop, search: "?touchy=1" })).toBe(false);
  });
});

describe("key table", () => {
  const entries = Object.entries(KEY_TABLE) as Array<[TouchAction, { key: string; code: string; keyCode: number }]>;

  it("gives the keys the game reads", () => {
    const want: Record<string, [string, number]> = {
      attack: ["Space", 32], use: ["KeyE", 69], search: ["KeyG", 71], pole: ["KeyP", 80], listen: ["KeyL", 76],
      camp: ["KeyR", 82], turn: ["KeyT", 84], disarm: ["KeyX", 88], potion: ["KeyF", 70], menu: ["Escape", 27],
      voice: ["KeyV", 86], hearAgain: ["KeyZ", 90], inventory: ["KeyI", 73], spellbook: ["KeyB", 66], map: ["KeyM", 77],
      spell1: ["Digit1", 49], spell4: ["Digit4", 52], crt: ["F2", 113], sound: ["KeyN", 78],
    };
    for (const [action, [code, keyCode]] of Object.entries(want)) {
      expect(keySpecFor(action as TouchAction)).toMatchObject({ code, keyCode });
    }
  });

  it("is consistent: letter keys agree across key, code and keyCode, and no two actions share a key", () => {
    for (const [, s] of entries) {
      if (/^Key[A-Z]$/.test(s.code)) {
        expect(s.key).toBe(s.code.slice(3).toLowerCase());
        expect(s.keyCode).toBe(s.code.charCodeAt(3));
      }
      if (/^Digit\d$/.test(s.code)) {
        expect(s.key).toBe(s.code.slice(5));
        expect(s.keyCode).toBe(s.code.charCodeAt(5));
      }
    }
    expect(new Set(entries.map(([, s]) => s.code)).size).toBe(entries.length);
  });

  it("builds an init that bubbles and carries keyCode and which", () => {
    const init = buildKeyInit(KEY_TABLE.use);
    expect(init).toMatchObject({ key: "e", code: "KeyE", keyCode: 69, which: 69, bubbles: true, repeat: false });
  });
});

describe("dispatch", () => {
  class FakeKeyEvent {
    type: string;
    key: string; code: string; keyCode: number; which: number;
    constructor(type: string, init: { key: string; code: string; keyCode: number; which: number }) {
      this.type = type; this.key = init.key; this.code = init.code; this.keyCode = init.keyCode; this.which = init.which;
    }
  }

  it("presses down on the call and up on release, once", () => {
    const g = globalThis as unknown as { KeyboardEvent?: unknown };
    const saved = g.KeyboardEvent;
    g.KeyboardEvent = FakeKeyEvent;
    try {
      const seen: FakeKeyEvent[] = [];
      const target = { dispatchEvent: (e: Event) => { seen.push(e as unknown as FakeKeyEvent); return true; } };
      const release = pressAction("attack", target);
      expect(seen.map((e) => e.type)).toEqual(["keydown"]);
      expect(seen[0]).toMatchObject({ code: "Space", keyCode: 32, which: 32 });
      release();
      release();
      expect(seen.map((e) => e.type)).toEqual(["keydown", "keyup"]);
    } finally {
      g.KeyboardEvent = saved;
    }
  });

  it("a tap lifts the key after the hold time", async () => {
    const g = globalThis as unknown as { KeyboardEvent?: unknown };
    const saved = g.KeyboardEvent;
    g.KeyboardEvent = FakeKeyEvent;
    try {
      const seen: string[] = [];
      tapAction("search", { dispatchEvent: (e: Event) => { seen.push((e as unknown as FakeKeyEvent).type); return true; } });
      expect(seen).toEqual(["keydown"]);
      await new Promise((r) => setTimeout(r, TAP_HOLD_MS + 40));
      expect(seen).toEqual(["keydown", "keyup"]);
    } finally {
      g.KeyboardEvent = saved;
    }
  });
});

describe("a held attack", () => {
  it("keeps pressing afresh until let go, and ends with the key up", () => {
    vi.useFakeTimers();
    vi.stubGlobal("KeyboardEvent", class {
      keyCode = 32; which = 32;
      constructor(readonly type: string) {}
    });
    try {
      const seen: string[] = [];
      const target = { dispatchEvent: (e: Event) => { seen.push(e.type); return true; } };
      const letGo = holdSwings("attack", target);
      expect(seen).toEqual(["keydown"]);
      vi.advanceTimersByTime(SWING_REPEAT_MS + TAP_HOLD_MS);
      expect(seen).toEqual(["keydown", "keyup", "keydown"]);
      // Let go between a lift and the next press: no key comes down afterwards.
      vi.advanceTimersByTime(SWING_REPEAT_MS - TAP_HOLD_MS);
      letGo();
      vi.advanceTimersByTime(SWING_REPEAT_MS * 3);
      expect(seen).toEqual(["keydown", "keyup", "keydown", "keyup"]);
    } finally {
      vi.unstubAllGlobals();
      vi.useRealTimers();
    }
  });
});

describe("pad layout with the attack stick beside the game", () => {
  it("drops ATTACK and slides the bottom row into its corner", () => {
    const pad = padButtons("dungeon", "cleric", true);
    expect(pad.some((b) => b.id === "attack")).toBe(false);
    const at = (id: string) => pad.find((b) => b.id === id);
    expect(at("use")).toMatchObject({ col: 0, row: 0 });
    expect(at("potion")).toMatchObject({ col: 1, row: 0 });
    expect(at("search")).toMatchObject({ col: 0, row: 1 });
    expect(new Set(pad.map((b) => `${b.col},${b.row}`)).size).toBe(pad.length);
    // The layout the next screen without a bar gets is untouched.
    expect(padButtons("dungeon", "cleric").find((b) => b.id === "use")).toMatchObject({ col: 1, row: 0 });
  });

  it("leaves the tavern pad alone", () => {
    expect(padButtons("tavern", "fighter", true)).toEqual(padButtons("tavern", "fighter"));
  });
});

describe("pad layout", () => {
  it("shows the spec's buttons, and only the class buttons for the class", () => {
    const ids = (cls?: string): string[] => padButtons("dungeon", cls).map((b) => b.id).sort();
    const base = ["attack", "camp", "listen", "menu", "pole", "potion", "search", "use"];
    expect(ids("fighter")).toEqual(base);
    expect(ids("wizard")).toEqual(base);
    expect(ids("cleric")).toEqual([...base, "turn"].sort());
    expect(ids("thief")).toEqual([...base, "disarm"].sort());
  });

  it("every button is at least 72 game pixels across, in a grid with no overlap, inside the screen and above the zoom row", () => {
    expect(PAD_BTN_W).toBeGreaterThanOrEqual(72);
    expect(PAD_BTN_H).toBeGreaterThanOrEqual(72);
    for (const cls of ["fighter", "cleric", "thief"]) {
      const rects = padButtons("dungeon", cls).map((b) => padRect(b.col, b.row));
      for (const r of rects) {
        expect(r.x).toBeGreaterThanOrEqual(0);
        expect(r.x + r.w).toBeLessThanOrEqual(960);
        expect(r.y + r.h).toBeLessThanOrEqual(PAD_BOTTOM);
        expect(r.y).toBeGreaterThanOrEqual(170); // under the objective panel
      }
      for (let i = 0; i < rects.length; i++) {
        for (let j = i + 1; j < rects.length; j++) {
          const a = rects[i], b = rects[j];
          const apart = a.x + a.w <= b.x || b.x + b.w <= a.x || a.y + a.h <= b.y || b.y + b.h <= a.y;
          expect(apart).toBe(true);
        }
      }
    }
  });

  it("only attack is held, and the tavern shows talk and menu", () => {
    expect(padButtons("dungeon", "fighter").filter((b) => b.hold).map((b) => b.id)).toEqual(["attack"]);
    expect(padButtons("tavern", "fighter").map((b) => b.id).sort()).toEqual(["menu", "use"]);
  });
});

describe("phone hints and the compact pad", () => {
  it("names the USE button on touch and E on a keyboard", async () => {
    const { useKeyLabel } = await import("./touch");
    expect(useKeyLabel(true)).toBe("USE");
    expect(useKeyLabel(false)).toBe("E");
  });

  it("mechanism prompts take the key label", async () => {
    const { promptFor } = await import("./scenes/game/MechVerbs");
    const lever = { kind: "lever" } as unknown as Parameters<typeof promptFor>[0];
    const rt = { on: false } as unknown as Parameters<typeof promptFor>[1];
    expect(promptFor(lever, rt, false)).toBe("E: pull");
    expect(promptFor(lever, rt, false, "USE")).toBe("USE: pull");
  });

  it("compact keeps only the bottom row, and the toggle sits above the top visible row", async () => {
    const { visibleInCompact, padToggleRect, PAD_TOGGLE_H, PAD_GAP } = await import("./scenes/ui/touchPadLayout");
    const compact = padButtons("dungeon", "fighter").filter(visibleInCompact).map((b) => b.id).sort();
    expect(compact).toEqual(["attack", "potion", "use"]);
    const full = padToggleRect(false);
    const small = padToggleRect(true);
    expect(full.y + PAD_TOGGLE_H + PAD_GAP).toBe(padRect(0, 2).y);
    expect(small.y + PAD_TOGGLE_H + PAD_GAP).toBe(padRect(0, 0).y);
    expect(small.y).toBeGreaterThan(full.y);
    expect(full.y).toBeGreaterThan(0);
  });
});

describe("panel close button on a touch screen", async () => {
  const { closeButtonRect, hitsButton, TOUCH_CLOSE_PAD } = await import("./scenes/ui/closeButton");
  const inv = { x: 40, y: 32, w: 880, h: 584 };
  it("is wider and labelled CLOSE on touch, the small X with a mouse", () => {
    expect(closeButtonRect(inv, true).text).toBe("CLOSE");
    expect(closeButtonRect(inv, true).w).toBeGreaterThan(closeButtonRect(inv, false).w * 3);
    expect(closeButtonRect(inv, false).text).toBe("X");
  });
  it("counts a near miss as a hit when padded", () => {
    const c = { ...closeButtonRect(inv, true), pad: TOUCH_CLOSE_PAD };
    expect(hitsButton(c, c.x - 10, c.y - 10)).toBe(true);
    expect(hitsButton(c, c.x + c.w + 15, c.y + c.h + 15)).toBe(true);
    expect(hitsButton({ ...c, pad: 0 }, c.x - 10, c.y - 10)).toBe(false);
  });
});

describe("the action button's verb in the dungeon", async () => {
  const { dungeonActVerb } = await import("./scenes/ui/touchPadLayout");
  const none = { chestDist: Infinity, mechDist: Infinity, mechVerb: null, pickup: false, stairsVerb: null };
  it("is null with nothing in reach", () => expect(dungeonActVerb(none)).toBeNull());
  it("names the nearer of a chest and a mechanism", () => {
    expect(dungeonActVerb({ ...none, chestDist: 10 })).toBe("OPEN");
    expect(dungeonActVerb({ ...none, chestDist: 30, mechDist: 10, mechVerb: "pull" })).toBe("PULL");
    expect(dungeonActVerb({ ...none, chestDist: 10, mechDist: 30, mechVerb: "pull" })).toBe("OPEN");
  });
  it("then something on the floor, then the stairs", () => {
    expect(dungeonActVerb({ ...none, pickup: true, stairsVerb: "DOWN" })).toBe("TAKE");
    expect(dungeonActVerb({ ...none, stairsVerb: "DOWN" })).toBe("DOWN");
  });
});
