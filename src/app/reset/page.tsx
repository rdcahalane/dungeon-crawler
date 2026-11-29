"use client";

import { useState } from "react";
import { signIn } from "next-auth/react";
import { useRouter } from "next/navigation";
import Link from "next/link";

export default function ResetPage() {
  const router = useRouter();
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    setLoading(true);
    // The token rides after the #, which browsers never send to the server in the page address.
    const res = await fetch("/api/reset", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ token: window.location.hash.slice(1), password }),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) { setError(data.error ?? "Something went wrong. Try again."); setLoading(false); return; }
    const result = await signIn("credentials", { email: data.email, password, redirect: false });
    router.push(result?.error ? "/login" : "/");
    router.refresh();
  }

  return (
    <div className="cabinet-stage">
      <div className="arcade-panel arcade-text space-y-6">
        <div>
          <h1 className="text-[#f4c42c] text-base tracking-[0.25em]">Dungeon Crawler</h1>
          <p className="text-[#7d7890] mt-2">Choose a new password</p>
        </div>
        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label className="block text-[#b8b4c8] mb-1" htmlFor="new-password">New password</label>
            <input
              id="new-password"
              type="password"
              autoComplete="new-password"
              required
              minLength={6}
              value={password}
              onChange={e => setPassword(e.target.value)}
              className="arcade-input"
            />
          </div>
          {error && <p className="text-[#d8382c]">{error}</p>}
          <button type="submit" disabled={loading} className="arcade-btn arcade-btn-primary w-full py-2">
            {loading ? "..." : "Save and sign in"}
          </button>
        </form>
        <p className="text-center">
          <Link href="/login" className="arcade-link">Back to sign in</Link>
        </p>
      </div>
    </div>
  );
}
