"use client";

import { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { FileSignature, Info } from "lucide-react";
import { useStore } from "@/lib/store";
import type { AmcContract } from "@/lib/types";
import { Button } from "@/components/ui/button";
import { Checkbox, Input, Select, Textarea } from "@/components/ui/form";
import { Modal } from "@/components/ui/modal";
import { PRODUCT_CATEGORY_LABELS } from "@/lib/constants";

interface Props {
  open: boolean;
  onClose: () => void;
  oemId: string | null;
}

type Draft = {
  customerId: string;
  siteId: string;
  equipmentIds: string[];
  planName: string;
  startsOn: string;
  endsOn: string;
  serviceFrequency: AmcContract["serviceFrequency"];
  preventiveVisits: boolean;
  breakdownVisits: boolean;
  labourIncluded: boolean;
  travelIncluded: boolean;
  spareParts: AmcContract["coverage"]["spareParts"];
  responseHours: string;
  notes: string;
};

const emptyDraft = (): Draft => ({
  customerId: "",
  siteId: "",
  equipmentIds: [],
  planName: "",
  startsOn: "",
  endsOn: "",
  serviceFrequency: "quarterly",
  preventiveVisits: true,
  breakdownVisits: true,
  labourIncluded: true,
  travelIncluded: false,
  spareParts: "chargeable",
  responseHours: "24",
  notes: "",
});

const FREQUENCIES = [
  { value: "monthly", label: "Monthly" },
  { value: "quarterly", label: "Quarterly" },
  { value: "half_yearly", label: "Half-yearly" },
  { value: "annual", label: "Annual" },
];

const SPARE_PARTS = [
  { value: "included", label: "Included in contract" },
  { value: "chargeable", label: "Chargeable (pay per use)" },
  { value: "excluded", label: "Excluded" },
];

/**
 * Guided AMC contract creation. The OEM user supplies every commercial and
 * coverage term; on submit the contract is persisted in the shared workspace
 * store and immediately shared with RAYVIQ admin (AMC operations + notification).
 */
export function NewContractModal({ open, onClose, oemId }: Props) {
  const router = useRouter();
  const { state, addAmcContract } = useStore();
  const [draft, setDraft] = useState<Draft>(emptyDraft);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (open) {
      // eslint-disable-next-line react-hooks/set-state-in-effect -- reset the form each time the dialog opens
      setDraft(emptyDraft());
      setErrors({});
    }
  }, [open]);

  const customers = useMemo(
    () =>
      state.customers.filter((c) =>
        state.sites.some(
          (s) =>
            s.customerId === c.id &&
            state.equipment.some((e) => e.siteId === s.id && (!oemId || e.oemId === oemId)),
        ),
      ),
    [state.customers, state.sites, state.equipment, oemId],
  );

  const sites = useMemo(
    () => state.sites.filter((s) => s.customerId === draft.customerId),
    [state.sites, draft.customerId],
  );

  const equipment = useMemo(
    () => state.equipment.filter((e) => e.siteId === draft.siteId && (!oemId || e.oemId === oemId)),
    [state.equipment, draft.siteId, oemId],
  );

  const planSuggestions = useMemo(
    () => [...new Set(state.amcContracts.map((c) => c.planName))],
    [state.amcContracts],
  );

  const set = <K extends keyof Draft>(key: K, value: Draft[K]) => {
    setDraft((d) => ({ ...d, [key]: value }));
    setErrors((e) => ({ ...e, [key]: "" }));
  };

  const validate = (): Record<string, string> => {
    const next: Record<string, string> = {};
    if (!draft.customerId) next.customerId = "Select the customer.";
    if (!draft.siteId) next.siteId = "Select the site covered by this contract.";
    if (!draft.planName.trim()) next.planName = "Enter a plan / contract name.";
    if (!draft.startsOn) next.startsOn = "Select the start date.";
    if (!draft.endsOn) next.endsOn = "Select the end date.";
    if (draft.startsOn && draft.endsOn && draft.endsOn <= draft.startsOn) {
      next.endsOn = "End date must be after the start date.";
    }
    const hours = Number(draft.responseHours);
    if (!Number.isFinite(hours) || hours < 1 || hours > 720) {
      next.responseHours = "Response SLA must be between 1 and 720 hours.";
    }
    if (!draft.preventiveVisits && !draft.breakdownVisits) {
      next.coverage = "Select at least one type of visit.";
    }
    return next;
  };

  const submit = () => {
    const found = validate();
    setErrors(found);
    if (Object.keys(found).length > 0) return;
    setSaving(true);
    const contract = addAmcContract({
      oemId: oemId ?? state.oems[0]?.id ?? "OEM-001",
      customerId: draft.customerId,
      siteId: draft.siteId,
      equipmentIds: draft.equipmentIds,
      planName: draft.planName,
      startsOn: draft.startsOn,
      endsOn: draft.endsOn,
      serviceFrequency: draft.serviceFrequency,
      coverage: {
        preventiveVisits: draft.preventiveVisits,
        breakdownVisits: draft.breakdownVisits,
        labourIncluded: draft.labourIncluded,
        travelIncluded: draft.travelIncluded,
        spareParts: draft.spareParts,
        responseHours: Number(draft.responseHours),
      },
      notes: draft.notes,
    });
    setSaving(false);
    onClose();
    router.push(`/amc/${contract.id}`);
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      size="xl"
      title="New AMC contract"
      description="Enter the customer, covered equipment, term and coverage terms. The finished contract is shared with RAYVIQ admin automatically."
      footer={
        <>
          <Button variant="outline" onClick={onClose}>Cancel</Button>
          <Button onClick={submit} disabled={saving || customers.length === 0}>
            <FileSignature className="h-4 w-4" aria-hidden /> Create & share with admin
          </Button>
        </>
      }
    >
      <div className="space-y-6">
        {customers.length === 0 && (
          <p className="rounded-lg border border-warning-100 bg-warning-50 px-3.5 py-2.5 text-[12px] leading-5 text-warning-700">
            No customers with equipment under your OEM are available yet. Add a site and equipment first.
          </p>
        )}

        {/* 1. Customer & site */}
        <section>
          <h3 className="mb-3 flex items-center gap-2 text-[13px] font-semibold text-ink">
            <span className="flex h-5 w-5 items-center justify-center rounded-full bg-brand-600 text-[10px] text-white">1</span>
            Customer & covered site
          </h3>
          <div className="grid gap-3 sm:grid-cols-2">
            <Select
              label="Customer"
              required
              value={draft.customerId}
              onChange={(e) => {
                set("customerId", e.target.value);
                set("siteId", "");
                set("equipmentIds", []);
              }}
              options={customers.map((c) => ({
                value: c.id,
                label: `${c.name}${c.company ? ` · ${c.company}` : ""} (${c.city})`,
              }))}
              placeholder="Select a customer"
              error={errors.customerId}
            />
            <Select
              label="Site"
              required
              value={draft.siteId}
              onChange={(e) => {
                set("siteId", e.target.value);
                set("equipmentIds", []);
              }}
              options={sites.map((s) => ({
                value: s.id,
                label: `${s.name} · ${s.city} (${s.capacityKw} kW)`,
              }))}
              placeholder={draft.customerId ? "Select a site" : "Select a customer first"}
              error={errors.siteId}
              disabled={!draft.customerId}
            />
          </div>

          <div className="mt-3">
            <p className="mb-1.5 text-[13px] font-medium text-ink">
              Covered equipment <span className="font-normal text-ink-faint">(optional — select all that apply)</span>
            </p>
            {equipment.length === 0 ? (
              <p className="rounded-lg border border-line bg-surface-alt/60 px-3 py-2 text-[12px] text-ink-muted">
                {draft.siteId ? "No equipment is registered at this site." : "Select a site to see its equipment."}
              </p>
            ) : (
              <div className="grid gap-2 sm:grid-cols-2">
                {equipment.map((e) => {
                  const checked = draft.equipmentIds.includes(e.id);
                  return (
                    <label
                      key={e.id}
                      className={`flex cursor-pointer items-start gap-2.5 rounded-lg border px-3 py-2 transition-colors ${
                        checked ? "border-brand-300 bg-brand-50/50" : "border-line bg-surface-alt/40 hover:border-brand-200"
                      }`}
                    >
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={() =>
                          set(
                            "equipmentIds",
                            checked
                              ? draft.equipmentIds.filter((id) => id !== e.id)
                              : [...draft.equipmentIds, e.id],
                          )
                        }
                        className="mt-0.5 h-4 w-4 accent-brand-600"
                      />
                      <span className="min-w-0">
                        <span className="block truncate text-[12px] font-medium text-ink">{e.model}</span>
                        <span className="block truncate text-[11px] text-ink-faint">
                          {e.serialNumber} · {PRODUCT_CATEGORY_LABELS[e.category] ?? e.category} · {e.capacityKw} kW
                        </span>
                      </span>
                    </label>
                  );
                })}
              </div>
            )}
          </div>
        </section>

        {/* 2. Terms */}
        <section className="border-t border-line pt-5">
          <h3 className="mb-3 flex items-center gap-2 text-[13px] font-semibold text-ink">
            <span className="flex h-5 w-5 items-center justify-center rounded-full bg-brand-600 text-[10px] text-white">2</span>
            Contract terms
          </h3>
          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <Input
                label="Plan / contract name"
                required
                list="amc-plan-suggestions"
                value={draft.planName}
                onChange={(e) => set("planName", e.target.value)}
                placeholder="e.g. Voltrix Care — Quarterly Comprehensive"
                error={errors.planName}
              />
              <datalist id="amc-plan-suggestions">
                {planSuggestions.map((name) => <option key={name} value={name} />)}
              </datalist>
            </div>
            <Select
              label="Service frequency"
              value={draft.serviceFrequency}
              onChange={(e) => set("serviceFrequency", e.target.value as Draft["serviceFrequency"])}
              options={FREQUENCIES}
            />
            <Input
              label="Start date"
              required
              type="date"
              value={draft.startsOn}
              onChange={(e) => set("startsOn", e.target.value)}
              error={errors.startsOn}
            />
            <Input
              label="End date"
              required
              type="date"
              value={draft.endsOn}
              onChange={(e) => set("endsOn", e.target.value)}
              error={errors.endsOn}
            />
          </div>
        </section>

        {/* 3. Coverage */}
        <section className="border-t border-line pt-5">
          <h3 className="mb-3 flex items-center gap-2 text-[13px] font-semibold text-ink">
            <span className="flex h-5 w-5 items-center justify-center rounded-full bg-brand-600 text-[10px] text-white">3</span>
            Coverage & SLA
          </h3>
          <div className="grid gap-3 sm:grid-cols-2">
            <div className="space-y-2.5 rounded-lg border border-line bg-surface-alt/40 p-3.5">
              <Checkbox checked={draft.preventiveVisits} onChange={(v) => set("preventiveVisits", v)} label="Preventive maintenance visits" />
              <Checkbox checked={draft.breakdownVisits} onChange={(v) => set("breakdownVisits", v)} label="Breakdown visits" />
              <Checkbox checked={draft.labourIncluded} onChange={(v) => set("labourIncluded", v)} label="Labour included" />
              <Checkbox checked={draft.travelIncluded} onChange={(v) => set("travelIncluded", v)} label="Travel included" />
              {errors.coverage && <p className="text-xs text-danger-600">{errors.coverage}</p>}
            </div>
            <div className="space-y-3">
              <Select
                label="Spare parts policy"
                value={draft.spareParts}
                onChange={(e) => set("spareParts", e.target.value as Draft["spareParts"])}
                options={SPARE_PARTS}
              />
              <Input
                label="Response SLA (hours)"
                required
                type="number"
                min={1}
                max={720}
                value={draft.responseHours}
                onChange={(e) => set("responseHours", e.target.value)}
                error={errors.responseHours}
                hint="Drives AMC escalation thresholds"
              />
            </div>
          </div>
          <div className="mt-3">
            <Textarea
              label="Notes & special terms"
              hint="Optional — commercial terms, exclusions, customer commitments"
              value={draft.notes}
              onChange={(e) => set("notes", e.target.value)}
              placeholder="e.g. Spare parts billed at actuals with prior written approval."
              rows={3}
            />
          </div>
        </section>

        <div className="flex items-start gap-2 rounded-lg border border-brand-100 bg-brand-50 px-3.5 py-2.5 text-[12px] leading-5 text-brand-700">
          <Info className="mt-0.5 h-4 w-4 shrink-0" aria-hidden />
          On creation, the agreement is added to your workspace and shared with RAYVIQ Super Admin in
          AMC operations. Warranty and replacement decisions always remain with the OEM.
        </div>
      </div>
    </Modal>
  );
}
