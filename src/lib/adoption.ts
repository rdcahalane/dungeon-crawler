// Adoption aggregates for the founders-only admin page. Pure: arrays in, plain numbers out.
// The output never carries an email, a name or a user id.

export type AdoptionUser = { id: string; createdAt: Date };
export type AdoptionSave = { userId: string; floor: number; playtime: number; createdAt: Date; updatedAt: Date };

export type Adoption = {
  generatedAt: string;
  totalAccounts: number;
  newLast7: number;
  newLast14: number;
  newLast30: number;
  newPrior14: number;
  weeks: { weekStart: string; signups: number; cumulative: number; activePlayers: number }[];
  playersWhoSaved: number;
  active7: number;
  active30: number;
  floorDistribution: { label: string; players: number }[];
  medianPlaytimeHours: number;
  totalPlaytimeHours: number;
  retention: { eligible: number; returned: number; rate: number | null };
};

const DAY = 86_400_000;
const FLOOR_BUCKETS: { label: string; min: number; max: number }[] = [
  { label: "1", min: -Infinity, max: 1 },
  { label: "2-3", min: 2, max: 3 },
  { label: "4-6", min: 4, max: 6 },
  { label: "7-10", min: 7, max: 10 },
  { label: "11-15", min: 11, max: 15 },
  { label: "16+", min: 16, max: Infinity },
];

/** Monday 00:00 UTC of the ISO week containing d. */
export function isoWeekStart(d: Date): Date {
  const day = (d.getUTCDay() + 6) % 7; // Mon=0
  return new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate() - day));
}

const round1 = (n: number) => Math.round(n * 10) / 10;

export function computeAdoption(users: AdoptionUser[], saves: AdoptionSave[], now: Date = new Date()): Adoption {
  const t = now.getTime();
  const since = (days: number) => users.filter((u) => u.createdAt.getTime() > t - days * DAY).length;
  const newLast14 = since(14);
  const newPrior14 = users.filter((u) => {
    const c = u.createdAt.getTime();
    return c <= t - 14 * DAY && c > t - 28 * DAY;
  }).length;

  // Per-player roll-up of saves.
  const byPlayer = new Map<string, { floor: number; playtime: number; last: number }>();
  for (const s of saves) {
    const cur = byPlayer.get(s.userId) ?? { floor: 0, playtime: 0, last: 0 };
    cur.floor = Math.max(cur.floor, s.floor);
    cur.playtime += s.playtime;
    cur.last = Math.max(cur.last, s.updatedAt.getTime());
    byPlayer.set(s.userId, cur);
  }
  const createdById = new Map(users.map((u) => [u.id, u.createdAt.getTime()]));

  // Weekly series, empty weeks filled, from the first signup (or first save) to this week.
  const stamps = [...users.map((u) => u.createdAt.getTime()), ...saves.map((s) => s.updatedAt.getTime())];
  const weeks: Adoption["weeks"] = [];
  if (stamps.length) {
    const first = isoWeekStart(new Date(Math.min(...stamps))).getTime();
    const last = isoWeekStart(now).getTime();
    const signups = new Map<number, number>();
    for (const u of users) {
      const k = isoWeekStart(u.createdAt).getTime();
      signups.set(k, (signups.get(k) ?? 0) + 1);
    }
    const active = new Map<number, Set<string>>();
    for (const s of saves) {
      const k = isoWeekStart(s.updatedAt).getTime();
      if (!active.has(k)) active.set(k, new Set());
      active.get(k)!.add(s.userId);
    }
    let running = 0;
    for (let w = first; w <= last; w += 7 * DAY) {
      running += signups.get(w) ?? 0;
      weeks.push({
        weekStart: new Date(w).toISOString().slice(0, 10),
        signups: signups.get(w) ?? 0,
        cumulative: running,
        activePlayers: active.get(w)?.size ?? 0,
      });
    }
  }

  const players = [...byPlayer.entries()];
  const activeSince = (days: number) => players.filter(([, p]) => p.last > t - days * DAY).length;
  const floorDistribution = FLOOR_BUCKETS.map((b) => ({
    label: b.label,
    players: players.filter(([, p]) => p.floor >= b.min && p.floor <= b.max).length,
  }));

  const hours = players.map(([, p]) => p.playtime / 3600).sort((a, b) => a - b);
  const mid = Math.floor(hours.length / 2);
  const median = hours.length === 0 ? 0 : hours.length % 2 ? hours[mid] : (hours[mid - 1] + hours[mid]) / 2;

  const eligible = players.filter(([id]) => createdById.has(id));
  const returned = eligible.filter(([id, p]) => p.last - createdById.get(id)! >= DAY).length;

  return {
    generatedAt: now.toISOString(),
    totalAccounts: users.length,
    newLast7: since(7),
    newLast14,
    newLast30: since(30),
    newPrior14,
    weeks,
    playersWhoSaved: players.length,
    active7: activeSince(7),
    active30: activeSince(30),
    floorDistribution,
    medianPlaytimeHours: round1(median),
    totalPlaytimeHours: round1(hours.reduce((a, b) => a + b, 0)),
    retention: {
      eligible: eligible.length,
      returned,
      rate: eligible.length ? Math.round((returned / eligible.length) * 1000) / 10 : null,
    },
  };
}
