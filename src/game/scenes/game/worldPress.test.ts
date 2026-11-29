import { describe, expect, it } from "vitest";
import { WorldPress } from "./worldPress";

describe("WorldPress", () => {
  it("ignores a held button the world never received", () => {
    // The HUD keeps a press on its own buttons: nothing is taken, so nothing steers.
    const press = new WorldPress<{ isDown: boolean; downTime: number }>();
    expect(press.held).toBe(false);
    expect(press.pointer).toBeNull();
  });

  it("follows an accepted press until it lifts", () => {
    const finger = { isDown: true, downTime: 100 };
    const press = new WorldPress<typeof finger>();
    press.take(finger);
    expect(press.held).toBe(true);
    finger.isDown = false;
    expect(press.held).toBe(false);
    expect(press.pointer).toBe(finger); // a tap that already lifted still has an aim point
  });

  it("does not adopt a later press by the same mouse on a HUD button", () => {
    const mouse = { isDown: true, downTime: 100 };
    const press = new WorldPress<typeof mouse>();
    press.take(mouse);
    mouse.downTime = 900; // released, then pressed again on a button the world never heard about
    expect(press.held).toBe(false);
  });

  it("stays dropped", () => {
    const finger = { isDown: true, downTime: 1 };
    const press = new WorldPress<typeof finger>();
    press.take(finger);
    press.drop();
    expect(press.held).toBe(false);
  });
});
