import { describe, expect, it } from "vitest";
import { createSendLimit, PER_ADDRESS_MS, PER_HOUR } from "./sendLimit";

describe("reset email limit", () => {
  it("sends one per address, then again after the wait", () => {
    const limit = createSendLimit();
    expect(limit.take("a", 0)).toBe("send");
    expect(limit.take("a", 1000)).toBe("just-sent");
    expect(limit.take("a", PER_ADDRESS_MS)).toBe("send");
  });

  it("stops everyone at the hourly ceiling, and opens again an hour on", () => {
    const limit = createSendLimit();
    for (let i = 0; i < PER_HOUR; i++) expect(limit.take(`u${i}`, 0)).toBe("send");
    expect(limit.take("late", 1000)).toBe("busy");
    expect(limit.take("late", 60 * 60 * 1000)).toBe("send");
  });

  it("lets a failed send be tried again", () => {
    const limit = createSendLimit();
    limit.take("a", 0);
    limit.undo("a");
    expect(limit.take("a", 1)).toBe("send");
  });
});
