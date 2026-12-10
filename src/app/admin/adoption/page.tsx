import { notFound } from "next/navigation";
import { requireAdmin } from "@/lib/adminGate";
import { loadAdoption } from "@/lib/adoptionData";
import type { Adoption } from "@/lib/adoption";
import { loadReviews } from "@/lib/storeReviewsDb";

export const dynamic = "force-dynamic";
export const metadata = { title: "Adoption", robots: { index: false, follow: false } };

const W = 720;
const H = 180;
const PAD = 24;

function Bars({ values, labels, line }: { values: number[]; labels: string[]; line?: number[] }) {
  const n = Math.max(values.length, 1);
  const max = Math.max(1, ...values);
  const lmax = Math.max(1, ...(line ?? [1]));
  const bw = (W - PAD * 2) / n;
  const y = (v: number, m: number) => H - PAD - (v / m) * (H - PAD * 2);
  const every = Math.ceil(n / 12);
  return (
    <svg viewBox={`0 0 ${W} ${H}`} role="img" className="w-full" style={{ background: "var(--ink)", border: "2px solid var(--slate)" }}>
      {values.map((v, i) => (
        <g key={i}>
          <rect x={PAD + i * bw + 1} y={y(v, max)} width={Math.max(bw - 2, 1)} height={H - PAD - y(v, max)} fill="#f4c42c" />
          {v > 0 && n <= 20 && (
            <text x={PAD + i * bw + bw / 2} y={y(v, max) - 3} fontSize="9" fill="#f4f0f8" textAnchor="middle">{v}</text>
          )}
          {i % every === 0 && (
            <text x={PAD + i * bw + bw / 2} y={H - 8} fontSize="8" fill="#7d7890" textAnchor="middle">{labels[i]}</text>
          )}
        </g>
      ))}
      {line && line.length > 1 && (
        <polyline fill="none" stroke="#90d44c" strokeWidth="2"
          points={line.map((v, i) => `${PAD + i * bw + bw / 2},${y(v, lmax)}`).join(" ")} />
      )}
    </svg>
  );
}

function Tile({ label, value, sub }: { label: string; value: string | number; sub?: string }) {
  return (
    <div style={{ background: "var(--dusk)", border: "2px solid var(--slate)", padding: 12 }}>
      <div className="arcade-text" style={{ color: "var(--grey)" }}>{label}</div>
      <div style={{ color: "var(--gold)", fontSize: 28 }}>{value}</div>
      {sub && <div className="arcade-text" style={{ color: "var(--silver)", fontSize: 10 }}>{sub}</div>}
    </div>
  );
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section style={{ marginTop: 28 }}>
      <h2 className="arcade-text" style={{ color: "var(--cream)", fontSize: 13, marginBottom: 8 }}>{title}</h2>
      {children}
    </section>
  );
}

export default async function AdoptionPage() {
  if (!(await requireAdmin())) notFound();
  const [d, rv]: [Adoption, Awaited<ReturnType<typeof loadReviews>>] = await Promise.all([loadAdoption(), loadReviews()]);
  const delta = d.newLast14 - d.newPrior14;
  return (
    <main style={{ maxWidth: 800, margin: "0 auto", padding: "24px 16px", color: "var(--foreground)" }}>
      <h1 className="arcade-text" style={{ color: "var(--gold)", fontSize: 18 }}>Dungeon Crawler: adoption</h1>
      <p className="arcade-text" style={{ color: "var(--grey)" }}>Aggregates only. Generated {d.generatedAt.slice(0, 16).replace("T", " ")} UTC.</p>

      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(150px, 1fr))", gap: 10, marginTop: 16 }}>
        <Tile label="Accounts" value={d.totalAccounts} />
        <Tile label="New, 7 days" value={d.newLast7} />
        <Tile label="New, 14 days" value={d.newLast14} sub={`${delta >= 0 ? "+" : ""}${delta} vs prior 14 (${d.newPrior14})`} />
        <Tile label="New, 30 days" value={d.newLast30} />
        <Tile label="Players who saved" value={d.playersWhoSaved} sub={d.totalAccounts ? `${Math.round((d.playersWhoSaved / d.totalAccounts) * 100)}% of accounts` : undefined} />
        <Tile label="Active, 7 days" value={d.active7} />
        <Tile label="Active, 30 days" value={d.active30} />
        <Tile label="Median playtime" value={`${d.medianPlaytimeHours}h`} sub={`${d.totalPlaytimeHours}h total`} />
        <Tile label="Came back after day 1" value={d.retention.rate === null ? "n/a" : `${d.retention.rate}%`} sub={`${d.retention.returned} of ${d.retention.eligible} players`} />
      </div>

      <Section title="Signups per week (bars) and running total (line)">
        <Bars values={d.weeks.map((w) => w.signups)} labels={d.weeks.map((w) => w.weekStart.slice(5))} line={d.weeks.map((w) => w.cumulative)} />
      </Section>
      <Section title="Active players per week">
        <Bars values={d.weeks.map((w) => w.activePlayers)} labels={d.weeks.map((w) => w.weekStart.slice(5))} />
      </Section>
      <Section title="Deepest floor reached, players">
        <Bars values={d.floorDistribution.map((f) => f.players)} labels={d.floorDistribution.map((f) => f.label)} />
      </Section>

      <Section title="Google Play reviews">
        <p className="arcade-text" style={{ color: "var(--grey)", fontSize: 10, lineHeight: 1.7 }}>
          {rv.connected ? `${rv.reviews.length} kept.` : "Not connected: the server has no Play service account key."}
          {rv.checkedAt ? ` Last checked ${rv.checkedAt.slice(0, 16).replace("T", " ")} UTC; checked every 6 hours, and a new review emails the admins.` : " First check runs a minute after each deploy."}
          {rv.errors.map((e) => ` Couldn't check ${e}.`).join("")}
        </p>
        {rv.reviews.length === 0 ? (
          <p className="arcade-text" style={{ color: "var(--silver)", fontSize: 11 }}>No reviews yet.</p>
        ) : rv.reviews.map((r) => (
          <div key={r.id} style={{ background: "var(--dusk)", border: "2px solid var(--slate)", padding: 10, marginTop: 8 }}>
            <div style={{ color: "var(--gold)" }}>{"★".repeat(r.rating) + "☆".repeat(5 - r.rating)}
              <span className="arcade-text" style={{ color: "var(--grey)", fontSize: 10, marginLeft: 8 }}>
                {r.author || "Reviewer"}{r.version ? ` · v${r.version}` : ""} · {(r.at ?? r.firstSeen).slice(0, 10)}
              </span>
            </div>
            <div style={{ color: "var(--cream)", marginTop: 4 }}>{r.body || "(rating only)"}</div>
            {r.reply && <div className="arcade-text" style={{ color: "var(--silver)", fontSize: 10, marginTop: 4 }}>Our reply: {r.reply.body}</div>}
          </div>
        ))}
      </Section>

      <p className="arcade-text" style={{ color: "var(--grey)", fontSize: 10, marginTop: 28, lineHeight: 1.7 }}>
        What this cannot show: Dungeon Crawler records only accounts and saves. There is no visit or funnel tracking, so no
        traffic sources and no visitor-to-signup rate. App Store and Google Play installs are not in this database (the
        native apps save on the device), and guests who never register are invisible. There are no payments. A player counts
        as active in a week if one of their saves was last updated that week, so past weeks understate activity.
        Weeks start Monday, UTC.
      </p>
    </main>
  );
}
