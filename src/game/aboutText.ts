import { SUPPORT_EMAIL } from "./links";

/** The short privacy notice shown inside the game. Keep it true to src/app/privacy. Plain ASCII for the bitmap font. */
export function aboutLines(native: boolean): string[] {
  const privacy = native
    ? [
        "THIS APP COLLECTS NO DATA.",
        "NO ACCOUNTS, NO ADS, NO ANALYTICS, NO TRACKING.",
        "CHARACTERS AND SETTINGS STAY ON THIS DEVICE.",
        "DELETE THE APP AND THEY GO WITH IT.",
      ]
    : [
        "GUESTS: PROGRESS STAYS IN THIS BROWSER.",
        "ACCOUNTS: WE KEEP YOUR EMAIL, NAME, A PASSWORD HASH",
        "AND YOUR SAVED GAMES. NEVER SOLD OR SHARED.",
        "NO ADS AND NO TRACKING ACROSS OTHER SITES.",
      ];
  return [...privacy, "", "HELP, BUG REPORTS AND DELETION REQUESTS:", SUPPORT_EMAIL.toUpperCase()];
}
