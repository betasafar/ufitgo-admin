"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { useParams } from "next/navigation";
import { Accommodation } from "../accommodation-fields";
import { calculatePaymentSplit, findPaymentSplit } from "../payment-split";
import { fetchSavedTemplates, type Template } from "../package-template-data";
import {
  DOCUMENT_CHECKLIST,
  INCLUSION_PRESETS,
  JOURNEY_DEFAULTS,
  composeChecklistText,
  composeLines,
  composeServicesDisclosure,
  composeAccommodationNote,
  detectSelectedIds,
  itineraryStagesForType,
  matchRoomSharingId,
  parseAccommodationNote,
  parseServicesDisclosure,
  suggestTitle,
  type PackageWizardType,
} from "./wizard-content";

export const paymentPlans = [
  { value: "FULL_PAYMENT", label: "Full payment only" },
  { value: "REGISTRATION_AND_FULL_PAYMENT", label: "Registration fee + full payment" },
  { value: "INSTALLMENTS", label: "Initial payment + final balance" },
  { value: "REGISTRATION_AND_INSTALLMENTS", label: "Registration + initial + final" },
];

export const splitOptions = [
  { label: "50 / 50", value: 50 },
  { label: "30 / 70", value: 30 },
  { label: "60 / 40", value: 60 },
  { label: "70 / 30", value: 70 },
];

export const WIZARD_STEPS = [
  { id: "template", label: "Template" },
  { id: "start", label: "Start" },
  { id: "journey", label: "Journey" },
  { id: "services", label: "Services and stay" },
  { id: "itinerary", label: "Itinerary" },
  { id: "price", label: "Price" },
  { id: "review", label: "Review" },
] as const;

export type WizardStepId = (typeof WIZARD_STEPS)[number]["id"];

export type AgeRuleForm = { adultAge: string; infantAge: string; childDiscountPercent: string | null; infantDiscountPercent: string | null };

export function usePackageForm() {
  const params = useParams();
  const editId = String(params?.id ?? "");
  const isEdit = Boolean(editId);

  const [step, setStep] = useState<WizardStepId>(isEdit ? "start" : "template");
  const [operators, setOperators] = useState<any[]>([]);
  const [operatorPolicies, setOperatorPolicies] = useState<any[]>([]);
  const [operatorId, setOperatorId] = useState("");
  const [accommodationDetails, setAccommodationDetails] = useState<Accommodation[]>([]);
  const [mealPlanMeals, setMealPlanMeals] = useState<string[]>([]);
  const [mealPlanNote, setMealPlanNote] = useState("");
  const [selectedSplit, setSelectedSplit] = useState<number | null>(null);
  const [splitEdited, setSplitEdited] = useState(false);
  const [existingSplit, setExistingSplit] = useState<number | null>(null);
  const [ageRule, setAgeRule] = useState<AgeRuleForm | null>(null);

  // Dates: whether the departure is confirmed (departureDate/returnDate) or only an
  // expected range is known (expectedDepartureStart/End). Both backend shapes already exist.
  const [datesConfirmedRaw, setDatesConfirmedRaw] = useState(true);
  // Only auto-apply the "popular practice" dates mode for package type while the admin
  // hasn't explicitly chosen one themselves.
  const datesConfirmedAuto = useRef(true);
  const setDatesConfirmed = (value: boolean) => {
    datesConfirmedAuto.current = false;
    setDatesConfirmedRaw(value);
  };
  // Tracks which Journey fields still hold an auto-suggested value (vs. one the admin typed
  // themselves), so switching package type keeps refreshing only the untouched ones.
  const journeyFieldsAuto = useRef({ duration: !isEdit, capacity: !isEdit, departingFrom: !isEdit, goingTo: !isEdit });

  // Wizard-only checklist state. These compose into the existing free-text fields
  // (itinerary, requiredDocuments, inclusions, servicesDisclosure, accommodation) at submit
  // time, so the backend schema stays unchanged.
  const [selectedInclusionIds, setSelectedInclusionIds] = useState<string[]>([]);
  const [inclusionsNote, setInclusionsNote] = useState("");
  const [selectedItineraryIds, setSelectedItineraryIds] = useState<string[]>([]);
  const [itineraryNote, setItineraryNote] = useState("");
  const [selectedDocumentIds, setSelectedDocumentIds] = useState<string[]>([]);
  const [documentsNote, setDocumentsNote] = useState("");
  const [airline, setAirline] = useState("");
  const [routingConfirmed, setRoutingConfirmed] = useState(false);
  const [routingText, setRoutingText] = useState("");
  const [servicesExtra, setServicesExtra] = useState("");
  const [selectedRoomSharingIds, setSelectedRoomSharingIds] = useState<string[]>([]);
  const [accommodationExtra, setAccommodationExtra] = useState("");
  // For packages whose existing free text doesn't match the generated checklist format
  // (legacy data), fall back to showing the raw text in an editable override box instead of
  // silently discarding it.
  const [itineraryOverride, setItineraryOverride] = useState(false);
  const [documentsOverride, setDocumentsOverride] = useState(false);
  const [inclusionsOverride, setInclusionsOverride] = useState(false);

  const [form, setForm] = useState({
    title: "",
    variantLabel: "",
    description: "",
    itinerary: "",
    accommodation: "",
    servicesDisclosure: "",
    priceBasis: "",
    exclusions: "",
    requiredDocuments: "",
    childPolicy: "",
    bookingCloseDate: "",
    departingFrom: "",
    goingTo: "",
    type: "umrah",
    season: "",
    seasonYear: "",
    serviceLevel: "standard",
    price: "",
    priceOnRequest: "false",
    prebookingAmount: "",
    duration: "",
    capacity: "",
    status: "draft",
    salesStatus: "open",
    departureDate: "",
    expectedDepartureStart: "",
    expectedDepartureEnd: "",
    returnDate: "",
    inclusions: "",
    paymentPlan: "FULL_PAYMENT",
    registrationFee: "",
    registrationFeeBasis: "per_traveller",
    registrationCloseDate: "",
    depositRequiredWithinDays: "20",
    operatorPolicyVersionId: "",
    initialPayment: "",
    finalBalance: "",
    finalPaymentDueDate: "",
    paymentNote: "",
    groupDiscountEnabled: "false",
    groupDiscountThreshold: "",
    groupDiscountPercentage: "",
  });
  const [bookedSlots, setBookedSlots] = useState(0);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [originalStatus, setOriginalStatus] = useState<string | null>(null);
  const [lifecycle, setLifecycle] = useState<{ status?: string; reviewStatus?: string; salesStatus?: string } | null>(null);

  useEffect(() => {
    // Only approved, active operators can be assigned a package — one still awaiting
    // verification shouldn't be selectable here.
    fetch("/api/admin/operator-auth/operators?limit=100&accountStatus=approved", { cache: "no-store" })
      .then(async (response) => {
        const payload = await response.json();
        let list = [];
        if (Array.isArray(payload?.data)) {
          list = payload.data;
        } else if (Array.isArray(payload)) {
          list = payload;
        }
        setOperators(list.filter((operator: any) => operator.isActive !== false && String(operator.verificationStatus || "").toLowerCase() === "approved"));
      })
      .catch(() => setError("Unable to load operators"))
      .finally(() => setLoading(false));
    if (editId) {
      fetch(`/api/admin/operator-auth/packages/${editId}`, { cache: "no-store" })
        .then(async (response) => {
          const payload = await response.json();
          const pkg = payload?.data || payload;
          const hasRegistration = Boolean(pkg?.registrationFeeEnabled && Number(pkg?.registrationFeeAmount || 0) > 0);
          const hasInstallments = Boolean(pkg?.installmentEligible);
          let paymentPlan = "FULL_PAYMENT";
          if (hasRegistration && hasInstallments) {
            paymentPlan = "REGISTRATION_AND_INSTALLMENTS";
          } else if (hasRegistration) {
            paymentPlan = "REGISTRATION_AND_FULL_PAYMENT";
          } else if (hasInstallments) {
            paymentPlan = "INSTALLMENTS";
          }
          setExistingSplit(pkg?.installmentSplitPercent ?? null);
          if (pkg?.agePricingRule) setAgeRule({
            adultAge: String(pkg.agePricingRule.adultAge), infantAge: String(pkg.agePricingRule.infantAge),
            childDiscountPercent: pkg.agePricingRule.childDiscountPercent == null ? null : String(pkg.agePricingRule.childDiscountPercent),
            infantDiscountPercent: pkg.agePricingRule.infantDiscountPercent == null ? null : String(pkg.agePricingRule.infantDiscountPercent),
          });
          setSelectedSplit(hasInstallments
            ? pkg.installmentSplitPercent ?? findPaymentSplit(Number(pkg.price), Number(pkg.initialDeposit), Number(pkg.finalBalance))
            : null);
          setOperatorId(String(pkg?.operator?.id || pkg?.operatorId || ""));
          setBookedSlots(Number(pkg?.booked || 0));
          setAccommodationDetails(Array.isArray(pkg?.accommodationDetails) ? pkg.accommodationDetails.map((item: Omit<Accommodation, "nights" | "stars" | "walkMinutes"> & { nights?: string | number; stars?: string | number; walkMinutes?: string | number }) => ({
            ...item,
            nights: item.nights == null ? "" : String(item.nights),
            stars: item.stars == null ? "" : String(item.stars),
            walkMinutes: item.walkMinutes == null ? "" : String(item.walkMinutes),
          })) : []);
          const savedMeals = pkg?.mealPlan;
          setMealPlanMeals(Array.isArray(savedMeals?.meals) ? savedMeals.meals : []);
          setMealPlanNote(typeof savedMeals?.note === "string" ? savedMeals.note : "");
          setDatesConfirmed(Boolean(pkg?.departureDate) || !(pkg?.expectedDepartureStart || pkg?.expectedDepartureEnd));

          const pkgType = (pkg?.type || "umrah") as PackageWizardType;
          const itineraryText: string = pkg?.itinerary || "";
          const documentsText: string = pkg?.requiredDocuments || "";
          const inclusionsText: string = Array.isArray(pkg?.inclusions) ? pkg.inclusions.join("\n") : "";
          const stages = itineraryStagesForType(pkgType);
          const detectedStages = detectSelectedIds(stages, itineraryText);
          const regeneratedItinerary = composeChecklistText(stages, detectedStages, "");
          setItineraryOverride(Boolean(itineraryText) && itineraryText.trim() !== regeneratedItinerary.trim());
          setSelectedItineraryIds(detectedStages);
          const detectedDocuments = detectSelectedIds(DOCUMENT_CHECKLIST, documentsText);
          const regeneratedDocuments = composeChecklistText(DOCUMENT_CHECKLIST, detectedDocuments, "");
          setDocumentsOverride(Boolean(documentsText) && documentsText.trim() !== regeneratedDocuments.trim());
          setSelectedDocumentIds(detectedDocuments);
          const detectedInclusions = detectSelectedIds(INCLUSION_PRESETS, inclusionsText);
          const regeneratedInclusions = composeLines(INCLUSION_PRESETS, detectedInclusions, "");
          setInclusionsOverride(Boolean(inclusionsText) && inclusionsText.trim() !== regeneratedInclusions.trim());
          setSelectedInclusionIds(detectedInclusions);

          const accommodationParsed = parseAccommodationNote(pkg?.accommodation || "");
          setSelectedRoomSharingIds(accommodationParsed.roomSharingIds);
          setAccommodationExtra(accommodationParsed.extra);
          const servicesParsed = parseServicesDisclosure(pkg?.servicesDisclosure || "");
          setAirline(servicesParsed.airline);
          setRoutingConfirmed(servicesParsed.routingConfirmed);
          setRoutingText(servicesParsed.routingText);
          setServicesExtra(servicesParsed.extra);

          setForm({
            title: pkg?.title || "",
            variantLabel: pkg?.variantLabel || "",
            description: pkg?.description || "",
            itinerary: itineraryText,
            accommodation: pkg?.accommodation || "",
            servicesDisclosure: pkg?.servicesDisclosure || "",
            priceBasis: pkg?.priceBasis || "",
            exclusions: pkg?.exclusions || "",
            requiredDocuments: documentsText,
            childPolicy: pkg?.childPolicy || "",
            bookingCloseDate: pkg?.bookingCloseDate?.slice?.(0, 10) || "",
            departingFrom: pkg?.departingFrom || "",
            goingTo: pkg?.goingTo || "",
            type: pkgType,
            season: pkg?.season || "",
            seasonYear: pkg?.seasonYear == null ? "" : String(pkg.seasonYear),
            serviceLevel: pkg?.serviceLevel || "standard",
            price: String(pkg?.price || ""),
            priceOnRequest: String(Boolean(pkg?.priceOnRequest)),
            prebookingAmount: pkg?.prebookingAmount ? String(Number(pkg.prebookingAmount)) : "",
            duration: String(pkg?.duration || ""),
            capacity: String(pkg?.capacity || ""),
            status: pkg?.status || "draft",
            salesStatus: pkg?.salesStatus || "open",
            departureDate: pkg?.departureDate?.slice?.(0, 10) || "",
            expectedDepartureStart: pkg?.expectedDepartureStart?.slice?.(0, 10) || "",
            expectedDepartureEnd: pkg?.expectedDepartureEnd?.slice?.(0, 10) || "",
            returnDate: pkg?.returnDate?.slice?.(0, 10) || "",
            inclusions: inclusionsText,
            paymentPlan,
            registrationFee: hasRegistration ? String(pkg.registrationFeeAmount) : "",
            registrationFeeBasis: pkg?.registrationFeeBasis || "per_traveller",
            registrationCloseDate: pkg?.registrationCloseDate?.slice?.(0, 10) || "",
            depositRequiredWithinDays: String(pkg?.depositRequiredWithinDays ?? 20),
            operatorPolicyVersionId: pkg?.operatorPolicyVersionId || "",
            initialPayment: hasInstallments ? String(pkg.initialDeposit || "") : "",
            finalBalance: hasInstallments ? String(pkg.finalBalance || "") : "",
            finalPaymentDueDate: hasInstallments ? pkg.finalPaymentDueDate?.slice?.(0, 10) || "" : "",
            paymentNote: pkg?.paymentNote || "",
            groupDiscountEnabled: String(Boolean(pkg?.groupDiscountEnabled)),
            groupDiscountThreshold: pkg?.groupDiscountThreshold ? String(pkg.groupDiscountThreshold) : "",
            groupDiscountPercentage: pkg?.groupDiscountPercentage ? String(pkg.groupDiscountPercentage) : "",
          });
          setOriginalStatus(pkg?.status || "draft");
          setLifecycle({ status: pkg?.status || "draft", reviewStatus: pkg?.reviewStatus, salesStatus: pkg?.salesStatus || "open" });
        })
        .catch(() => setError("Unable to load package for editing"));
    }
  }, [editId]);

  // One-time prefill from the "Import packages with AI" page's "Open in full wizard" action.
  // The import page writes a session-scoped payload keyed by prefillKey before navigating here,
  // so a brand-new package opens with the extracted facts (title/price/accommodation/etc.)
  // already in place, with the matched tier's template applied through the exact same
  // applyTemplate() path a manual template click uses — no extraction-specific prefill logic
  // is duplicated for the template-driven fields (itinerary, documents, inclusions, etc.).
  useEffect(() => {
    if (isEdit) return;
    const prefillKey = new URLSearchParams(window.location.search).get("prefillKey");
    if (!prefillKey) return;
    const storageKey = `ufitgo-package-import-prefill:${prefillKey}`;
    const raw = sessionStorage.getItem(storageKey);
    if (!raw) return;
    sessionStorage.removeItem(storageKey);
    let payload: {
      operatorId: number;
      title: string;
      type: PackageWizardType | null;
      serviceLevel: "standard" | "premium" | "luxury" | null;
      price: number | null;
      season: "ramadan" | null;
      seasonYear: number | null;
      roomSharing: string | null;
      accommodation: Array<{ city: string; expectedStandard: string }>;
    };
    try {
      payload = JSON.parse(raw);
    } catch {
      return;
    }
    (async () => {
      const level = payload.serviceLevel || "standard";
      try {
        const templates = await fetchSavedTemplates();
        applyTemplate(templates[level], level);
      } catch {
        // Template fetch failed — still apply the extracted facts below rather than blocking.
      }
      setOperatorId(String(payload.operatorId));
      if (payload.type) setForm((current) => ({ ...current, type: payload.type as PackageWizardType }));
      setForm((current) => ({
        ...current,
        title: payload.title || current.title,
        serviceLevel: level,
        price: payload.price ? String(payload.price) : current.price,
        priceOnRequest: payload.price ? "false" : current.priceOnRequest,
        season: payload.season || "",
        seasonYear: payload.seasonYear ? String(payload.seasonYear) : "",
      }));
      if (payload.accommodation?.length) {
        setAccommodationDetails(payload.accommodation.map((row) => ({
          city: row.city,
          status: "unconfirmed",
          expectedStandard: row.expectedStandard || "",
          roomSharing: payload.roomSharing || "",
        })));
      }
      const roomSharingId = matchRoomSharingId(payload.roomSharing);
      if (roomSharingId) setSelectedRoomSharingIds([roomSharingId]);
      setStep("start");
    })();
    // Runs once on mount only; applyTemplate/setForm/etc. are stable setters from this same hook.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (!operatorId) {
      setOperatorPolicies([]);
      return;
    }
    fetch(`/api/admin/operator-policies?operatorId=${encodeURIComponent(operatorId)}`, { cache: "no-store" })
      .then(async (response) => {
        const payload = await response.json();
        const policies = Array.isArray(payload?.data) ? payload.data : [];
        setOperatorPolicies(policies.filter((policy: any) => policy.status === "published"));
      })
      .catch(() => setOperatorPolicies([]));
  }, [operatorId]);

  const usesRegistration = form.paymentPlan.startsWith("REGISTRATION");
  const usesInstallments = form.paymentPlan.endsWith("INSTALLMENTS");
  const packagePrice = Number(form.price || 0);
  const priceOnRequest = form.priceOnRequest === "true";
  const groupDiscountEnabled = form.groupDiscountEnabled === "true";
  const availableSlots = Math.max(0, Number(form.capacity || 0) - bookedSlots);
  const installmentTotal = Number(form.initialPayment || 0) + Number(form.finalBalance || 0);
  const installmentValid =
    !usesInstallments || (packagePrice > 0 && Number(form.initialPayment) > 0 && Number(form.finalBalance) > 0 &&
      Math.round(installmentTotal * 100) === Math.round(packagePrice * 100));
  const selectedOperator = useMemo(
    () => operators.find((operator) => String(operator.id) === operatorId),
    [operators, operatorId],
  );

  const update = (key: string, value: string) => {
    if (key in journeyFieldsAuto.current) (journeyFieldsAuto.current as Record<string, boolean>)[key] = false;
    if (key === "initialPayment" || key === "finalBalance") setSelectedSplit(null);
    if (key === "price" && selectedSplit !== null) setSplitEdited(true);
    setForm((current) => {
      if (key === "price" && selectedSplit !== null) {
        const price = Number(value);
        if (value && Number.isFinite(price) && price > 0) {
          const split = calculatePaymentSplit(price, selectedSplit);
          return { ...current, price: value, initialPayment: String(split.initialPayment), finalBalance: String(split.finalBalance) };
        }
        return { ...current, price: value, initialPayment: "", finalBalance: "" };
      }
      return { ...current, [key]: value };
    });
  };
  const applySplit = (initialPercent: number) => {
    const split = calculatePaymentSplit(packagePrice, initialPercent);
    setSelectedSplit(initialPercent);
    setSplitEdited(true);
    setForm((current) => ({ ...current, initialPayment: String(split.initialPayment), finalBalance: String(split.finalBalance) }));
  };

  // Suggests a package title from type/season/service level until the admin types their own;
  // typing directly into the title field switches this off for the rest of the session.
  const titleAutoGenerated = useRef(!isEdit);
  const setTitle = (value: string) => {
    titleAutoGenerated.current = false;
    setForm((current) => ({ ...current, title: value }));
  };
  useEffect(() => {
    if (!titleAutoGenerated.current) return;
    const suggested = suggestTitle(form.type as PackageWizardType, form.season, form.serviceLevel);
    setForm((current) => (current.title === suggested ? current : { ...current, title: suggested }));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [form.type, form.season, form.serviceLevel]);

  // Prefills Journey fields with "popular practice" defaults for the chosen package type, but
  // only for fields the admin hasn't already typed into directly.
  useEffect(() => {
    const defaults = JOURNEY_DEFAULTS[form.type as PackageWizardType];
    if (!defaults) return;
    const auto = journeyFieldsAuto.current;
    setForm((current) => {
      const patch: Partial<typeof current> = {};
      if (auto.duration) patch.duration = String(defaults.duration);
      if (auto.capacity) patch.capacity = String(defaults.capacity);
      if (auto.departingFrom) patch.departingFrom = defaults.departingFrom;
      if (auto.goingTo) patch.goingTo = defaults.goingTo;
      return Object.keys(patch).length ? { ...current, ...patch } : current;
    });
    if (datesConfirmedAuto.current) setDatesConfirmedRaw(defaults.datesConfirmed);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [form.type]);

  const applyTemplate = (template: Template, level: "standard" | "premium" | "luxury") => {
    const pkgType = form.type as PackageWizardType;
    const stageIds = pkgType === "hajj" ? template.itineraryStageIds.hajj : pkgType === "umrah" ? template.itineraryStageIds.umrah : [];
    const isTourType = pkgType !== "hajj" && pkgType !== "umrah";

    if (template.installmentSplit) {
      setSelectedSplit(template.installmentSplit);
      setSplitEdited(true);
    }
    if (process.env.NEXT_PUBLIC_ENABLE_AGE_PRICING === "true" && template.agePricingRule !== undefined) {
      setAgeRule(template.agePricingRule ? {
        adultAge: String(template.agePricingRule.adultAge), infantAge: String(template.agePricingRule.infantAge),
        childDiscountPercent: template.agePricingRule.childDiscountPercent === null ? null : String(template.agePricingRule.childDiscountPercent),
        infantDiscountPercent: template.agePricingRule.infantDiscountPercent === null ? null : String(template.agePricingRule.infantDiscountPercent),
      } : null);
    }

    // Itinerary: a package type with a checklist (Hajj/Umrah) gets the template's ticked
    // stages; a Tour (no checklist) gets the template's note as its plain itinerary text.
    setSelectedItineraryIds(stageIds);
    setItineraryNote(template.itineraryNote);
    setItineraryOverride(isTourType);

    setSelectedInclusionIds(template.inclusionIds);
    setInclusionsNote(template.inclusionsNote);
    setInclusionsOverride(false);

    setSelectedDocumentIds(template.documentIds);
    setDocumentsNote(template.documentsNote);
    setDocumentsOverride(false);

    setSelectedRoomSharingIds(template.roomSharingIds);
    setAccommodationExtra(template.accommodationNote);
    setServicesExtra(template.servicesNote);
    setAccommodationDetails(template.accommodationSuggestions
      .filter((suggestion) => suggestion.city.trim())
      .map((suggestion) => ({ city: suggestion.city.trim(), status: "unconfirmed", expectedStandard: suggestion.expectedStandard.trim(), nights: "" })));

    setForm((current) => {
      const price = Number(current.price);
      const split = template.installmentSplit && price > 0 ? calculatePaymentSplit(price, template.installmentSplit) : null;
      return {
        ...current,
        description: template.description,
        itinerary: isTourType ? template.itineraryNote : current.itinerary,
        serviceLevel: level,
        priceBasis: template.priceBasis,
        exclusions: template.exclusions,
        childPolicy: template.childPolicy,
        ...(template.registrationFeeBasis ? { registrationFeeBasis: template.registrationFeeBasis } : {}),
        ...(template.installmentSplit ? {
          paymentPlan: current.paymentPlan.startsWith("REGISTRATION") ? "REGISTRATION_AND_INSTALLMENTS" : "INSTALLMENTS",
          initialPayment: split ? String(split.initialPayment) : "",
          finalBalance: split ? String(split.finalBalance) : "",
        } : {}),
      };
    });
  };

  // Compose checklist selections into the underlying free-text fields. Called right before
  // reading `form` for validation/submission so `form.itinerary` etc. always reflect the
  // latest checkbox state unless the admin has switched a field to manual override.
  const composedForm = useMemo(() => {
    const stages = itineraryStagesForType(form.type as PackageWizardType);
    return {
      itinerary: itineraryOverride ? form.itinerary : composeChecklistText(stages, selectedItineraryIds, itineraryNote),
      requiredDocuments: documentsOverride ? form.requiredDocuments : composeChecklistText(DOCUMENT_CHECKLIST, selectedDocumentIds, documentsNote),
      inclusions: inclusionsOverride ? form.inclusions : composeLines(INCLUSION_PRESETS, selectedInclusionIds, inclusionsNote),
      servicesDisclosure: composeServicesDisclosure(airline, routingConfirmed, routingText, servicesExtra),
      accommodation: composeAccommodationNote(selectedRoomSharingIds, accommodationExtra),
    };
  }, [form.type, form.itinerary, form.requiredDocuments, form.inclusions,
    itineraryOverride, documentsOverride, inclusionsOverride, selectedItineraryIds, itineraryNote, selectedDocumentIds,
    documentsNote, selectedInclusionIds, inclusionsNote, airline, routingConfirmed, routingText, servicesExtra,
    selectedRoomSharingIds, accommodationExtra]);

  // Fields the wizard considers mandatory before a package can be created, surfaced in the
  // Draft summary sidebar's "Needed to create" checklist.
  const missing = useMemo(() => {
    const items: string[] = [];
    if (!operatorId) items.push("Operator");
    if (!form.title.trim()) items.push("Package title");
    if (!priceOnRequest && !form.price) items.push("Price or mark as price on request");
    if (!form.duration) items.push("Duration");
    if (!form.capacity) items.push("Pilgrim slots");
    if (!installmentValid) items.push("A valid payment split");
    return items;
  }, [operatorId, form.title, form.price, form.duration, form.capacity, priceOnRequest, installmentValid]);

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    if (!operatorId || !form.title || !installmentValid) return;
    if (Boolean(form.expectedDepartureStart) !== Boolean(form.expectedDepartureEnd) ||
      (form.expectedDepartureStart && form.expectedDepartureStart > form.expectedDepartureEnd)) {
      setError("Provide both expected departure dates in chronological order.");
      return;
    }
    if (accommodationDetails.some((item) => !item.city.trim() ||
      (item.status === "confirmed" && !item.noHotel && !item.hotelName?.trim()) ||
      (item.walkMinutes && (!Number.isInteger(Number(item.walkMinutes)) || Number(item.walkMinutes) < 1 || Number(item.walkMinutes) > 120)) ||
      (item.nights && (!Number.isInteger(Number(item.nights)) || Number(item.nights) < 1 || Number(item.nights) > 365)))) {
      setError("Each hotel needs a city, a name if confirmed, valid walking minutes and a valid number of nights.");
      return;
    }
    if (ageRule && (!form.departureDate || !Number.isInteger(Number(ageRule.infantAge)) ||
      !Number.isInteger(Number(ageRule.adultAge)) || Number(ageRule.infantAge) < 1 ||
      Number(ageRule.adultAge) <= Number(ageRule.infantAge) || Number(ageRule.adultAge) > 18 ||
      [ageRule.childDiscountPercent, ageRule.infantDiscountPercent].some((value) => value !== null &&
        (value === "" || !Number.isInteger(Number(value)) || Number(value) < 0 || Number(value) > 100)) ||
      (usesInstallments && (!selectedSplit || (isEdit && !splitEdited && !existingSplit))))) {
      setError("Age discounts require a confirmed departure, valid age bands and percentages, and an explicitly selected installment split.");
      return;
    }
    setSaving(true);
    setError("");
    const body = new FormData();
    body.append("title", form.title);
    body.append("description", form.description);
    body.append("itinerary", composedForm.itinerary);
    body.append("accommodation", composedForm.accommodation);
    const hotels = accommodationDetails.map((item) => ({
      city: item.city.trim(), status: item.status,
      ...(item.noHotel ? { noHotel: true } : {}),
      ...(!item.noHotel && item.hotelName?.trim() ? { hotelName: item.hotelName.trim() } : {}),
      ...(!item.noHotel && item.stars ? { stars: Number(item.stars) } : {}),
      ...(!item.noHotel && item.walkMinutes ? { walkMinutes: Number(item.walkMinutes) } : {}),
      ...(item.expectedStandard?.trim() ? { expectedStandard: item.expectedStandard.trim() } : {}),
      ...(item.nights ? { nights: Number(item.nights) } : {}),
      ...(item.roomSharing?.trim() ? { roomSharing: item.roomSharing.trim() } : {}),
      ...(item.substitution?.trim() ? { substitution: item.substitution.trim() } : {}),
    }));
    body.append("accommodationDetails", JSON.stringify(hotels));
    const mealPlan = mealPlanMeals.length
      ? { meals: mealPlanMeals, ...(mealPlanNote.trim() ? { note: mealPlanNote.trim() } : {}) }
      : null;
    if (mealPlan) body.append("mealPlan", JSON.stringify(mealPlan));
    body.append("servicesDisclosure", composedForm.servicesDisclosure);
    body.append("priceBasis", form.priceBasis);
    body.append("exclusions", form.exclusions);
    body.append("requiredDocuments", composedForm.requiredDocuments);
    body.append("childPolicy", form.childPolicy);
    if (form.bookingCloseDate) body.append("bookingCloseDate", form.bookingCloseDate);
    body.append("departingFrom", form.departingFrom);
    body.append("goingTo", form.goingTo);
    body.append("type", form.type);
    if (form.season) body.append("season", form.season);
    // The platform accepts a season year only for Hajj and Ramadan Umrah
    const seasonal = form.type === "hajj" || (form.type === "umrah" && form.season === "ramadan");
    if (form.seasonYear && seasonal) body.append("seasonYear", form.seasonYear);
    body.append("serviceLevel", form.serviceLevel);
    body.append("variantLabel", form.variantLabel.trim());
    if (priceOnRequest || form.price) body.append("price", String(priceOnRequest ? 0 : packagePrice));
    body.append("priceOnRequest", String(priceOnRequest));
    if (priceOnRequest && form.prebookingAmount) body.append("prebookingAmount", String(Number(form.prebookingAmount)));
    if (form.duration) body.append("duration", form.duration);
    if (form.capacity) body.append("capacity", form.capacity);
    body.append("status", form.status);
    body.append("salesStatus", form.salesStatus);
    if (datesConfirmedRaw && form.departureDate) body.append("departureDate", form.departureDate);
    if (!datesConfirmedRaw && form.expectedDepartureStart) body.append("expectedDepartureStart", form.expectedDepartureStart);
    if (!datesConfirmedRaw && form.expectedDepartureEnd) body.append("expectedDepartureEnd", form.expectedDepartureEnd);
    if (datesConfirmedRaw && form.returnDate) body.append("returnDate", form.returnDate);
    body.append("inclusions", JSON.stringify(composedForm.inclusions.split("\n").map((item) => item.trim()).filter(Boolean)));
    body.append("registrationFeeEnabled", String(usesRegistration));
    body.append("registrationFeeBasis", form.registrationFeeBasis);
    body.append("registrationFeeAmount", usesRegistration ? String(Number(form.registrationFee || 0)) : "0");
    if (form.registrationCloseDate) body.append("registrationCloseDate", form.registrationCloseDate);
    if (form.operatorPolicyVersionId) body.append("operatorPolicyVersionId", form.operatorPolicyVersionId);
    body.append("depositRequiredWithinDays", String(Number(form.depositRequiredWithinDays || 20)));
    body.append("installmentEligible", String(usesInstallments));
    if (usesInstallments && selectedSplit !== null && (!isEdit || splitEdited)) {
      body.append("installmentSplitPercent", String(selectedSplit));
    }
    body.append("initialDeposit", usesInstallments ? String(Number(form.initialPayment || 0)) : "0");
    body.append("finalBalance", usesInstallments ? String(Number(form.finalBalance || 0)) : "0");
    if (usesInstallments && form.finalPaymentDueDate) body.append("finalPaymentDueDate", form.finalPaymentDueDate);
    body.append("paymentNote", form.paymentNote);
    body.append("groupDiscountEnabled", String(groupDiscountEnabled));
    if (process.env.NEXT_PUBLIC_ENABLE_AGE_PRICING === "true") {
      body.append("agePricingRule", JSON.stringify(ageRule ? {
        adultAge: Number(ageRule.adultAge), infantAge: Number(ageRule.infantAge),
        childDiscountPercent: ageRule.childDiscountPercent === null ? null : Number(ageRule.childDiscountPercent),
        infantDiscountPercent: ageRule.infantDiscountPercent === null ? null : Number(ageRule.infantDiscountPercent),
      } : null));
    }
    if (groupDiscountEnabled) {
      body.append("groupDiscountThreshold", form.groupDiscountThreshold);
      body.append("groupDiscountPercentage", form.groupDiscountPercentage);
    }
    let editPrice: number | null = null;
    if (priceOnRequest) {
      editPrice = 0;
    } else if (form.price) {
      editPrice = packagePrice;
    }
    // Publication status (draft/active/inactive) is a dedicated, validated action on the backend
    // (it checks review/settlement state before activating) and is rejected if bundled into the
    // general edit — so it's saved separately via the status endpoint below, never in this body.
    const { status: _omittedStatus, ...editBodyWithoutStatus } = Object.fromEntries(body.entries());
    const statusChanged = isEdit && originalStatus !== null && form.status !== originalStatus;
    try {
      const response = isEdit
        ? await fetch(`/api/admin/operator-auth/packages/${editId}`, {
            method: "PUT",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              ...editBodyWithoutStatus,
              accommodationDetails: hotels,
              mealPlan,
              price: editPrice,
              duration: form.duration ? Number(form.duration) : null,
              capacity: form.capacity ? Number(form.capacity) : null,
              departureDate: datesConfirmedRaw && form.departureDate ? form.departureDate : null,
              expectedDepartureStart: !datesConfirmedRaw && form.expectedDepartureStart ? form.expectedDepartureStart : null,
              expectedDepartureEnd: !datesConfirmedRaw && form.expectedDepartureEnd ? form.expectedDepartureEnd : null,
              returnDate: datesConfirmedRaw && form.returnDate ? form.returnDate : null,
              registrationCloseDate: form.registrationCloseDate || null,
              finalPaymentDueDate: usesInstallments && form.finalPaymentDueDate ? form.finalPaymentDueDate : null,
              bookingCloseDate: form.bookingCloseDate || null,
              operatorPolicyVersionId: form.operatorPolicyVersionId || null,
              season: form.season || null,
              seasonYear: form.seasonYear && (form.type === "hajj" || (form.type === "umrah" && form.season === "ramadan")) ? Number(form.seasonYear) : null,
            }),
          })
        : await fetch(`/api/admin/operator-auth/packages/for-operator/${operatorId}`, { method: "POST", body });
      const payload = await response.json().catch(() => null);
      if (!response.ok) throw new Error(payload?.details?.message || payload?.message || "Unable to create package");
      if (statusChanged) {
        const statusResponse = await fetch(`/api/admin/operator-auth/packages/${editId}/status`, {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ status: form.status }),
        });
        if (!statusResponse.ok) {
          const statusPayload = await statusResponse.json().catch(() => null);
          throw new Error(
            `The rest of the package was saved. ${statusPayload?.details?.message || statusPayload?.message || "Unable to change the package status."}`,
          );
        }
      }
      window.location.assign("/dashboard/packages");
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : "Unable to create package");
    } finally {
      setSaving(false);
    }
  }

  // Called after a live/pause/close action succeeds on the server, so the form and the pending save agree with it.
  function applyLifecycleChange(changes: { status?: string; salesStatus?: string }) {
    setLifecycle((current) => (current ? { ...current, ...changes } : current));
    if (changes.status) {
      setOriginalStatus(changes.status);
      setForm((current) => ({ ...current, status: changes.status as typeof current.status }));
    }
    if (changes.salesStatus) setForm((current) => ({ ...current, salesStatus: changes.salesStatus as typeof current.salesStatus }));
    setError("");
  }

  return {
    editId, isEdit, step, setStep, lifecycle, applyLifecycleChange,
    operators, operatorPolicies, operatorId, setOperatorId,
    accommodationDetails, setAccommodationDetails,
    mealPlanMeals, setMealPlanMeals, mealPlanNote, setMealPlanNote,
    selectedSplit, setSelectedSplit, splitEdited, setSplitEdited, existingSplit,
    ageRule, setAgeRule,
    datesConfirmed: datesConfirmedRaw, setDatesConfirmed,
    selectedInclusionIds, setSelectedInclusionIds, inclusionsNote, setInclusionsNote,
    selectedItineraryIds, setSelectedItineraryIds, itineraryNote, setItineraryNote,
    selectedDocumentIds, setSelectedDocumentIds, documentsNote, setDocumentsNote,
    airline, setAirline, routingConfirmed, setRoutingConfirmed, routingText, setRoutingText,
    servicesExtra, setServicesExtra,
    selectedRoomSharingIds, setSelectedRoomSharingIds, accommodationExtra, setAccommodationExtra,
    itineraryOverride, setItineraryOverride, documentsOverride, setDocumentsOverride,
    inclusionsOverride, setInclusionsOverride,
    form, setForm, update, setTitle, applySplit, applyTemplate,
    bookedSlots, loading, saving, error, setError,
    usesRegistration, usesInstallments, packagePrice, priceOnRequest, groupDiscountEnabled,
    availableSlots, installmentValid, selectedOperator, composedForm, missing,
    submit,
  };
}

export type PackageFormState = ReturnType<typeof usePackageForm>;
