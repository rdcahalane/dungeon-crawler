import type { Metadata } from "next";
import Link from "next/link";
import { SUPPORT_EMAIL } from "@/game/links";

export const metadata: Metadata = {
  title: "Privacy - Dungeon Crawler",
  description: "What Dungeon Crawler collects (in the app: nothing).",
};

// The privacy policy both app stores link to. Keep it true to the code: the iOS and Android apps make no network
// calls, and the website only stores what a player chooses to save to an account.
export default function PrivacyPage() {
  return (
    <main className="doc-page">
      <div className="mx-auto max-w-2xl px-4 py-10 leading-relaxed">
      <h1 className="arcade-text text-[#f4c42c] text-xl mb-6">Dungeon Crawler: privacy</h1>
      <p>Dungeon Crawler is published by DrawWise LLC.</p>

      <h2 className="text-lg text-[#fff08c] mt-6 mb-2">The iPhone, iPad and Android apps</h2>
      <p>
        The apps collect no data. They have no accounts, no ads, no analytics and no tracking, and they make no network
        requests. Your characters and settings are saved only on your device and are removed when you delete the app.
        Room descriptions are read aloud on your device, and nothing you do in the game leaves it. The privacy and
        support buttons open this website in your browser.
      </p>

      <h2 className="text-lg text-[#fff08c] mt-6 mb-2">The website (dungeon.civops.io)</h2>
      <p>
        You can play as a guest, in which case progress is saved in your browser only. If you choose to register, we
        store the email address and name you give, a one-way hash of your password, and your saved games, so you can
        continue on another device. The only email we send is the password reset link you ask for. We do not sell or share this data, use it for advertising, or track you across
        other sites. To have your account and saves deleted, write to the address below.
      </p>

      <h2 className="text-lg text-[#fff08c] mt-6 mb-2">Children</h2>
      <p>The apps collect nothing from anyone, including children.</p>

      <h2 className="text-lg text-[#fff08c] mt-6 mb-2">Contact</h2>
      <p>
        Questions or deletion requests: <a className="underline" href={`mailto:${SUPPORT_EMAIL}?subject=Dungeon%20Crawler`}>
          {SUPPORT_EMAIL}
        </a>
      </p>

      <p className="mt-8 text-sm text-[#7d7890]">Last updated 29 November 2026.</p>
      <p className="mt-4">
        <Link href="/support" className="arcade-link">
          Support
        </Link>{" "}
        <Link href="/" className="arcade-link">
          Back to the game
        </Link>
      </p>
      </div>
    </main>
  );
}
