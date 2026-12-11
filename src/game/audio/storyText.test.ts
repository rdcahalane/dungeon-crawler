import { describe, expect, it, beforeEach } from "vitest";
import { setStoryText, storyTextShown, STORY_TEXT_KEY } from "./storyText";

const store = new Map<string, string>();
beforeEach(() => {
  store.clear();
  (globalThis as unknown as { window: unknown }).window = {
    localStorage: { getItem: (k: string) => store.get(k) ?? null, setItem: (k: string, v: string) => void store.set(k, v) },
  };
});

describe("story text switch", () => {
  it("is on by default", () => { expect(storyTextShown()).toBe(true); });
  it("remembers off and on", () => {
    setStoryText(false);
    expect(store.get(STORY_TEXT_KEY)).toBe("off");
    expect(storyTextShown()).toBe(false);
    setStoryText(true);
    expect(storyTextShown()).toBe(true);
  });
});
