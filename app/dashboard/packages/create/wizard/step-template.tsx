"use client";

import { useState } from "react";
import { CheckCircle2 } from "lucide-react";
import { SectionCard } from "./shared";
import type { PackageFormState, WizardStepId } from "./use-package-form";
import { useSavedTemplates, type Template } from "../package-template-data";

function summarize(template: Template) {
  const stageCount = template.itineraryStageIds.hajj.length + template.itineraryStageIds.umrah.length;
  const hotels = template.accommodationSuggestions.filter((item) => item.city.trim());
  return {
    stageCount,
    inclusionCount: template.inclusionIds.length,
    documentCount: template.documentIds.length,
    hotels,
  };
}

function TemplateCard({
  level, title, description, template, selected, onUse,
}: {
  level: "standard" | "premium" | "luxury";
  title: string;
  description: string;
  template: Template;
  selected: boolean;
  onUse: () => void;
}) {
  const summary = summarize(template);
  return (
    <button
      type="button"
      onClick={onUse}
      className={`flex flex-col gap-4 rounded-2xl border p-6 text-left transition-colors ${selected ? "border-[#0d7d5f] bg-[#eafbf3]" : "border-[#dbe2de] bg-white hover:border-[#b7c4bf]"}`}
    >
      <div className="flex items-center justify-between">
        <h3 className="font-brand text-xl font-bold text-[#17201c]">{title}</h3>
        {selected && (
          <span className="flex items-center gap-1 rounded-full bg-[#0d7d5f] px-3 py-1 text-xs font-bold text-white">
            <CheckCircle2 className="size-3.5" /> Selected
          </span>
        )}
      </div>
      <p className="text-sm text-[#68716d]">{description}</p>
      <ul className="space-y-1.5 text-sm text-[#36413d]">
        <li>{summary.inclusionCount} inclusions preselected</li>
        <li>{summary.stageCount} itinerary stages preselected (Hajj + Umrah)</li>
        <li>{summary.documentCount} required documents preselected</li>
        {summary.hotels.map((hotel) => (
          <li key={hotel.city}>{hotel.city}: {hotel.expectedStandard || "standard not set"}</li>
        ))}
      </ul>
      <span className="mt-auto inline-flex h-10 items-center justify-center rounded-lg bg-[#0d7d5f] px-4 text-sm font-bold text-white">
        Use {title} template
      </span>
    </button>
  );
}

export function StepTemplate({ state, onContinue }: { state: PackageFormState; onContinue: (step: WizardStepId) => void }) {
  const { applyTemplate, form, selectedInclusionIds, selectedDocumentIds, accommodationDetails } = state;
  const { templates, loading } = useSavedTemplates();
  const [applied, setApplied] = useState<"standard" | "premium" | "luxury" | null>(null);

  const useTemplate = (level: "standard" | "premium" | "luxury") => {
    const hasExistingContent = Boolean(
      form.description.trim() || form.itinerary.trim() || selectedInclusionIds.length || selectedDocumentIds.length || accommodationDetails.length,
    );
    if (hasExistingContent && !window.confirm(
      "Apply this template? It replaces the description, itinerary, inclusions, required documents, accommodation suggestions and any payment defaults configured in the template. You can still edit anything afterwards.",
    )) return;
    applyTemplate(templates[level], level);
    setApplied(level);
    onContinue("start");
  };

  return (
    <SectionCard title="Start from a template" description="Pick Silver, Gold or Platinum to prefill the description, itinerary, inclusions, documents and accommodation suggestions through every step. You can edit anything afterwards.">
      {loading ? (
        <p className="text-sm text-[#68716d]">Loading templates…</p>
      ) : (
        <div className="grid gap-4 sm:grid-cols-3">
          <TemplateCard
            level="standard"
            title="Silver"
            description="Comfortable, budget-conscious accommodation and service."
            template={templates.standard}
            selected={applied === "standard"}
            onUse={() => useTemplate("standard")}
          />
          <TemplateCard
            level="premium"
            title="Gold"
            description="Higher standard hotels, closer proximity and added services."
            template={templates.premium}
            selected={applied === "premium"}
            onUse={() => useTemplate("premium")}
          />
          <TemplateCard
            level="luxury"
            title="Platinum"
            description="Top-tier hotels within walking distance and a dedicated guide."
            template={templates.luxury}
            selected={applied === "luxury"}
            onUse={() => useTemplate("luxury")}
          />
        </div>
      )}
      <div className="flex items-center justify-between gap-3">
        <button type="button" onClick={() => onContinue("start")} className="text-sm font-bold text-[#0d7d5f] hover:underline">
          Skip, I&apos;ll fill everything in manually
        </button>
        <a href="/dashboard/packages/templates" target="_blank" rel="noopener noreferrer" className="text-sm font-semibold text-[#68716d] hover:underline">
          Manage templates
        </a>
      </div>
    </SectionCard>
  );
}
