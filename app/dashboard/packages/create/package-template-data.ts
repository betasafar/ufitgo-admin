// Shared template data model + fetch helper, used both by the dedicated template-management
// page (app/dashboard/packages/templates) and by the wizard's "Template" step, which only
// needs to read saved templates and apply one — it does not edit or save them.

import { useEffect, useState } from "react";
import { DOCUMENT_CHECKLIST, HAJJ_ITINERARY_STAGES, UMRAH_ITINERARY_STAGES } from "./wizard/wizard-content";

export type AccommodationSuggestion = { city: string; expectedStandard: string };

// A template captures everything the wizard can prefill in one click: wording, the itinerary
// and document checklists (per pilgrimage type, since Hajj and Umrah stages differ), inclusion
// and room-sharing presets, suggested hotel standards per city, and optional payment defaults.
// It never sets an actual price or registration fee amount — those stay package-specific.
export type Template = {
  description: string;
  itineraryStageIds: { hajj: string[]; umrah: string[] };
  itineraryNote: string;
  inclusionIds: string[];
  inclusionsNote: string;
  documentIds: string[];
  documentsNote: string;
  accommodationSuggestions: AccommodationSuggestion[];
  roomSharingIds: string[];
  accommodationNote: string;
  servicesNote: string;
  priceBasis: string;
  exclusions: string;
  childPolicy: string;
  registrationFeeBasis?: "per_booking" | "per_traveller";
  installmentSplit?: 30 | 50 | 60 | 70;
  agePricingRule?: { adultAge: number; infantAge: number; childDiscountPercent: number | null; infantDiscountPercent: number | null } | null;
};

export type Templates = { standard: Template; premium: Template; luxury: Template };

const allHajjStages = HAJJ_ITINERARY_STAGES.map((stage) => stage.id);
const allUmrahStages = UMRAH_ITINERARY_STAGES.map((stage) => stage.id);
const allDocuments = DOCUMENT_CHECKLIST.map((item) => item.id);

// Silver/Gold/Platinum tiers map onto the backend's existing standard/premium/luxury service
// levels. Star rating and room sharing follow common Umrah/Hajj operator practice: 3-star for
// Silver, 4-star for Gold, 5-star for Platinum, with room sharing getting more private as the
// tier goes up.
export const emptyTemplates: Templates = {
  standard: {
    description: "This Standard package offers reliable, budget-friendly service with the essentials covered. Review the departure dates, accommodation, inclusions and terms before booking. Expected details are not yet confirmed.",
    itineraryStageIds: { hajj: allHajjStages, umrah: allUmrahStages },
    itineraryNote: "",
    inclusionIds: ["visa", "flight", "accommodation", "transport", "meals"],
    inclusionsNote: "",
    documentIds: allDocuments,
    documentsNote: "",
    accommodationSuggestions: [
      { city: "Makkah", expectedStandard: "3-star, shuttle bus access to the Haram (not yet confirmed)" },
      { city: "Madinah", expectedStandard: "3-star, within walking distance of the Prophet's Mosque (not yet confirmed)" },
    ],
    roomSharingIds: ["quad", "triple"],
    accommodationNote: "",
    servicesNote: "Ground transport by coach between cities.",
    priceBasis: "Price is per pilgrim, based on the room sharing selected.",
    exclusions: "Personal expenses, laundry, and optional ziyarah tours.",
    childPolicy: "Children travel at the same price as adults unless an age-based discount is configured. Infant policy is set by the operator.",
    registrationFeeBasis: "per_traveller",
    installmentSplit: 50,
  },
  premium: {
    description: "This Premium package offers enhanced comfort with better-located hotels and additional services for a more comfortable pilgrimage experience. Review the departure dates, accommodation, inclusions and terms before booking. Expected details are not yet confirmed.",
    itineraryStageIds: { hajj: allHajjStages, umrah: allUmrahStages },
    itineraryNote: "",
    inclusionIds: ["visa", "flight", "accommodation", "transport", "meals", "guide"],
    inclusionsNote: "",
    documentIds: allDocuments,
    documentsNote: "",
    accommodationSuggestions: [
      { city: "Makkah", expectedStandard: "4-star, closer to the Haram (not yet confirmed)" },
      { city: "Madinah", expectedStandard: "4-star, closer to the Prophet's Mosque (not yet confirmed)" },
    ],
    roomSharingIds: ["triple", "double"],
    accommodationNote: "",
    servicesNote: "Private ground transport and a guide for key stops.",
    priceBasis: "Price is per pilgrim, based on the room sharing selected.",
    exclusions: "Personal expenses and laundry.",
    childPolicy: "Children travel at the same price as adults unless an age-based discount is configured. Infant policy is set by the operator.",
    registrationFeeBasis: "per_traveller",
    installmentSplit: 50,
  },
  luxury: {
    description: "This Luxury package offers premium hotels within walking distance of the Haram and the Prophet's Mosque, with a dedicated scholar/guide throughout. Review the departure dates, accommodation, inclusions and terms before booking. Expected details are not yet confirmed.",
    itineraryStageIds: { hajj: allHajjStages, umrah: allUmrahStages },
    itineraryNote: "",
    inclusionIds: ["visa", "flight", "accommodation", "transport", "meals", "guide", "ziyarah", "kit", "zamzam"],
    inclusionsNote: "",
    documentIds: allDocuments,
    documentsNote: "",
    accommodationSuggestions: [
      { city: "Makkah", expectedStandard: "5-star, within 200m of the Haram (not yet confirmed)" },
      { city: "Madinah", expectedStandard: "5-star, within 100m of the Prophet's Mosque (not yet confirmed)" },
    ],
    roomSharingIds: ["double"],
    accommodationNote: "",
    servicesNote: "Private ground transport and an experienced scholar/guide throughout.",
    priceBasis: "Price is per pilgrim, based on the room sharing selected.",
    exclusions: "Personal expenses and laundry.",
    childPolicy: "Children travel at the same price as adults unless an age-based discount is configured. Infant policy is set by the operator.",
    registrationFeeBasis: "per_traveller",
    installmentSplit: 30,
  },
};

// Accepts whatever shape was last saved, including the older description+itinerary-only
// format, and fills in defaults for anything new or malformed so old data never crashes the
// UI or silently disappears (a bare legacy `itinerary` string becomes the "additional notes"
// field, since we can't know which checklist stages it corresponded to).
export function normalizeTemplate(raw: unknown, fallback: Template): Template {
  const value = (raw && typeof raw === "object" ? raw : {}) as Record<string, unknown>;
  const stageIds = (value.itineraryStageIds && typeof value.itineraryStageIds === "object" ? value.itineraryStageIds : {}) as Record<string, unknown>;
  return {
    description: typeof value.description === "string" ? value.description : fallback.description,
    itineraryStageIds: {
      hajj: Array.isArray(stageIds.hajj) ? stageIds.hajj.filter((id): id is string => typeof id === "string") : fallback.itineraryStageIds.hajj,
      umrah: Array.isArray(stageIds.umrah) ? stageIds.umrah.filter((id): id is string => typeof id === "string") : fallback.itineraryStageIds.umrah,
    },
    itineraryNote: typeof value.itineraryNote === "string" ? value.itineraryNote : typeof value.itinerary === "string" ? value.itinerary : fallback.itineraryNote,
    inclusionIds: Array.isArray(value.inclusionIds) ? value.inclusionIds.filter((id): id is string => typeof id === "string") : fallback.inclusionIds,
    inclusionsNote: typeof value.inclusionsNote === "string" ? value.inclusionsNote : fallback.inclusionsNote,
    documentIds: Array.isArray(value.documentIds) ? value.documentIds.filter((id): id is string => typeof id === "string") : fallback.documentIds,
    documentsNote: typeof value.documentsNote === "string" ? value.documentsNote : fallback.documentsNote,
    accommodationSuggestions: Array.isArray(value.accommodationSuggestions)
      ? (value.accommodationSuggestions as unknown[]).map((item) => ({
          city: typeof (item as AccommodationSuggestion)?.city === "string" ? (item as AccommodationSuggestion).city : "",
          expectedStandard: typeof (item as AccommodationSuggestion)?.expectedStandard === "string" ? (item as AccommodationSuggestion).expectedStandard : "",
        }))
      : fallback.accommodationSuggestions,
    roomSharingIds: Array.isArray(value.roomSharingIds) ? value.roomSharingIds.filter((id): id is string => typeof id === "string") : fallback.roomSharingIds,
    accommodationNote: typeof value.accommodationNote === "string" ? value.accommodationNote : fallback.accommodationNote,
    servicesNote: typeof value.servicesNote === "string" ? value.servicesNote : fallback.servicesNote,
    priceBasis: typeof value.priceBasis === "string" ? value.priceBasis : fallback.priceBasis,
    exclusions: typeof value.exclusions === "string" ? value.exclusions : fallback.exclusions,
    childPolicy: typeof value.childPolicy === "string" ? value.childPolicy : fallback.childPolicy,
    registrationFeeBasis: value.registrationFeeBasis === "per_booking" || value.registrationFeeBasis === "per_traveller" ? value.registrationFeeBasis : undefined,
    installmentSplit: [30, 50, 60, 70].includes(value.installmentSplit as number) ? (value.installmentSplit as 30 | 50 | 60 | 70) : undefined,
    agePricingRule: value.agePricingRule === undefined ? undefined : (value.agePricingRule as Template["agePricingRule"]),
  };
}

export function normalizeTemplates(value: unknown): Templates {
  const record = (value && typeof value === "object" ? value : {}) as { standard?: unknown; premium?: unknown; luxury?: unknown };
  return {
    standard: normalizeTemplate(record.standard, emptyTemplates.standard),
    premium: normalizeTemplate(record.premium, emptyTemplates.premium),
    luxury: normalizeTemplate(record.luxury, emptyTemplates.luxury),
  };
}

export async function fetchSavedTemplates(): Promise<Templates> {
  const response = await fetch("/api/admin/platform-settings", { cache: "no-store" });
  if (!response.ok) throw new Error("Unable to load templates.");
  const payload = await response.json();
  const list = Array.isArray(payload?.data) ? payload.data : payload;
  if (!Array.isArray(list)) throw new Error("Invalid settings response.");
  const value = list.find((setting) => setting.key === "PACKAGE_TEMPLATES_V1")?.value;
  return normalizeTemplates(value);
}

export async function saveTemplates(templates: Templates): Promise<void> {
  const response = await fetch("/api/admin/platform-settings/PACKAGE_TEMPLATES_V1", {
    method: "PUT",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ value: templates, description: "Reusable package wording, checklists and payment defaults for Standard, Premium and Luxury" }),
  });
  if (!response.ok) throw new Error("Unable to save templates.");
}

// Read-only consumer hook (used by the wizard's Template step). The management page keeps its
// own load logic since it also needs editable local state and a loaded/not-yet-loaded flag.
export function useSavedTemplates() {
  const [templates, setTemplates] = useState<Templates>(emptyTemplates);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    let active = true;
    fetchSavedTemplates()
      .then((value) => { if (active) setTemplates(value); })
      .catch((err) => { if (active) setError(err instanceof Error ? err.message : "Unable to load templates."); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, []);

  return { templates, loading, error };
}
