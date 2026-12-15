// Canonical checklist content + text-composition helpers for the package wizard.
//
// The backend only stores itinerary / requiredDocuments / inclusions / servicesDisclosure /
// accommodation as free text (see CreatePackageDto). Rather than changing the schema, the
// wizard presents admins with simple checkboxes and composes good default free text from
// whatever is selected. Admins can always override the generated text directly.

export type PackageWizardType = "umrah" | "hajj" | "tour";

export type ChecklistItem = { id: string; label: string; text: string };

export const HAJJ_ITINERARY_STAGES: ChecklistItem[] = [
  { id: "depart", label: "Depart Nigeria", text: "Depart Nigeria for Saudi Arabia." },
  { id: "ihram", label: "Ihram at Miqat", text: "Enter the state of Ihram at the Miqat." },
  { id: "umrah", label: "Umrah (Tawaf and Sa'i)", text: "Perform Umrah: Tawaf and Sa'i." },
  { id: "mina", label: "Mina (8th Dhul Hijjah)", text: "Move to Mina on the 8th of Dhul Hijjah." },
  { id: "arafah", label: "Day of Arafah", text: "Stand at Arafah on the 9th of Dhul Hijjah." },
  { id: "muzdalifah", label: "Muzdalifah", text: "Stay overnight at Muzdalifah." },
  { id: "jamarat", label: "Jamarat, sacrifice and shaving", text: "Stone the Jamarat, perform sacrifice and shave or trim hair." },
  { id: "tawaf-ifadah", label: "Tawaf al-Ifadah and Sa'i", text: "Perform Tawaf al-Ifadah and Sa'i." },
  { id: "tashriq", label: "Days of Tashriq", text: "Stay in Mina for the days of Tashriq, stoning the Jamarat each day." },
  { id: "farewell", label: "Farewell Tawaf", text: "Perform the Farewell Tawaf before leaving Makkah." },
  { id: "madinah", label: "Madinah visit", text: "Visit Madinah and the Prophet's Mosque." },
  { id: "return", label: "Return to Nigeria", text: "Return to Nigeria." },
];

export const UMRAH_ITINERARY_STAGES: ChecklistItem[] = [
  { id: "depart", label: "Depart Nigeria", text: "Depart Nigeria for Saudi Arabia." },
  { id: "arrival-ihram", label: "Arrival and Ihram", text: "Arrive in Saudi Arabia and enter the state of Ihram." },
  { id: "umrah", label: "Umrah (Tawaf and Sa'i)", text: "Perform Umrah: Tawaf and Sa'i." },
  { id: "ziyarah-makkah", label: "Ziyarah in Makkah", text: "Visit historical and religious sites in Makkah." },
  { id: "madinah", label: "Travel to Madinah and Ziyarah", text: "Travel to Madinah and visit the Prophet's Mosque and surrounding sites." },
  { id: "return", label: "Return to Nigeria", text: "Return to Nigeria." },
];

export const DOCUMENT_CHECKLIST: ChecklistItem[] = [
  { id: "passport", label: "International passport (valid 6+ months)", text: "International passport valid for at least 6 months" },
  { id: "photographs", label: "Passport photographs", text: "Recent passport photographs" },
  { id: "yellow-fever", label: "Yellow fever vaccination card", text: "Yellow fever vaccination card" },
  { id: "meningitis", label: "Meningitis vaccination certificate", text: "Meningitis vaccination certificate" },
  { id: "nin", label: "National Identification Number (NIN)", text: "National Identification Number (NIN)" },
];

export const INCLUSION_PRESETS: ChecklistItem[] = [
  { id: "visa", label: "Visa processing", text: "Visa processing" },
  { id: "flight", label: "Return flight", text: "Return flight" },
  { id: "accommodation", label: "Accommodation", text: "Accommodation" },
  { id: "transport", label: "Ground transport", text: "Ground transport" },
  { id: "meals", label: "Meals", text: "Meals" },
  { id: "guide", label: "Scholar / guide", text: "Scholar / guide on ground" },
  { id: "ziyarah", label: "Ziyarah tours", text: "Guided ziyarah tours" },
  { id: "kit", label: "Ihram and travel kit", text: "Ihram and travel kit" },
  { id: "zamzam", label: "Zamzam water", text: "Zamzam water" },
];

export const ROOM_SHARING_OPTIONS: ChecklistItem[] = [
  { id: "quad", label: "Quad (4 per room)", text: "Quad" },
  { id: "triple", label: "Triple (3 per room)", text: "Triple" },
  { id: "double", label: "Double (2 per room)", text: "Double" },
];

// Best-effort match from AI-extracted free text like "4 in a room" to a room-sharing checkbox
// id, used when prefilling the full wizard from an imported package card.
export function matchRoomSharingId(roomSharingText: string | null | undefined): string | null {
  const match = roomSharingText?.match(/(\d)/);
  const count = match ? Number(match[1]) : null;
  if (count === 4) return "quad";
  if (count === 3) return "triple";
  if (count === 2) return "double";
  return null;
}

export function itineraryStagesForType(type: PackageWizardType): ChecklistItem[] {
  if (type === "hajj") return HAJJ_ITINERARY_STAGES;
  if (type === "umrah") return UMRAH_ITINERARY_STAGES;
  return [];
}

// "Popular practice" starting points so a brand-new package isn't a wall of blank fields.
// Everything here is a convenience default an admin can change; nothing here is submitted
// as-is without being visible and editable in the Journey step.
export type JourneyDefaults = {
  titlePrefix: (serviceLevel: string) => string;
  duration: number;
  capacity: number;
  departingFrom: string;
  goingTo: string;
  datesConfirmed: boolean;
};

// Silver/Gold/Platinum are the Start step's tier labels for standard/premium/luxury.
export function tierLabel(serviceLevel: string): string {
  if (serviceLevel === "premium") return "Gold";
  if (serviceLevel === "luxury") return "Platinum";
  return "Silver";
}

export const JOURNEY_DEFAULTS: Record<PackageWizardType, JourneyDefaults> = {
  hajj: {
    titlePrefix: (serviceLevel) => `${tierLabel(serviceLevel)} Hajj Package`,
    // Classic Hajj packages typically run 30-40+ days covering the full rites and ziyarah.
    duration: 40,
    capacity: 40,
    departingFrom: "Lagos",
    goingTo: "Jeddah / Madinah",
    // Saudi authorities often confirm exact Hajj dates late, so packages are commonly
    // advertised against an expected range rather than a fixed departure date.
    datesConfirmed: false,
  },
  umrah: {
    titlePrefix: (serviceLevel) => `${tierLabel(serviceLevel)} Umrah Package`,
    // A common short Umrah package is around 10 days.
    duration: 10,
    capacity: 30,
    departingFrom: "Lagos",
    goingTo: "Jeddah / Madinah",
    datesConfirmed: true,
  },
  tour: {
    titlePrefix: (serviceLevel) => `${tierLabel(serviceLevel)} Local Tour Package`,
    duration: 7,
    capacity: 20,
    departingFrom: "Lagos",
    goingTo: "",
    datesConfirmed: true,
  },
};

export function suggestTitle(type: PackageWizardType, season: string, serviceLevel: string): string {
  const defaults = JOURNEY_DEFAULTS[type] ?? JOURNEY_DEFAULTS.tour;
  if (type === "umrah" && season === "ramadan") {
    return `${tierLabel(serviceLevel)} Ramadan Umrah Package`;
  }
  return defaults.titlePrefix(serviceLevel);
}

// Used for itinerary / requiredDocuments: these free-text fields render as a single
// paragraph on the user app, so a dash-bulleted, newline-joined block reads as a list.
export function composeChecklistText(all: ChecklistItem[], selectedIds: string[], note: string): string {
  const lines = all.filter((item) => selectedIds.includes(item.id)).map((item) => `- ${item.text}`);
  const trimmedNote = note.trim();
  if (trimmedNote) lines.push(trimmedNote);
  return lines.join("\n");
}

// Used for inclusions: the backend stores this as a string[] split one-per-line (no dash
// prefix), and the user app renders each entry as its own checklist row.
export function composeLines(all: ChecklistItem[], selectedIds: string[], note: string): string {
  const lines = all.filter((item) => selectedIds.includes(item.id)).map((item) => item.text);
  const trimmedNote = note.trim();
  if (trimmedNote) {
    for (const line of trimmedNote.split("\n")) {
      const trimmedLine = line.trim();
      if (trimmedLine) lines.push(trimmedLine);
    }
  }
  return lines.join("\n");
}

// Best-effort reverse mapping used when opening an existing package for edit: a line is
// considered "checked" only if it matches a canonical line exactly, so legacy/custom text
// never gets silently misrepresented as a checked box.
export function detectSelectedIds(all: ChecklistItem[], existingText: string, inline = false): string[] {
  if (!existingText.trim()) return [];
  if (inline) {
    const parts = existingText.split(",").map((part) => part.trim());
    return all.filter((item) => parts.includes(item.text)).map((item) => item.id);
  }
  const lines = existingText.split("\n").map((line) => line.replace(/^-\s*/, "").trim());
  return all.filter((item) => lines.includes(item.text)).map((item) => item.id);
}

export function composeServicesDisclosure(airline: string, routingConfirmed: boolean, routing: string, extra: string): string {
  const parts: string[] = [];
  if (airline.trim()) parts.push(`Airline: ${airline.trim()}`);
  parts.push(routingConfirmed && routing.trim() ? `Routing: ${routing.trim()}` : "Routing: not yet confirmed");
  const trimmedExtra = extra.trim();
  if (trimmedExtra) parts.push(trimmedExtra);
  return parts.join(". ");
}

export function composeAccommodationNote(roomSharingIds: string[], extra: string): string {
  const parts: string[] = [];
  if (roomSharingIds.length) {
    const labels = ROOM_SHARING_OPTIONS.filter((option) => roomSharingIds.includes(option.id)).map((option) => option.text);
    parts.push(`Room sharing offered: ${labels.join(", ")}`);
  }
  const trimmedExtra = extra.trim();
  if (trimmedExtra) parts.push(trimmedExtra);
  return parts.join(". ");
}

// Best-effort parse of existing accommodation text so editing an older package pre-fills the
// room-sharing checkboxes instead of showing everything as one opaque note.
export function parseAccommodationNote(text: string): { roomSharingIds: string[]; extra: string } {
  const match = text.match(/^Room sharing offered:\s*([^.]+)\.?\s*([\s\S]*)$/);
  if (!match) return { roomSharingIds: [], extra: text };
  const labels = match[1].split(",").map((label) => label.trim());
  const roomSharingIds = ROOM_SHARING_OPTIONS.filter((option) => labels.includes(option.text)).map((option) => option.id);
  return { roomSharingIds, extra: match[2].trim() };
}

// Best-effort parse of existing servicesDisclosure text so editing an older package pre-fills
// the airline/routing fields instead of showing everything as one opaque note.
export function parseServicesDisclosure(text: string): { airline: string; routingConfirmed: boolean; routingText: string; extra: string } {
  let remaining = text;
  let airline = "";
  const airlineMatch = remaining.match(/^Airline:\s*([^.]+)\.\s*([\s\S]*)$/);
  if (airlineMatch) {
    airline = airlineMatch[1].trim();
    remaining = airlineMatch[2];
  }
  let routingConfirmed = false;
  let routingText = "";
  const routingMatch = remaining.match(/^Routing:\s*([^.]+)\.?\s*([\s\S]*)$/);
  if (routingMatch) {
    const value = routingMatch[1].trim();
    if (value.toLowerCase() !== "not yet confirmed") {
      routingConfirmed = true;
      routingText = value;
    }
    remaining = routingMatch[2];
  }
  return { airline, routingConfirmed, routingText, extra: remaining.trim() };
}
