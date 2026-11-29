import { describe, expect, it } from "vitest";
import { STICK, ThumbStick, stickDirection, type StickPointer } from "./thumbStick";

const finger = (id = 1, x = 200, y = 400, downTime = 1): StickPointer => ({ id, x, y, isDown: true, downTime });

describe("ThumbStick", () => {
  it("a quick tap is a tap, not a stick", () => {
    const s = new ThumbStick();
    const f = finger();
    expect(s.press(f, 0)).toBe("tracked");
    expect(s.update(16).engaged).toBe(false);
    f.isDown = false;
    const frame = s.update(120);
    expect(frame.taps).toEqual([{ x: 200, y: 400 }]);
    expect(frame.engaged).toBe(false);
    expect(s.update(136).taps).toEqual([]);
  });

  it("a thumb held still brings the stick up under it, standing", () => {
    const s = new ThumbStick();
    s.press(finger(), 0);
    expect(s.update(STICK.holdMs - 10).engaged).toBe(false);
    const frame = s.update(STICK.holdMs);
    expect(frame).toMatchObject({ engaged: true, started: true, dir: null });
    expect(s.view()).toEqual({ x: 200, y: 400, kx: 200, ky: 400 });
  });

  it("a slow tap that never drags still counts", () => {
    const s = new ThumbStick();
    const f = finger();
    s.press(f, 0);
    s.update(300);
    f.isDown = false;
    const frame = s.update(450);
    expect(frame.ended).toBe(true);
    expect(frame.taps).toHaveLength(1);
  });

  it("a long hold let go is not a tap", () => {
    const s = new ThumbStick();
    const f = finger();
    s.press(f, 0);
    s.update(500);
    f.isDown = false;
    expect(s.update(STICK.tapMaxMs + 50).taps).toEqual([]);
  });

  it("dragging steers at once, and letting go stops without walking anywhere", () => {
    const s = new ThumbStick();
    const f = finger();
    s.press(f, 0);
    f.x = 240;
    const frame = s.update(50);
    expect(frame).toMatchObject({ engaged: true, dir: { x: 1, y: 0 } });
    f.isDown = false;
    const end = s.update(80);
    expect(end).toMatchObject({ engaged: false, ended: true, dir: null, taps: [] });
    expect(s.view()).toBeNull();
  });

  it("a swipe lifted between two frames is not a tap", () => {
    const s = new ThumbStick();
    const f = finger();
    s.press(f, 0);
    f.x = 300;
    f.isDown = false;
    expect(s.update(30).taps).toEqual([]);
  });

  it("the base trails a thumb that goes past the rim, so reversing is quick", () => {
    const s = new ThumbStick();
    const f = finger();
    s.press(f, 0);
    f.x = 400;
    s.update(300);
    expect(s.view()).toEqual({ x: 400 - STICK.radius, y: 400, kx: 400, ky: 400 });
    f.x = 400 - STICK.radius - 30;
    expect(s.update(316).dir).toEqual({ x: -1, y: 0 });
  });

  it("a press that already acted (a monster) needs a drag to become a stick and is never a tap", () => {
    const s = new ThumbStick();
    const f = finger();
    s.press(f, 0, { acts: true });
    expect(s.update(1000).engaged).toBe(false);
    f.y = 340;
    expect(s.update(1016).dir).toEqual({ x: 0, y: -1 });
    const g = finger(2);
    const t = new ThumbStick();
    t.press(g, 0, { acts: true });
    g.isDown = false;
    expect(t.update(50).taps).toEqual([]);
  });

  it("a press on a see-through panel can steer but never walks on a tap", () => {
    const s = new ThumbStick();
    const f = finger();
    s.press(f, 0, { tappable: false });
    f.isDown = false;
    expect(s.update(50).taps).toEqual([]);
  });

  it("two fingers down together are a pinch: no stick, no tap", () => {
    const s = new ThumbStick();
    const a = finger(1);
    s.press(a, 0);
    a.x = 150;
    s.update(60);
    expect(s.press(finger(2, 600, 300), 100)).toBe("gesture");
    expect(s.update(116)).toMatchObject({ engaged: false, ended: true, taps: [] });
    expect(s.pointerId).toBeNull();
  });

  it("a second finger beside a resting thumb is still a pinch", () => {
    const s = new ThumbStick();
    s.press(finger(1), 0);
    s.update(900);
    expect(s.press(finger(2, 600, 300), 1000)).toBe("gesture");
  });

  it("while the thumb is walking, another finger is extra and the pinch ignores the stick", () => {
    const s = new ThumbStick();
    const a = finger(1);
    s.press(a, 0);
    a.x = 260;
    s.update(100);
    expect(s.pointerId).toBeNull();
    s.update(400);
    expect(s.pointerId).toBe(1);
    expect(s.press(finger(2, 600, 300), 500)).toBe("extra");
    expect(s.update(516).engaged).toBe(true);
  });

  it("a second tap before the next frame keeps the first one", () => {
    const s = new ThumbStick();
    const a = finger(1);
    s.press(a, 0);
    a.isDown = false;
    const b = finger(2, 500, 200);
    expect(s.press(b, 10)).toBe("tracked");
    b.isDown = false;
    expect(s.update(20).taps).toEqual([{ x: 200, y: 400 }, { x: 500, y: 200 }]);
  });

  it("a tap reports the spot it was aimed at when pressed, even if the view has moved since", () => {
    const s = new ThumbStick();
    const f = finger();
    const spot = { x: 900, y: 50 };
    s.press(f, 0, { aim: spot });
    spot.x = 0; // the caller may reuse its vector
    f.isDown = false;
    expect(s.update(100).taps).toEqual([{ x: 900, y: 50 }]);
  });

  it("reset forgets a finger that is still down", () => {
    const s = new ThumbStick();
    const f = finger();
    s.press(f, 0);
    s.reset();
    f.x = 300;
    expect(s.update(500)).toMatchObject({ engaged: false, ended: false, taps: [] });
  });
});

describe("stickDirection", () => {
  it("rests inside the dead zone", () => {
    expect(stickDirection(STICK.dead - 1, 0)).toBeNull();
  });
  it("straightens a nearly straight lean and leaves a diagonal alone", () => {
    expect(stickDirection(100, 15)).toEqual({ x: 1, y: 0 });
    expect(stickDirection(-8, -100)).toEqual({ x: 0, y: -1 });
    const d = stickDirection(50, 50)!;
    expect(d.x).toBeCloseTo(Math.SQRT1_2);
    expect(d.y).toBeCloseTo(Math.SQRT1_2);
  });
});
