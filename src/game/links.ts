/** The public pages both app stores require the game to link to from inside the app. */
export const PRIVACY_URL = "https://dungeon.civops.io/privacy";
export const SUPPORT_URL = "https://dungeon.civops.io/support";
export const SUPPORT_EMAIL = "admin@drawwise.ai";

/**
 * Open a page outside the game. In a browser that is a new tab; inside the Capacitor shells the same call hands the
 * address to the phone's own browser, so the game stays where it was. Call it from a tap or click.
 */
export function openExternal(url: string): void {
  globalThis.open?.(url, "_blank", "noopener");
}
