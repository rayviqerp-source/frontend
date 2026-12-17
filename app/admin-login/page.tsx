"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { ArrowLeft, ArrowRight, KeyRound, LockKeyhole, ShieldCheck } from "lucide-react";
import { useStore } from "@/lib/store";
import { useBackendSession } from "@/lib/backend-session";
import { loginWithPassword } from "@/lib/api";
import { accountTypeForRole } from "@/lib/account";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/form";

/**
 * Dedicated, separate entry point for RAYVIQ Super Admin.
 * Partner and customer login screens never expose this panel.
 */
export default function AdminLoginPage() {
  const router = useRouter();
  const { login, loginRemoteUser, state, toast } = useStore();
  const { signIn } = useBackendSession();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  const finish = (name: string) => {
    toast(`Welcome back, ${name.split(" ")[0]}`, { description: "Super Admin session started." });
    router.push("/dashboard");
  };

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    setLoading(true);
    const emailValue = email.trim();

    try {
      const session = await loginWithPassword(emailValue, password);
      if (session) {
        const profile = session.user;
        if (accountTypeForRole(profile.platformRole ?? profile.role) !== "admin") {
          setLoading(false);
          setError("This sign-in is for RAYVIQ Super Admin accounts only.");
          return;
        }
        signIn(session);
        const user = loginRemoteUser({
          email: profile.email ?? emailValue,
          name: profile.name,
          platformRole: profile.platformRole,
          company: profile.company,
        });
        finish(user.name);
        return;
      }
    } catch (err) {
      setLoading(false);
      setError(err instanceof Error ? err.message : "Sign-in failed. Please try again.");
      return;
    }

    const match = state.users.find((u) => u.email.toLowerCase() === emailValue.toLowerCase());
    if (!match || accountTypeForRole(match.role) !== "admin") {
      setError("No Super Admin account found for this email.");
      setLoading(false);
      return;
    }
    if (password.length < 4) {
      setError("Password must be at least 4 characters.");
      setLoading(false);
      return;
    }
    login(match.id);
    finish(match.name);
  };

  const demoAdmin = state.users.find((u) => accountTypeForRole(u.role) === "admin");

  return (
    <div className="w-full max-w-md">
      <div className="relative overflow-hidden rounded-3xl bg-ink p-6 shadow-pop sm:p-8">
        <div className="pointer-events-none absolute inset-0" aria-hidden>
          <div className="absolute -right-20 -top-20 h-64 w-64 rounded-full bg-brand-600/40 blur-3xl" />
          <div className="absolute -bottom-24 -left-16 h-56 w-56 rounded-full bg-accent-500/20 blur-3xl" />
        </div>
        <div className="relative">
          <span className="inline-flex items-center gap-1.5 rounded-full bg-white/10 px-3 py-1.5 text-[12px] font-medium text-white/90 ring-1 ring-white/20">
            <LockKeyhole className="h-3.5 w-3.5 text-brand-300" aria-hidden />
            Restricted access
          </span>
          <h1 className="mt-4 text-2xl font-semibold tracking-tight text-white">Super Admin sign in</h1>
          <p className="mt-2 text-[13px] leading-6 text-white/70">
            Dedicated control centre for the entire RAYVIQ platform. This panel is not part of the partner workspace.
          </p>
        </div>
      </div>

      <div className="mt-5 rounded-2xl border border-line bg-surface p-5 shadow-card sm:p-6">
        <form onSubmit={submit} className="space-y-4">
          <Input
            label="Super Admin email or user ID"
            type="text"
            required
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            error={error || undefined}
            placeholder="admin@rayviq.example"
          />
          <Input
            label="Password"
            type="password"
            required
            value={password}
            onChange={(e) => setPassword(e.target.value)}
          />
          <Button type="submit" size="lg" loading={loading} className="w-full">
            Sign in to control centre <ArrowRight className="h-4 w-4" />
          </Button>
        </form>

        {demoAdmin && (
          <div className="mt-4 rounded-xl border border-line bg-surface-alt/60 p-3">
            <p className="text-[11px] font-semibold uppercase tracking-wider text-ink-faint">
              Demo Super Admin
            </p>
            <button
              type="button"
              onClick={() => {
                login(demoAdmin.id);
                finish(demoAdmin.name);
              }}
              className="mt-2 flex w-full items-center gap-2 rounded-lg border border-line bg-surface px-3 py-2 text-left text-[12px] text-ink-soft transition-colors hover:border-brand-300 hover:text-ink"
            >
              <ShieldCheck className="h-3.5 w-3.5 text-brand-600" aria-hidden />
              <span className="flex-1 truncate">{demoAdmin.name} · {demoAdmin.email}</span>
              <ArrowRight className="h-3 w-3 text-ink-faint" aria-hidden />
            </button>
          </div>
        )}

        <p className="mt-4 flex items-center gap-1.5 border-t border-line pt-4 text-[11px] text-ink-faint">
          <KeyRound className="h-3.5 w-3.5 shrink-0" aria-hidden />
          Super Admin access is enforced by the backend on every admin API route.
        </p>
      </div>

      <div className="mt-4 flex items-center justify-between text-[13px]">
        <Link
          href="/login"
          className="inline-flex items-center gap-1 font-medium text-ink-muted hover:text-ink"
        >
          <ArrowLeft className="h-3.5 w-3.5" aria-hidden /> Partner & engineer login
        </Link>
        <Link href="/client/login" className="font-medium text-brand-600 hover:text-brand-700">
          Customer login
        </Link>
      </div>
    </div>
  );
}
