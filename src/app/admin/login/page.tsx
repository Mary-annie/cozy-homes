"use client";

import Image from "next/image";
import { useEffect, useState } from "react";
import { Button, Input } from "@/components/ui";

export default function LoginPage() {
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [state, setState] = useState<{ passwordSet: boolean; open: boolean } | null>(null);

  useEffect(() => {
    fetch("/api/admin/login")
      .then((r) => r.json())
      .then(setState)
      .catch(() => setState({ passwordSet: true, open: false }));
  }, []);

  const go = () => {
    const next = new URLSearchParams(window.location.search).get("next");
    window.location.href = next && next.startsWith("/admin") ? next : "/admin";
  };

  return (
    <main className="relative isolate flex min-h-screen items-center justify-center overflow-hidden bg-brand-950 px-4">
      <Image
        src="/homes/cozy-haven-01/02.jpg"
        alt=""
        fill
        sizes="100vw"
        loading="eager"
        fetchPriority="high"
        className="-z-10 object-cover"
      />
      {/* darkens the photo so the sign-in card stands out */}
      <div className="absolute inset-0 -z-10 bg-brand-950/60" />
      <div className="w-full max-w-sm rounded-2xl bg-white p-7 shadow-2xl">
        <div className="mb-6 flex items-center gap-2.5">
          <div className="flex size-9 items-center justify-center rounded-xl bg-clay-500 font-display text-lg font-bold text-white">C</div>
          <div className="leading-tight">
            <p className="font-display text-lg font-semibold">Cozy Homes</p>
            <p className="text-xs text-stone-500">Owner portal</p>
          </div>
        </div>

        {state && !state.passwordSet ? (
          state.open ? (
            <div className="space-y-4 text-sm text-stone-600">
              <p>No password is set, so the portal is open while you work on this computer.</p>
              <p>
                Before putting the website online, add <code className="rounded bg-stone-100 px-1">ADMIN_PASSWORD</code> to{" "}
                <code className="rounded bg-stone-100 px-1">.env.local</code>.
              </p>
              <Button className="w-full" onClick={go}>
                Open the portal
              </Button>
            </div>
          ) : (
            <p className="text-sm text-stone-600">
              The portal is locked because no password is set. Add <code className="rounded bg-stone-100 px-1">ADMIN_PASSWORD</code> to the
              server&apos;s environment and restart the app.
            </p>
          )
        ) : (
          <form
            className="space-y-4"
            onSubmit={async (e) => {
              e.preventDefault();
              setBusy(true);
              setError(null);
              const r = await fetch("/api/admin/login", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ password }),
              }).catch(() => null);
              setBusy(false);
              if (r?.ok) return go();
              const body = r ? await r.json().catch(() => ({})) : {};
              setError(body.error ?? "Couldn't reach the server. Check your connection.");
            }}
          >
            <label className="block">
              <span className="mb-1 block text-xs font-medium text-stone-600">Password</span>
              <Input type="password" autoComplete="current-password" autoFocus value={password} onChange={(e) => setPassword(e.target.value)} />
            </label>
            {error && <p className="text-sm text-red-700">{error}</p>}
            <Button type="submit" className="w-full" disabled={busy || !password}>
              {busy ? "Signing in…" : "Sign in"}
            </Button>
          </form>
        )}
      </div>
    </main>
  );
}
