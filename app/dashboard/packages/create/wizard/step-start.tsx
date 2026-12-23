"use client";

import { AppSelect } from "@/components/ui/app-select";
import { Field, RadioCard, SectionCard } from "./shared";
import type { PackageFormState } from "./use-package-form";

const types: { value: "umrah" | "hajj" | "tour"; label: string; description: string }[] = [
  { value: "umrah", label: "Umrah", description: "Year-round pilgrimage, optionally in the Ramadan season." },
  { value: "hajj", label: "Hajj", description: "Annual pilgrimage. Departure dates are often confirmed later." },
  { value: "tour", label: "Local tour", description: "Other guided travel packages." },
];

const serviceLevels: { value: "standard" | "premium" | "luxury"; label: string; description: string }[] = [
  { value: "standard", label: "Silver", description: "Comfortable, budget-conscious accommodation and service." },
  { value: "premium", label: "Gold", description: "Higher standard hotels, closer proximity and added services." },
  { value: "luxury", label: "Platinum", description: "Top-tier hotels within walking distance and a dedicated guide." },
];

export function StepStart({ state }: { state: PackageFormState }) {
  const { form, setForm, operators, operatorId, setOperatorId, setTitle } = state;

  return (
    <SectionCard title="Start a new package" description="Choose the kind of trip and who it belongs to.">
      <div>
        <p className="text-sm font-semibold text-[#52605a]">Package type</p>
        <div className="mt-2 grid gap-3 sm:grid-cols-3">
          {types.map((type) => (
            <RadioCard
              key={type.value}
              label={type.label}
              description={type.description}
              selected={form.type === type.value}
              onSelect={() => setForm((current) => ({ ...current, type: type.value, season: type.value === "umrah" ? current.season : "" }))}
            />
          ))}
        </div>
      </div>
      <div>
        <p className="text-sm font-semibold text-[#52605a]">Tier</p>
        <div className="mt-2 grid gap-3 sm:grid-cols-3">
          {serviceLevels.map((level) => (
            <RadioCard
              key={level.value}
              label={level.label}
              description={level.description}
              selected={form.serviceLevel === level.value}
              onSelect={() => setForm((current) => ({ ...current, serviceLevel: level.value }))}
            />
          ))}
        </div>
      </div>
      <label className="block text-sm font-semibold text-[#52605a]">
        Operator
        <AppSelect
          value={operatorId}
          onValueChange={setOperatorId}
          options={[
            { value: "", label: "Select operator" },
            ...operators.map((operator) => ({ value: String(operator.id), label: operator.companyName || operator.tradingName || operator.email })),
          ]}
          className="mt-1.5 w-full"
        />
      </label>
      <Field label="Package title" value={form.title} onChange={setTitle} required hint="Suggested from the package type and service level — edit freely." />
      <Field
        label="Option name (optional)"
        value={form.variantLabel}
        onChange={(value) => setForm((current) => ({ ...current, variantLabel: value.slice(0, 60) }))}
        hint='Names this package within its trip, for example "VIP Single" or "Gold". Travellers see packages of one trip together and choose by this name. Leave blank if it is the only option.'
      />
    </SectionCard>
  );
}
