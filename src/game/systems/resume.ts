/**
 * Where the player was when the page went away, so a refresh puts them back there instead of on the title screen.
 * Kept in `sessionStorage` (this browser tab only) and written synchronously, which a closing page can rely on.
 * It names its owner (an account, or "guest"), so signing in or out never hands one character to another account.
 */
import { isNativeApp } from "../native";
import type { PlayerStats } from "../entities/Player";

export const RESUME_KEY = "dc-resume";

/** A tile in the dungeon. */
export interface Spot { floor: number; tx: number; ty: number }

export interface ResumePoint {
  owner: string;
  slot: number;
  stats: PlayerStats;
  /** Absent when the character was in the tavern. */
  at?: Spot;
}

interface StorageLike {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

type SessionFetch = (url: string, init?: { signal?: AbortSignal }) => Promise<{ ok: boolean; json(): Promise<unknown> }>;

export interface ResumeDeps {
  storage?: StorageLike | null;
  fetch?: SessionFetch;
  native?: boolean;
  timeoutMs?: number;
}

export function createResume(deps: ResumeDeps = {}) {
  let owner: string | null = null;

  const storage = (): StorageLike | null => {
    if (deps.storage !== undefined) return deps.storage;
    try {
      return (globalThis as { sessionStorage?: StorageLike }).sessionStorage ?? null;
    } catch {
      return null; // blocked site data
    }
  };

  async function askOwner(): Promise<string | null> {
    if (deps.native ?? isNativeApp()) return "guest";
    const f = deps.fetch ?? ((url, init) => fetch(url, init));
    const abort = new AbortController();
    const timer = setTimeout(() => abort.abort(), deps.timeoutMs ?? 4000);
    try {
      const res = await f("/api/auth/session", { signal: abort.signal });
      if (!res.ok) return null;
      const body = (await res.json()) as { user?: { id?: string; email?: string } } | null;
      return body?.user?.id ?? body?.user?.email ?? "guest";
    } catch {
      return null;
    } finally {
      clearTimeout(timer);
    }
  }

  function clear(): void {
    try { storage()?.removeItem(RESUME_KEY); } catch { /* nothing to do */ }
  }

  return {
    clear,
    /**
     * The page is in front again and play carries on, so what was noted on the way out is going stale. Drop it: a tab
     * brought back after a crash must not roll the character back over newer saves. Leaving again writes a fresh one.
     */
    cameBack(): void {
      if (owner !== null) clear(); // before boot() has read it, it is still wanted
    },
    /** Call once at boot: finds out who is playing, and hands back (once) the place they left, if it is theirs. */
    async boot(): Promise<ResumePoint | null> {
      owner = await askOwner();
      let rec: ResumePoint | null = null;
      try { rec = JSON.parse(storage()?.getItem(RESUME_KEY) ?? "null") as ResumePoint | null; } catch { /* junk */ }
      clear();
      return rec && owner !== null && rec.owner === owner && rec.stats && rec.slot ? rec : null;
    },
    write(slot: number, stats: PlayerStats, at?: Spot): void {
      if (owner === null) return;
      try {
        storage()?.setItem(RESUME_KEY, JSON.stringify({ owner, slot, stats, at } satisfies ResumePoint));
      } catch { /* full or blocked: the ordinary save still happens */ }
    },
  };
}

export const resume = createResume();

if (typeof document !== "undefined") {
  document.addEventListener("visibilitychange", () => { if (document.visibilityState === "visible") resume.cameBack(); });
}
