"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import {
  ArrowRight,
  Building2,
  KeyRound,
  LayoutDashboard,
  ShieldCheck,
  Wrench,
} from "lucide-react";
import { useStore } from "@/lib/store";
import { useBackendSession } from "@/lib/backend-session";
import { loginWithPassword } from "@/lib/api";
import { accountTypeForRole } from "@/lib/account";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/form";

/** Demo personas shown as clickable chips (they only prefill the form):
 *  exactly one vendor and one engineer. */
const DEMO_PERSONA_IDS = ["USR-05", "USR-04"] as const;
const DEMO_PASSWORD = "demo1234";

const HIGHLIGHTS = [
  {
    icon: LayoutDashboard,
    title: "Simple, focused dashboards",
    text: "Only the pages and metrics relevant to your account type.",
  },
  {
    icon: Wrench,
    title: "Distributed technician network",
    text: "OEM partners reach approved engineers in every service zone.",
  },
  {
    icon: ShieldCheck,
    title: "Verified by RAYVIQ",
    text: "Engineer approvals and platform control stay with Super Admin.",
  },
];

export default function LoginPage() {
  const router = useRouter();
  const { login, loginRemoteUser, state, toast } = useStore();
  const { signIn } = useBackendSession();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  const demoPersonas = DEMO_PERSONA_IDS.map((id) => state.users.find((u) => u.id === id)).filter(
    (u): u is NonNullable<typeof u> => Boolean(u),
  );

  /** Fill both sign-in fields so a demo account can be checked without retyping. */
  const fillDemo = (demoEmail: string) => {
    setEmail(demoEmail);
    setPassword(DEMO_PASSWORD);
    setError("");
  };

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    setLoading(true);
    const emailValue = email.trim();

    try {
      /* Registered accounts are verified against MongoDB via the backend. */
      const session = await loginWithPassword(emailValue, password);
      if (session) {
        const profile = session.user;
        if (accountTypeForRole(profile.platformRole ?? profile.role) === "admin") {
          setLoading(false);
          setError("Super Admin accounts sign in at the separate Super Admin login page.");
          return;
        }
        signIn(session);
        const user = loginRemoteUser({
          email: profile.email ?? emailValue,
          name: profile.name,
          platformRole: profile.platformRole,
          company: profile.company,
        });
        toast(`Welcome back, ${user.name.split(" ")[0]}`, { description: "Signed in successfully." });
        router.push("/dashboard");
        return;
      }
    } catch (err) {
      setLoading(false);
      setError(err instanceof Error ? err.message : "Sign-in failed. Please try again.");
      return;
    }

    /* Demo personas stay available without a backend session. */
    const match = state.users.find((u) => u.email.toLowerCase() === emailValue.toLowerCase());
    if (!match) {
      setError("No account found for this email. Create an account or use the onboarding options above.");
      setLoading(false);
      return;
    }
    if (accountTypeForRole(match.role) === "admin") {
      setLoading(false);
      setError("Super Admin accounts sign in at the separate Super Admin login page.");
      return;
    }
    if (password.length < 4) {
      setError("Password must be at least 4 characters.");
      setLoading(false);
      return;
    }
    login(match.id);
    toast(`Welcome back, ${match.name.split(" ")[0]}`, { description: "Signed in successfully." });
    router.push("/dashboard");
  };

  return (
    <div className="w-full max-w-5xl">
      {/* ---------------- Hero + sign-in ---------------- */}
      <section className="relative overflow-hidden rounded-3xl bg-ink shadow-pop">
        <div className="pointer-events-none absolute inset-0" aria-hidden>
          <div className="absolute -left-28 -top-28 h-80 w-80 rounded-full bg-brand-600/40 blur-3xl" />
          <div className="absolute right-0 top-20 h-72 w-72 rounded-full bg-brand-400/20 blur-3xl" />
          <div className="absolute bottom-0 left-1/3 h-56 w-56 rounded-full bg-accent-500/15 blur-3xl" />
          <div
            className="absolute inset-0 opacity-30"
            style={{
              backgroundImage:
                "linear-gradient(rgba(255,255,255,0.05) 1px, transparent 1px), linear-gradient(90deg, rgba(255,255,255,0.05) 1px, transparent 1px)",
              backgroundSize: "44px 44px",
              maskImage:
                "radial-gradient(ellipse 80% 70% at 50% 0%, black 40%, transparent 100%)",
              WebkitMaskImage:
                "radial-gradient(ellipse 80% 70% at 50% 0%, black 40%, transparent 100%)",
            }}
          />
        </div>

        <div className="relative grid gap-8 p-5 sm:p-8 lg:grid-cols-[1fr_380px] lg:items-center lg:gap-10 lg:p-12">
          <div>
            <span className="inline-flex items-center gap-1.5 rounded-full bg-white/10 px-3 py-1.5 text-[12px] font-medium text-white/90 ring-1 ring-white/20 backdrop-blur">
              <Building2 className="h-3.5 w-3.5 text-brand-300" aria-hidden />
              RAYVIQ partner workspace
            </span>

            <h1 className="mt-4 text-balance text-2xl font-semibold leading-[1.15] tracking-tight text-white sm:text-3xl lg:text-4xl">
              Service operations,{" "}
              <span className="bg-gradient-to-r from-brand-200 via-white to-brand-300 bg-clip-text text-transparent">
                all in one workspace
              </span>
            </h1>
            <p className="mt-3 max-w-lg text-pretty text-[14px] leading-6 text-white/70 sm:text-[15px] sm:leading-7">
              One secure sign-in for OEM / Vendor partners and field engineers.
            </p>

            <ul className="mt-5 grid gap-2.5 sm:grid-cols-3 lg:grid-cols-1 xl:grid-cols-3">
              {HIGHLIGHTS.map((h) => (
                <li
                  key={h.title}
                  className="rounded-xl bg-white/5 p-3 ring-1 ring-white/10 backdrop-blur-sm"
                >
                  <span className="inline-flex h-8 w-8 items-center justify-center rounded-lg bg-gradient-to-br from-brand-500 to-brand-700 text-white shadow-card">
                    <h.icon className="h-4 w-4" aria-hidden />
                  </span>
                  <p className="mt-2 text-[13px] font-semibold text-white">{h.title}</p>
                  <p className="mt-0.5 text-[12px] leading-5 text-white/60">{h.text}</p>
                </li>
              ))}
            </ul>
          </div>

          {/* Sign-in card */}
          <div className="rounded-2xl bg-surface p-5 shadow-2xl shadow-black/40 ring-1 ring-black/5 sm:p-6">
            <h2 className="text-lg font-semibold tracking-tight text-ink">Sign in to your workspace</h2>
            <p className="mt-1 text-[13px] text-ink-muted">
              For engineers and OEM / Vendor partner accounts.
            </p>

            <form onSubmit={submit} className="mt-4 space-y-3.5">
              <Input
                label="Work email or user ID"
                type="text"
                name="email"
                autoComplete="username"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                error={error || undefined}
                placeholder="you@company.example"
              />
              <Input
                label="Password"
                hint="Your registered password"
                type="password"
                name="password"
                autoComplete="current-password"
                required
                value={password}
                onChange={(e) => setPassword(e.target.value)}
              />
              <div className="flex items-center justify-between">
                <Link
                  href="/forgot-password"
                  className="inline-flex items-center gap-1.5 text-[13px] font-medium text-brand-600 hover:text-brand-700"
                >
                  <KeyRound className="h-3.5 w-3.5" /> Forgot password?
                </Link>
                <Link href="/verify-email" className="text-[13px] font-medium text-ink-muted hover:text-ink">
                  Verify email
                </Link>
              </div>
              <Button type="submit" size="lg" loading={loading} className="w-full">
                Sign in <ArrowRight className="h-4 w-4" />
              </Button>
            </form>

            {/* Clickable demo logins — fills email + password for quick checking */}
            <div className="mt-4 border-t border-line pt-3.5">
              <p className="text-[11px] font-semibold uppercase tracking-wider text-ink-faint">
                Demo logins
              </p>
              <p className="mt-0.5 text-[11px] text-ink-muted">
                Tap an account to fill both fields, then press Sign in.
              </p>
              <div className="mt-2 space-y-1.5">
                {demoPersonas.map((u) => (
                  <button
                    key={u.id}
                    type="button"
                    onClick={() => fillDemo(u.email)}
                    aria-label={`Fill sign-in fields for ${u.name}`}
                    className="flex w-full items-center gap-2.5 rounded-lg border border-line bg-surface-alt/50 px-2.5 py-2 text-left transition-colors hover:border-brand-300 hover:bg-brand-50/50"
                  >
                    <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-brand-50 text-[10px] font-bold text-brand-700">
                      {u.name.split(" ").map((n) => n[0]).slice(0, 2).join("")}
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-[12px] font-medium text-ink">{u.name}</span>
                      <span className="block truncate text-[10.5px] text-ink-faint">{u.email}</span>
                    </span>
                    <span className="shrink-0 text-[10.5px] font-medium text-brand-600">Fill →</span>
                  </button>
                ))}
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* ---------------- Two onboarding tabs ---------------- */}
      <section className="mt-5" aria-labelledby="entry-options-heading">
        <h2 id="entry-options-heading" className="text-[13px] font-semibold text-ink">
          New to RAYVIQ? Choose your onboarding path
        </h2>
        <p className="mt-1 text-[12px] text-ink-muted">
          Tap a tab to open its signup form. Existing accounts can sign in above.
        </p>
        <div className="mt-3 grid gap-3 sm:grid-cols-2" role="tablist" aria-label="Onboarding path">
          <Link
            href="/register?choice=engineer"
            role="tab"
            className="group flex items-start gap-3 rounded-2xl border border-line bg-surface p-4 shadow-card transition-colors hover:border-brand-300 hover:bg-brand-50/40"
          >
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-brand-50 text-brand-600">
              <Wrench className="h-5 w-5" aria-hidden />
            </span>
            <span className="min-w-0 flex-1">
              <span className="block text-[14px] font-semibold text-ink">Engineer (Vendor) onboarding</span>
              <span className="mt-0.5 block text-[12px] leading-5 text-ink-muted">
                Independent technicians join the RAYVIQ service network. RAYVIQ Super Admin reviews and approves the profile.
              </span>
              <span className="mt-2 inline-flex items-center gap-1 text-[12px] font-medium text-brand-600">
                Open signup form <ArrowRight className="h-3 w-3" aria-hidden />
              </span>
            </span>
          </Link>

          <Link
            href="/register?choice=oem"
            role="tab"
            className="group flex items-start gap-3 rounded-2xl border border-line bg-surface p-4 text-left shadow-card transition-colors hover:border-brand-300 hover:bg-brand-50/40"
          >
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-accent-100 text-accent-600">
              <Building2 className="h-5 w-5" aria-hidden />
            </span>
            <span className="min-w-0 flex-1">
              <span className="block text-[14px] font-semibold text-ink">OEM / Vendor onboarding</span>
              <span className="mt-0.5 block text-[12px] leading-5 text-ink-muted">
                Solar companies and OEM partners register to raise service requests and manage their technician network.
              </span>
              <span className="mt-2 inline-flex items-center gap-1 text-[12px] font-medium text-brand-600">
                Open signup form <ArrowRight className="h-3 w-3" aria-hidden />
              </span>
            </span>
          </Link>
        </div>

      </section>

      <p className="mt-5 flex items-start gap-1.5 text-xs leading-5 text-ink-faint">
        <ShieldCheck className="mt-0.5 h-3.5 w-3.5 shrink-0" />
        Registered accounts sign in against the RAYVIQ backend. Demo records are for preview only.
      </p>
    </div>
  );
}
