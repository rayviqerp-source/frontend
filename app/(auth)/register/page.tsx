"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { ArrowRight, BadgeCheck, Building2, CheckCircle2, Wrench } from "lucide-react";
import { Button } from "@/components/ui/button";
import { FileUpload, Input } from "@/components/ui/form";
import { Card, CardHeader } from "@/components/ui/card";
import { cn } from "@/lib/utils";
import { useStore } from "@/lib/store";
import { useBackendSession } from "@/lib/backend-session";
import { REPAIR_SERVICE_MODES, REPAIR_SPECIALITIES } from "@/lib/constants";
import { ACCOUNT_TYPE_LABELS } from "@/lib/account";
import { registerAccount, uploadCompanyLogo } from "@/lib/api";

type Choice = "engineer" | "oem";

/** Two clear onboarding paths. Granular internal roles are derived, never picked. */
const CHOICES: { value: Choice; title: string; description: string; icon: typeof Wrench }[] = [
  {
    value: "engineer",
    title: "Engineer (Vendor) onboarding",
    description: "Independent technician joining the RAYVIQ service network. Approval is handled by RAYVIQ Super Admin.",
    icon: Wrench,
  },
  {
    value: "oem",
    title: "OEM / Vendor onboarding",
    description: "Solar company or OEM partner using RAYVIQ's distributed technician network.",
    icon: Building2,
  },
];

export default function RegisterPage() {
  const router = useRouter();
  const { addRepairCompany, loginRemoteUser, toast } = useStore();
  const { signIn } = useBackendSession();
  const [submitting, setSubmitting] = useState(false);
  const [serverError, setServerError] = useState("");
  const [choice, setChoice] = useState<Choice>("engineer");
  /* Set when the page was opened for one specific path: the other path is then
     hidden entirely (engineer onboarding never shows vendor onboarding and
     vice versa). */
  const [lockedChoice, setLockedChoice] = useState<Choice | null>(null);

  /* Honour the onboarding tab chosen on the sign-in page (?choice=oem|engineer). */
  useEffect(() => {
    const selected = new URLSearchParams(window.location.search).get("choice");
    if (selected === "oem" || selected === "engineer") {
      // eslint-disable-next-line react-hooks/set-state-in-effect -- one-time sync of the deep-linked onboarding tab
      setChoice(selected);
      setLockedChoice(selected);
    }
  }, []);
  const [form, setForm] = useState({
    company: "",
    name: "",
    email: "",
    phone: "",
    password: "",
    invitationToken: "",
    city: "",
    state: "",
    turnaround: "",
    specialities: [] as string[],
    serviceModes: [] as string[],
    logoName: "",
    logoDataUrl: "",
  });
  const [errors, setErrors] = useState<Record<string, string>>({});

  const isEngineer = choice === "engineer";
  /* OEM invitation promotes a vendor account into a verified OEM company.
     Without one, the account is registered as a service vendor. */
  const effectiveRole = isEngineer
    ? "engineer"
    : form.invitationToken.trim()
      ? "oem_admin"
      : "partner_manager";
  const isVendor = !isEngineer && effectiveRole === "partner_manager";

  const toggle = (key: "specialities" | "serviceModes", value: string) =>
    setForm((f) => ({
      ...f,
      [key]: f[key].includes(value) ? f[key].filter((v) => v !== value) : [...f[key], value],
    }));

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    const errs: Record<string, string> = {};
    if (!isEngineer && !form.company.trim()) errs.company = "Company name is required";
    if (!form.name.trim()) errs.name = "Full name is required";
    if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(form.email)) errs.email = "Enter a valid email";
    if (form.phone.replace(/\D/g, "").length < 10) errs.phone = "Enter a valid phone number";
    if (form.password.length < 8) errs.password = "Minimum 8 characters";
    if (isVendor) {
      if (!form.city.trim()) errs.city = "City is required for the public repair directory";
      if (form.specialities.length === 0)
        errs.specialities = "Select at least one inverter type you repair";
    }
    setErrors(errs);
    if (Object.keys(errs).length > 0) return;

    setSubmitting(true);
    setServerError("");
    try {
      /* Vendors also appear in the public repair directory. */
      if (isVendor) {
        const logoUrl = form.logoDataUrl
          ? await uploadCompanyLogo({
              name: form.logoName,
              dataUrl: form.logoDataUrl,
              partnerId: form.company.trim().toLowerCase().replace(/[^a-z0-9]+/g, "-"),
            })
          : undefined;
        addRepairCompany({
          name: form.company.trim(),
          contactName: form.name.trim(),
          phone: form.phone.trim(),
          email: form.email.trim(),
          city: form.city.trim(),
          state: form.state.trim() || "—",
          repairSpecialities: form.specialities,
          serviceModes: form.serviceModes.length ? form.serviceModes : ["on_site"],
          avgTurnaround: form.turnaround.trim() || "48–72 hrs",
          ...(logoUrl ? { logoUrl } : {}),
        });
      }

      const session = await registerAccount({
        name: form.name.trim(),
        email: form.email.trim(),
        password: form.password,
        role: effectiveRole,
        company: form.company.trim(),
        phone: form.phone.trim(),
        city: form.city.trim() || undefined,
        state: form.state.trim() || undefined,
        ...(effectiveRole === "oem_admin"
          ? { invitationToken: form.invitationToken.trim() }
          : {}),
      });
      signIn(session);
      const user = loginRemoteUser({
        email: form.email.trim(),
        name: form.name.trim(),
        platformRole: session.user.platformRole ?? effectiveRole,
        company: form.company.trim(),
      });
      toast(`Welcome, ${user.name.split(" ")[0]}`, {
        description: `Account created — ${isEngineer ? "awaiting RAYVIQ approval" : "ready to use"}.`,
      });
      router.push("/dashboard");
    } catch (err) {
      setServerError(err instanceof Error ? err.message : "Registration failed. Please try again.");
      setSubmitting(false);
    }
  };

  return (
    <div>
      <div className="mb-6">
        <h1 className="text-2xl font-semibold tracking-tight text-ink">Join RAYVIQ</h1>
        <p className="mt-1.5 text-sm text-ink-muted">
          Choose one path. Customers sign up separately in the customer app.
        </p>
      </div>

      {/* One path per page: a deep-linked onboarding page shows only its own
          option, never the other account type. */}
      <div
        className={cn("grid gap-3", !lockedChoice && "sm:grid-cols-2")}
        role="radiogroup"
        aria-label="Account type"
      >
        {(lockedChoice ? CHOICES.filter((c) => c.value === lockedChoice) : CHOICES).map((c) => {
          const Icon = c.icon;
          const active = choice === c.value;
          return (
            <button
              key={c.value}
              type="button"
              role="radio"
              aria-checked={active}
              disabled={Boolean(lockedChoice)}
              onClick={() => {
                if (lockedChoice) return;
                setChoice(c.value);
                setErrors({});
                setServerError("");
              }}
              className={cn(
                "flex items-start gap-3 rounded-2xl border p-4 text-left shadow-card transition-colors",
                active
                  ? "border-brand-400 bg-brand-50/60"
                  : "border-line bg-surface hover:border-brand-200",
              )}
            >
              <span
                className={cn(
                  "flex h-10 w-10 shrink-0 items-center justify-center rounded-xl",
                  active ? "bg-brand-600 text-white" : "bg-surface-alt text-ink-soft",
                )}
              >
                <Icon className="h-5 w-5" aria-hidden />
              </span>
              <span className="min-w-0 flex-1">
                <span className="block text-[14px] font-semibold text-ink">{c.title}</span>
                <span className="mt-0.5 block text-[12px] leading-5 text-ink-muted">{c.description}</span>
              </span>
              <span
                className={cn(
                  "mt-0.5 flex h-4 w-4 shrink-0 items-center justify-center rounded-full border",
                  active ? "border-brand-600" : "border-line-strong",
                )}
                aria-hidden
              >
                {active && <span className="h-2 w-2 rounded-full bg-brand-600" />}
              </span>
            </button>
          );
        })}
      </div>

      <Card className="mt-5 p-5">
        <form onSubmit={submit} className="space-y-4">
          <div className="grid gap-4 sm:grid-cols-2">
            <Input
              label={isEngineer ? "Company / partner (optional)" : "Company / OEM name"}
              required={!isEngineer}
              hint={isEngineer ? "Skip if you're independent" : undefined}
              value={form.company}
              onChange={(e) => setForm({ ...form, company: e.target.value })}
              error={errors.company}
              placeholder={isEngineer ? "e.g. Sunfield Services" : "e.g. Voltrix Energy Pvt Ltd"}
            />
            <div className="flex flex-col justify-end">
              <div className="rounded-xl border border-line bg-surface-alt/60 px-3 py-2 text-[12px] text-ink-muted">
                {isEngineer ? (
                  <span className="inline-flex items-center gap-1.5">
                    <BadgeCheck className="h-3.5 w-3.5 text-brand-600" aria-hidden />
                    Account type: {ACCOUNT_TYPE_LABELS.engineer}
                  </span>
                ) : (
                  <span className="inline-flex items-center gap-1.5">
                    <Building2 className="h-3.5 w-3.5 text-brand-600" aria-hidden />
                    Account type: {ACCOUNT_TYPE_LABELS.oem}
                  </span>
                )}
              </div>
            </div>
          </div>

          {!isEngineer && (
            <div className="rounded-xl border border-brand-100 bg-brand-50/40 p-4">
              <Input
                label="OEM invitation token (optional)"
                hint="Have a token from your OEM administrator? Enter it to register as a verified OEM company. Leave blank to register as a service vendor."
                value={form.invitationToken}
                onChange={(e) => setForm({ ...form, invitationToken: e.target.value })}
                placeholder="Paste the invitation token"
              />
            </div>
          )}

          {isVendor && (
            <div className="space-y-4 rounded-xl border border-brand-100 bg-brand-50/40 p-4">
              <CardHeader
                title="Repair vendor details"
                description="These details appear on your public repair card. Your company is listed as soon as you register."
              />
              <div className="grid gap-4 sm:grid-cols-2">
                <Input
                  label="City"
                  required
                  value={form.city}
                  onChange={(e) => setForm({ ...form, city: e.target.value })}
                  error={errors.city}
                  placeholder="Jaipur"
                />
                <Input
                  label="State"
                  value={form.state}
                  onChange={(e) => setForm({ ...form, state: e.target.value })}
                  placeholder="Rajasthan"
                />
              </div>
              <div>
                <p className="mb-1.5 text-[13px] font-medium text-ink">
                  Inverter types you repair <span className="text-danger-500">*</span>
                </p>
                <div className="flex flex-wrap gap-2">
                  {REPAIR_SPECIALITIES.map((s) => {
                    const active = form.specialities.includes(s);
                    return (
                      <button
                        key={s}
                        type="button"
                        onClick={() => toggle("specialities", s)}
                        aria-pressed={active}
                        className={`rounded-full px-3 py-1.5 text-[12px] font-medium transition-colors ${
                          active
                            ? "bg-brand-600 text-white"
                            : "border border-line-strong bg-surface text-ink-soft hover:border-brand-300"
                        }`}
                      >
                        {s}
                      </button>
                    );
                  })}
                </div>
                {errors.specialities && (
                  <p className="mt-1 text-xs text-danger-600">{errors.specialities}</p>
                )}
              </div>
              <div>
                <p className="mb-1.5 text-[13px] font-medium text-ink">Service modes</p>
                <div className="flex flex-wrap gap-2">
                  {REPAIR_SERVICE_MODES.map((m) => {
                    const active = form.serviceModes.includes(m.value);
                    return (
                      <button
                        key={m.value}
                        type="button"
                        onClick={() => toggle("serviceModes", m.value)}
                        aria-pressed={active}
                        className={`rounded-full px-3 py-1.5 text-[12px] font-medium transition-colors ${
                          active
                            ? "bg-brand-600 text-white"
                            : "border border-line-strong bg-surface text-ink-soft hover:border-brand-300"
                        }`}
                      >
                        {m.label}
                      </button>
                    );
                  })}
                </div>
              </div>
              <Input
                label="Typical turnaround"
                value={form.turnaround}
                onChange={(e) => setForm({ ...form, turnaround: e.target.value })}
                placeholder="e.g. 24–48 hrs"
              />
              <FileUpload
                label="Company logo (optional)"
                hint="PNG or JPG — shown on your repair vendor card."
                accept="image/*"
                prompt="Upload company logo"
                onFiles={(names) => setForm((f) => ({ ...f, logoName: names[0] ?? "" }))}
                onFilesData={(files) =>
                  setForm((f) => ({ ...f, logoDataUrl: files[0]?.dataUrl ?? "" }))
                }
              />
              {form.logoDataUrl && (
                <p className="flex items-center gap-2 text-[12px] text-success-700">
                  <CheckCircle2 className="h-3.5 w-3.5" aria-hidden /> {form.logoName || "Logo"} ready
                </p>
              )}
            </div>
          )}

          <div className="grid gap-4 sm:grid-cols-2">
            <Input
              label="Your name"
              required
              value={form.name}
              onChange={(e) => setForm({ ...form, name: e.target.value })}
              error={errors.name}
            />
            <Input
              label="Work email"
              type="email"
              required
              value={form.email}
              onChange={(e) => setForm({ ...form, email: e.target.value })}
              error={errors.email}
            />
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            <Input
              label="Phone"
              type="tel"
              required
              value={form.phone}
              onChange={(e) => setForm({ ...form, phone: e.target.value })}
              error={errors.phone}
              placeholder="+91 98xxx xxxxx"
            />
            <Input
              label="Password"
              type="password"
              required
              hint="Min 8 characters"
              value={form.password}
              onChange={(e) => setForm({ ...form, password: e.target.value })}
              error={errors.password}
            />
          </div>
          {serverError && (
            <p className="rounded-lg border border-danger-100 bg-danger-50 px-3 py-2 text-center text-[12.5px] text-danger-700">
              {serverError}
            </p>
          )}
          <Button type="submit" size="lg" loading={submitting} className="w-full">
            Create account <ArrowRight className="h-4 w-4" />
          </Button>
          <p className="text-center text-xs leading-5 text-ink-faint">
            Your account is created in the RAYVIQ database. Engineer accounts stay pending until Super Admin approves them.
          </p>
        </form>
      </Card>

      <div className="mt-4 flex flex-wrap items-center justify-between gap-2 text-[13px] text-ink-muted">
        <p>
          Already registered?{" "}
          <Link href="/login" className="font-medium text-brand-600 hover:text-brand-700">
            Sign in
          </Link>
        </p>
      </div>
    </div>
  );
}
