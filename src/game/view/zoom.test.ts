import { describe, expect, it } from "vitest";
import { PHONE_ZOOM, PinchTracker, ZOOM_MAX, ZOOM_MIN, clampZoom, defaultZoom } from "./zoom";

const two = (gap: number) => [{ id: 1, x: 100, y: 100 }, { id: 2, x: 100 + gap, y: 100 }];

describe("zoom", () => {
  it("starts phones closer in and leaves tablets and desktops alone", () => {
    expect(defaultZoom(true, 0.61)).toBe(PHONE_ZOOM);
    expect(defaultZoom(true, 1.15)).toBe(1);
    expect(defaultZoom(false, 0.61)).toBe(1);
  });

  it("clamps to the limits", () => {
    expect(clampZoom(0.01)).toBe(ZOOM_MIN);
    expect(clampZoom(40)).toBe(ZOOM_MAX);
    expect(clampZoom(NaN)).toBe(1);
  });

  it("scales with the spread of two fingers, from the zoom it started at", () => {
    const p = new PinchTracker();
    expect(p.update(two(100), 1)).toBeNull();
    expect(p.update(two(150), 1)).toBe(1.5);
    expect(p.update(two(50), 1.5)).toBe(0.5);
  });

  it("does nothing for one finger", () => {
    const p = new PinchTracker();
    expect(p.update([{ id: 1, x: 0, y: 0 }], 1)).toBeNull();
    expect(p.active).toBe(false);
  });

  it("stays active until every finger lifts", () => {
    const p = new PinchTracker();
    p.update(two(100), 1);
    p.update([{ id: 1, x: 100, y: 100 }], 1);
    expect(p.active).toBe(true);
    p.update([], 1);
    expect(p.active).toBe(false);
  });

  it("takes a new starting point when a different finger joins", () => {
    const p = new PinchTracker();
    p.update(two(100), 1);
    p.update([{ id: 1, x: 100, y: 100 }], 1);
    expect(p.update([{ id: 1, x: 100, y: 100 }, { id: 3, x: 400, y: 100 }], 1.2)).toBeNull();
  });
});
