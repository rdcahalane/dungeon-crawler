import type { Metadata } from "next";
import Link from "next/link";
import { SUPPORT_EMAIL } from "@/game/links";

export const metadata: Metadata = {
  title: "Support - Dungeon Crawler",
  description: "How to get help with Dungeon Crawler.",
};

// The support URL both app stores list. Apple requires an easy way to reach us from this page.
export default function SupportPage() {
  return (
    <main className="doc-page">
      <div className="mx-auto max-w-2xl px-4 py-10 leading-relaxed">
      <h1 className="arcade-text text-[#f4c42c] text-xl mb-6">Dungeon Crawler: support</h1>
      <p>Dungeon Crawler is published by DrawWise LLC.</p>

      <h2 className="text-lg text-[#fff08c] mt-6 mb-2">Contact us</h2>
      <p>
        Questions, bug reports and ideas:{" "}
        <a className="underline" href={`mailto:${SUPPORT_EMAIL}?subject=Dungeon%20Crawler`}>
          {SUPPORT_EMAIL}
        </a>
        . For a bug, tell us your device, what you were doing and what happened.
      </p>

      <h2 className="text-lg text-[#fff08c] mt-6 mb-2">Saved games</h2>
      <p>
        In the iPhone, iPad and Android apps your characters are saved only on the device, so deleting the app deletes
        them. On the website, guests keep progress in the browser; signed-in players keep it in their account.
      </p>

      <h2 className="text-lg text-[#fff08c] mt-6 mb-2">Website accounts</h2>
      <p>
        Forgot your password? Use{" "}
        <Link className="underline" href="/login">
          sign in
        </Link>{" "}
        and ask for a reset link. To have your account and saves deleted, write to the address above.
      </p>

      <h2 className="text-lg text-[#fff08c] mt-6 mb-2">How to play</h2>
      <p>The title screen has a How to Play page, and so does the pause menu inside the game.</p>

      <p className="mt-8">
        <Link href="/privacy" className="arcade-link">
          Privacy
        </Link>{" "}
        <Link href="/" className="arcade-link">
          Back to the game
        </Link>
      </p>
      </div>
    </main>
  );
}
