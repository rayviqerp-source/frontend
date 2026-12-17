"use client";

import { useState } from "react";
import Link from "next/link";
import { Radio, Save, Wrench } from "lucide-react";
import { useMyEngineer } from "@/lib/session";
import { useStore } from "@/lib/store";
import { Badge, VerificationBadge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardHeader, PageHeader, StatCard } from "@/components/ui/card";
import { Input } from "@/components/ui/form";
import { EmptyState } from "@/components/ui/states";
import type { Engineer } from "@/lib/types";
import { cn } from "@/lib/utils";

const OPTIONS: { value: Engineer["availability"]; label: string; hint: string }[] = [
  { value: "available", label: "Available", hint: "Eligible for new assignments" },
  { value: "busy", label: "Busy", hint: "Working — no new jobs for now" },
  { value: "offline", label: "Offline", hint: "Not accepting work" },
];

/** Engineer-controlled availability. Approval remains with RAYVIQ Super Admin. */
export default function EngineerAvailabilityPage() {
  const engineer = useMyEngineer();
  const { updateEngineer, toast } = useStore();
  const [form, setForm] = useState<{
    availability: Engineer["availability"];
    serviceRadiusKm: number;
    maxLoad: number;
  } | null>(null);

  if (!engineer) {
    return (
      <EmptyState
        icon={<Wrench className="h-5 w-5" />}
        title="No engineer profile linked"
        description="An engineer account is required to manage availability."
        action={<Link href="/dashboard"><Button variant="outline">Back to overview</Button></Link>}
      />
    );
  }

  const draft = form ?? {
    availability: engineer.availability,
    serviceRadiusKm: engineer.serviceRadiusKm,
    maxLoad: engineer.maxLoad,
  };

  const save = () => {
    updateEngineer(engineer.id, draft);
    setForm(null);
    toast("Availability saved", { description: "Changes are stored locally for this demo." });
  };

  return (
    <div className="mx-auto max-w-4xl">
      <PageHeader
        title="Availability"
        description="Control whether you can receive new jobs and how far you travel."
      />

      <div className="grid gap-3 sm:grid-cols-3">
        <StatCard label="Status" value={engineer.availability} icon={<Radio className="h-4 w-4" />} tone="brand" />
        <StatCard label="Service radius" value={`${engineer.serviceRadiusKm} km`} icon={<Radio className="h-4 w-4" />} tone="default" />
        <StatCard label="Current load" value={`${engineer.currentLoad}/${engineer.maxLoad}`} icon={<Wrench className="h-4 w-4" />} tone="default" />
      </div>

      <Card className="mt-5">
        <CardHeader
          title="Your availability"
          description="Only approved engineers are eligible for customer bookings and OEM assignments."
          action={<VerificationBadge status={engineer.verification} />}
        />
        <div className="space-y-4 p-5">
          <div className="grid gap-2 sm:grid-cols-3">
            {OPTIONS.map((o) => (
              <button
                key={o.value}
                type="button"
                aria-pressed={draft.availability === o.value}
                onClick={() => setForm({ ...draft, availability: o.value })}
                className={cn(
                  "rounded-xl border p-3 text-left transition-colors",
                  draft.availability === o.value
                    ? "border-brand-400 bg-brand-50/60"
                    : "border-line bg-surface hover:border-brand-200",
                )}
              >
                <span className="block text-[13px] font-semibold text-ink">{o.label}</span>
                <span className="mt-0.5 block text-[11px] text-ink-muted">{o.hint}</span>
              </button>
            ))}
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <Input
              label="Service radius (km)"
              type="number"
              min={1}
              value={draft.serviceRadiusKm}
              onChange={(e) => setForm({ ...draft, serviceRadiusKm: Number(e.target.value) })}
            />
            <Input
              label="Maximum concurrent jobs"
              type="number"
              min={1}
              value={draft.maxLoad}
              onChange={(e) => setForm({ ...draft, maxLoad: Number(e.target.value) })}
            />
          </div>

          <div className="flex items-center justify-between border-t border-line pt-4">
            <Badge tone="amber">Demo data · saved locally</Badge>
            <Button onClick={save} disabled={!form}>
              <Save className="h-4 w-4" /> Save availability
            </Button>
          </div>
        </div>
      </Card>
    </div>
  );
}
