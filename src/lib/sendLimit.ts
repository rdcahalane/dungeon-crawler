/**
 * How often reset emails may go out: one per address in a while, and a ceiling for everyone per hour, so the button
 * cannot be used to flood an inbox. Held in memory; the game runs as a single server process.
 */
export const PER_ADDRESS_MS = 2 * 60 * 1000;
export const PER_HOUR = 20;
const HOUR_MS = 60 * 60 * 1000;

export type Verdict = "send" | "just-sent" | "busy";

export function createSendLimit() {
  let sent: { key: string; at: number }[] = [];
  return {
    /** "send" also records the send; call `undo` if it then fails. */
    take(key: string, now = Date.now()): Verdict {
      sent = sent.filter(s => now - s.at < HOUR_MS);
      if (sent.some(s => s.key === key && now - s.at < PER_ADDRESS_MS)) return "just-sent";
      if (sent.length >= PER_HOUR) return "busy";
      sent.push({ key, at: now });
      return "send";
    },
    undo(key: string): void {
      const i = sent.map(s => s.key).lastIndexOf(key);
      if (i >= 0) sent.splice(i, 1);
    },
  };
}
