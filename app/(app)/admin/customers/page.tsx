"use client";

import { useMemo, useState } from "react";
import { Users } from "lucide-react";
import { useStore } from "@/lib/store";
import { Badge } from "@/components/ui/badge";
import { Card, CardHeader, PageHeader, StatCard } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/states";
import { SearchInput } from "@/components/ui/table";
import { Table, THead, TBody, Tr, Td } from "@/components/ui/table";
import { formatDate } from "@/lib/utils";

const TYPE_LABELS: Record<string, string> = {
  end_customer: "End customer",
  dealer: "Dealer",
  epc: "EPC",
};

/** Read-only customer directory for Super Admin. No fake records are added. */
export default function AdminCustomersPage() {
  const { state } = useStore();
  const [query, setQuery] = useState("");

  const customers = useMemo(() => {
    const q = query.trim().toLowerCase();
    const list = [...state.customers].sort((a, b) => (a.createdAt < b.createdAt ? 1 : -1));
    if (!q) return list;
    return list.filter((c) =>
      [c.name, c.phone, c.email ?? "", c.city, c.company ?? ""].some((v) =>
        v.toLowerCase().includes(q),
      ),
    );
  }, [state.customers, query]);

  return (
    <div>
      <PageHeader
        title="Customer management"
        description="All registered RAYVIQ customers across cities and service zones."
      />

      <div className="grid gap-3 sm:grid-cols-3">
        <StatCard label="Total customers" value={state.customers.length} icon={<Users className="h-4 w-4" />} tone="brand" />
        <StatCard label="With AMC coverage" value={state.amcContracts.filter((a) => a.status === "active").length} icon={<Users className="h-4 w-4" />} tone="success" />
        <StatCard label="Cities covered" value={new Set(state.customers.map((c) => c.city)).size} icon={<Users className="h-4 w-4" />} tone="default" />
      </div>

      <Card className="mt-5">
        <CardHeader
          title="Customer directory"
          description="Demo records mirrored from the shared RAYVIQ data store."
          action={<Badge tone="amber">Demo data</Badge>}
        />
        <div className="px-4 pb-2 pt-4 sm:px-5">
          <SearchInput value={query} onChange={setQuery} placeholder="Search name, phone, city…" />
        </div>
        {customers.length === 0 ? (
          <EmptyState icon={<Users className="h-5 w-5" />} title="No customers found" description="Try a different search term." />
        ) : (
          <div className="overflow-x-auto">
            <Table>
              <THead
                columns={[
                  { label: "Customer" },
                  { label: "Type" },
                  { label: "Contact" },
                  { label: "Location" },
                  { label: "Joined" },
                ]}
              />
              <TBody>
                {customers.map((c) => (
                  <Tr key={c.id}>
                    <Td>
                      <span className="block font-medium text-ink">{c.name}</span>
                      {c.company && <span className="block text-[11px] text-ink-faint">{c.company}</span>}
                    </Td>
                    <Td><Badge tone="blue">{TYPE_LABELS[c.type] ?? c.type}</Badge></Td>
                    <Td>
                      <span className="block">{c.phone}</span>
                      {c.email && <span className="block text-[11px] text-ink-faint">{c.email}</span>}
                    </Td>
                    <Td>{c.city}, {c.state} · {c.pincode}</Td>
                    <Td className="whitespace-nowrap text-ink-muted">{formatDate(c.createdAt)}</Td>
                  </Tr>
                ))}
              </TBody>
            </Table>
          </div>
        )}
      </Card>
    </div>
  );
}
