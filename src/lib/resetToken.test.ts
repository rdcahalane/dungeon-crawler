import { describe, expect, it } from "vitest";
import { RESET_TTL_MS, checkResetToken, makeResetToken, resetTokenUserId } from "./resetToken";

const user = { id: "user1", passwordHash: "old-hash" };
const token = makeResetToken(user, "secret", 1000);

describe("reset tokens", () => {
  it("works for its own account until it expires", () => {
    expect(resetTokenUserId(token)).toBe("user1");
    expect(checkResetToken(token, user, "secret", 1000)).toBe(true);
    expect(checkResetToken(token, user, "secret", 1000 + RESET_TTL_MS)).toBe(true);
    expect(checkResetToken(token, user, "secret", 1001 + RESET_TTL_MS)).toBe(false);
  });

  it("dies once the password has changed", () => {
    expect(checkResetToken(token, { ...user, passwordHash: "new-hash" }, "secret", 1000)).toBe(false);
  });

  it("refuses another account, another secret, a stretched expiry and junk", () => {
    expect(checkResetToken(token, { ...user, id: "user2" }, "secret", 1000)).toBe(false);
    expect(checkResetToken(token, user, "other", 1000)).toBe(false);
    const [id, exp, sig] = token.split(".");
    expect(checkResetToken(`${id}.${Number(exp) + 1}.${sig}`, user, "secret", 1000)).toBe(false);
    for (const junk of ["", "a.b", "user1..", `${id}.${exp}.x`]) {
      expect(checkResetToken(junk, user, "secret", 1000), junk).toBe(false);
    }
  });
});
