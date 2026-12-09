"use client";

import { SectionCard } from "./shared";
import type { PackageFormState, WizardStepId } from "./use-package-form";
import { DOCUMENT_CHECKLIST, itineraryStagesForType, tierLabel, type PackageWizardType } from "./wizard-content";

function Row({ label, value }: { label: string; value: React.ReactNode }) {
  return (
    <div className="flex items-start justify-between gap-4 border-b border-[#eef1ef] py-2 text-sm last:border-0">
      <span className="text-[#68716d]">{label}</span>
      <span className="text-right font-semibold text-[#17201c]">{value}</span>
    </div>
  );
}

export function StepReview({ state, onEditStep }: { state: PackageFormState; onEditStep: (step: WizardStepId) => void }) {
  const { form, update, selectedOperator, priceOnRequest, packagePrice, selectedInclusionIds, selectedItineraryIds, selectedDocumentIds, datesConfirmed, isEdit } = state;
  const stages = itineraryStagesForType(form.type as PackageWizardType);

  const sections: { title: string; step: WizardStepId; rows: { label: string; value: React.ReactNode }[] }[] = [
    {
      title: "Start",
      step: "start",
      rows: [
        { label: "Package type", value: form.type },
        { label: "Tier", value: tierLabel(form.serviceLevel) },
        { label: "Operator", value: selectedOperator ? (selectedOperator.companyName || selectedOperator.tradingName) : "Not selected" },
        { label: "Title", value: form.title || "Untitled" },
      ],
    },
    {
      title: "Journey",
      step: "journey",
      rows: [
        { label: "Duration", value: form.duration ? `${form.duration} days` : "Not set" },
        { label: "Pilgrim slots", value: form.capacity || "Not set" },
        { label: "Departure city", value: form.departingFrom || "Not set" },
        { label: "Destination", value: form.goingTo || "Not yet confirmed" },
        datesConfirmed
          ? { label: "Departure / return", value: `${form.departureDate || "—"} / ${form.returnDate || "—"}` }
          : { label: "Expected departure range", value: `${form.expectedDepartureStart || "—"} to ${form.expectedDepartureEnd || "—"}` },
      ],
    },
    {
      title: "Services and stay",
      step: "services",
      rows: [
        { label: "Inclusions", value: selectedInclusionIds.length ? `${selectedInclusionIds.length} selected` : "None selected" },
        { label: "Hotels", value: `${state.accommodationDetails.length} added` },
      ],
    },
    {
      title: "Itinerary",
      step: "itinerary",
      rows: [
        { label: "Stages", value: stages.length ? `${selectedItineraryIds.length} of ${stages.length} selected` : "Free text" },
        { label: "Documents", value: `${selectedDocumentIds.length} of ${DOCUMENT_CHECKLIST.length} selected` },
      ],
    },
    {
      title: "Price",
      step: "price",
      rows: [
        { label: "Price", value: priceOnRequest ? "On request" : packagePrice > 0 ? `₦${packagePrice.toLocaleString()}` : "Not set" },
        { label: "Payment plan", value: form.paymentPlan.replaceAll("_", " ").toLowerCase() },
        { label: "Sales status", value: form.salesStatus },
      ],
    },
  ];

  return (
    <div className="space-y-6">
      <SectionCard title="Review" description="Check everything looks right before publishing. You can jump back to any step to make changes.">
        <label className="block text-sm font-semibold text-[#52605a]">
          Package status
          <select disabled={!isEdit} value={form.status} onChange={(event) => update("status", event.target.value)} className="mt-1.5 h-11 w-full rounded-lg border border-[#d3dad7] bg-[#f8faf9] px-3 text-sm font-normal sm:w-64">
            <option value="draft">Draft</option>
            <option value="active">Active</option>
            <option value="inactive">Inactive</option>
          </select>
          <span className="mt-1 block text-xs font-normal text-[#68716d]">New packages are saved as drafts and can be activated after review.</span>
        </label>
      </SectionCard>
      {sections.map((section) => (
        <SectionCard key={section.step} title={section.title}>
          <div>
            {section.rows.map((row) => (
              <Row key={row.label} label={row.label} value={row.value} />
            ))}
          </div>
          <button type="button" onClick={() => onEditStep(section.step)} className="text-sm font-bold text-[#0d7d5f] hover:underline">
            Edit {section.title.toLowerCase()}
          </button>
        </SectionCard>
      ))}
    </div>
  );
}
