"use client";

import Link from "next/link";
import { Banknote, CheckCircle2, Star, Wrench } from "lucide-react";
import { useMyEngineer } from "@/lib/session";
import { useStore } from "@/lib/store";
import { formatDate } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Card, CardHeader, PageHeader, StatCard } from "@/components/ui/card";
import { Badge, StatusBadge } from "@/components/ui/badge";
import { EmptyState } from "@/components/ui/states";
import { Table, THead, TBody, Tr, Td } from "@/components/ui/table";

/**
 * Earnings overview. The demo store has no payout ledger, so this page shows
 * completed-job volume and performance only — it does not invent money figures.
 */
export default function EngineerEarningsPage() {
  const engineer = useMyEngineer();
  const { state } = useStore();

  if (!engineer) {
    return (
      <EmptyState
        icon={<Wrench className="h-5 w-5" />}
        title="No engineer profile linked"
        description="An engineer account is required to view performance."
        action={<Link href="/dashboard"><Button variant="outline">Back to overview</Button></Link>}
      />
    );
  }

  const completed = state.tickets
    .filter((t) => t.assignedEngineerId === engineer.id && (t.status === "completed" || t.status === "closed"))
    .sort((a, b) => (a.updatedAt < b.updatedAt ? 1 : -1));

  return (
    <div className="mx-auto max-w-5xl">
      <PageHeader
        title="Earnings & performance"
        description="Completed work and service quality for your profile."
      />

      <div className="grid gap-3 sm:grid-cols-3">
        <StatCard label="Completed jobs" value={completed.length} icon={<CheckCircle2 className="h-4 w-4" />} tone="success" />
        <StatCard label="Average rating" value={engineer.rating.toFixed(1)} icon={<Star className="h-4 w-4" />} tone="brand" />
        <StatCard label="Acceptance rate" value={`${engineer.acceptanceRate}%`} icon={<Banknote className="h-4 w-4" />} tone="default" />
      </div>

      <Card className="mt-5">
        <CardHeader
          title="Completed jobs"
          description="Service work attributed to your engineer profile."
          action={<Badge tone="amber">Demo data</Badge>}
        />
        {completed.length === 0 ? (
          <EmptyState
            icon={<CheckCircle2 className="h-5 w-5" />}
            title="No completed jobs yet"
            description="Completed assignments will be listed here."
          />
        ) : (
          <div className="overflow-x-auto">
            <Table>
              <THead
                columns={[
                  { label: "Request" },
                  { label: "Customer" },
                  { label: "Location" },
                  { label: "Completed" },
                  { label: "Status" },
                ]}
              />
              <TBody>
                {completed.map((t) => (
                  <Tr key={t.id}>
                    <Td>
                      <Link href={`/engineer/assignments/${t.id}`} className="font-medium text-brand-700 hover:underline">
                        {t.ref}
                      </Link>
                    </Td>
                    <Td>{t.contact.name}</Td>
                    <Td>{t.location.city}, {t.location.state}</Td>
                    <Td className="whitespace-nowrap text-ink-muted">{formatDate(t.closedAt ?? t.updatedAt)}</Td>
                    <Td><StatusBadge status={t.status} /></Td>
                  </Tr>
                ))}
              </TBody>
            </Table>
          </div>
        )}
      </Card>

      <p className="mt-4 text-[11px] text-ink-faint">
        Payout amounts and commission are not simulated here — no payment totals are shown because none are recorded in this demo.
      </p>
    </div>
  );
}
