"use client";

import { useEffect, useState } from "react";
import { CheckboxRow } from "./wizard/shared";
import { DOCUMENT_CHECKLIST, HAJJ_ITINERARY_STAGES, INCLUSION_PRESETS, ROOM_SHARING_OPTIONS, UMRAH_ITINERARY_STAGES } from "./wizard/wizard-content";
import { emptyTemplates, fetchSavedTemplates, saveTemplates, type Template, type Templates } from "./package-template-data";

// Admin-facing editor for the reusable Standard/Premium/Luxury (Silver/Gold/Platinum) package
// templates. This is a configuration screen, not part of the package wizard itself — applying
// a template to a package happens from the wizard's Template step (see
// wizard/step-template.tsx).
const TIER_LABELS: Record<"standard" | "premium" | "luxury", string> = {
  standard: "Silver (Standard)", premium: "Gold (Premium)", luxury: "Platinum (Luxury)",
};

// Hotels are conventionally rated in stars. The star row below edits just the "N-star" part
// of the free-text expectedStandard field, leaving any extra detail (e.g. "near the Haram")
// untouched, so admins keep the flexibility of free text while picking stars with one tap.
function starsFromText(text: string): number {
  const match = /(\d)\s*-?\s*star/i.exec(text);
  const value = match ? Number(match[1]) : 4;
  return Math.min(5, Math.max(1, value || 4));
}
function withStars(text: string, stars: number): string {
  if (/\d\s*-?\s*star/i.test(text)) return text.replace(/\d\s*-?\s*star/i, `${stars}-star`);
  const trimmed = text.trim();
  return trimmed ? `${stars}-star, ${trimmed}` : `${stars}-star`;
}
export function PackageTemplatesEditor() {
  const [templates, setTemplates] = useState<Templates>(emptyTemplates);
  const [loading, setLoading] = useState(true);
  const [loaded, setLoaded] = useState(false);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState("");

  useEffect(() => {
    let active = true;
    fetchSavedTemplates()
      .then((value) => { if (active) { setTemplates(value); setLoaded(true); } })
      .catch((error) => { if (active) setMessage(error instanceof Error ? error.message : "Unable to load templates."); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, []);

  async function save() {
    setSaving(true);
    setMessage("");
    try {
      await saveTemplates(templates);
      setMessage("Templates saved.");
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Unable to save templates.");
    } finally {
      setSaving(false);
    }
  }

  const updateText = (level: "standard" | "premium" | "luxury", field: keyof Template, value: string) =>
    setTemplates((current) => ({ ...current, [level]: { ...current[level], [field]: value } }));

  const toggleStage = (level: "standard" | "premium" | "luxury", type: "hajj" | "umrah", id: string) =>
    setTemplates((current) => {
      const list = current[level].itineraryStageIds[type];
      const next = list.includes(id) ? list.filter((item) => item !== id) : [...list, id];
      return { ...current, [level]: { ...current[level], itineraryStageIds: { ...current[level].itineraryStageIds, [type]: next } } };
    });

  const toggleListField = (level: "standard" | "premium" | "luxury", field: "inclusionIds" | "documentIds" | "roomSharingIds", id: string) =>
    setTemplates((current) => {
      const list = current[level][field];
      const next = list.includes(id) ? list.filter((item) => item !== id) : [...list, id];
      return { ...current, [level]: { ...current[level], [field]: next } };
    });

  const updateSuggestion = (level: "standard" | "premium" | "luxury", index: number, patch: Partial<{ city: string; expectedStandard: string }>) =>
    setTemplates((current) => ({
      ...current,
      [level]: { ...current[level], accommodationSuggestions: current[level].accommodationSuggestions.map((item, i) => (i === index ? { ...item, ...patch } : item)) },
    }));
  const addSuggestion = (level: "standard" | "premium" | "luxury") =>
    setTemplates((current) => ({ ...current, [level]: { ...current[level], accommodationSuggestions: [...current[level].accommodationSuggestions, { city: "", expectedStandard: "" }] } }));
  const removeSuggestion = (level: "standard" | "premium" | "luxury", index: number) =>
    setTemplates((current) => ({ ...current, [level]: { ...current[level], accommodationSuggestions: current[level].accommodationSuggestions.filter((_, i) => i !== index) } }));

  const inputCls = "mt-1.5 w-full rounded-lg border border-[#d3dad7] bg-[#f8faf9] px-3 py-2 font-normal";

  if (loading) return <p className="text-sm text-[#68716d]">Loading templates…</p>;

  return (
    <section className="rounded-2xl border border-[#dbe2de] bg-white p-6 shadow-sm">
      <h2 className="font-brand text-lg font-bold text-[#17201c]">Package templates</h2>
      <p className="mt-1 text-sm text-[#68716d]">Maintain reusable wording and checklists for Silver, Gold and Platinum. Admins pick one of these from the Template step when creating a package, prefilling every wizard step.</p>
      <p className="mt-1 text-sm text-[#68716d]">Enter tentative departure ranges and expected hotel standards in the package fields, not as confirmed facts. {process.env.NEXT_PUBLIC_ENABLE_AGE_PRICING === "true" ? "Age discounts require a confirmed departure and passport verification." : "Child-specific checkout discounts are not enabled; do not promise a discount in template wording."}</p>
      <p className="mt-1 text-sm text-[#68716d]">Payment defaults are optional and never set a price or registration fee amount. Choose &quot;Leave unchanged&quot; to keep the current setting.</p>
      {message && <p role="status" className="mt-3 text-sm text-[#52605a]">{message}</p>}
      {loaded && (["standard", "premium", "luxury"] as const).map((level) => (
        <div key={level} className="mt-5 space-y-4 rounded-xl border border-[#dbe2de] p-4">
          <h3 className="font-bold">{TIER_LABELS[level]}</h3>

          <label className="block text-sm font-semibold text-[#52605a]">
            Description
            <textarea value={templates[level].description} maxLength={5000} rows={3} onChange={(event) => updateText(level, "description", event.target.value)} className={inputCls} />
          </label>

          <div>
            <p className="text-sm font-semibold text-[#52605a]">Hajj itinerary stages</p>
            <div className="mt-2 grid gap-2 sm:grid-cols-2">
              {HAJJ_ITINERARY_STAGES.map((stage) => (
                <CheckboxRow key={stage.id} label={stage.label} checked={templates[level].itineraryStageIds.hajj.includes(stage.id)} onChange={() => toggleStage(level, "hajj", stage.id)} />
              ))}
            </div>
          </div>
          <div>
            <p className="text-sm font-semibold text-[#52605a]">Umrah itinerary stages</p>
            <div className="mt-2 grid gap-2 sm:grid-cols-2">
              {UMRAH_ITINERARY_STAGES.map((stage) => (
                <CheckboxRow key={stage.id} label={stage.label} checked={templates[level].itineraryStageIds.umrah.includes(stage.id)} onChange={() => toggleStage(level, "umrah", stage.id)} />
              ))}
            </div>
          </div>
          <label className="block text-sm font-semibold text-[#52605a]">
            Additional itinerary notes (also used as the itinerary text for Tour packages)
            <textarea value={templates[level].itineraryNote} rows={2} onChange={(event) => updateText(level, "itineraryNote", event.target.value)} className={inputCls} />
          </label>

          <div>
            <p className="text-sm font-semibold text-[#52605a]">Inclusions</p>
            <div className="mt-2 grid gap-2 sm:grid-cols-2">
              {INCLUSION_PRESETS.map((item) => (
                <CheckboxRow key={item.id} label={item.label} checked={templates[level].inclusionIds.includes(item.id)} onChange={() => toggleListField(level, "inclusionIds", item.id)} />
              ))}
            </div>
            <textarea value={templates[level].inclusionsNote} rows={2} placeholder="Other inclusions (optional)" onChange={(event) => updateText(level, "inclusionsNote", event.target.value)} className={`${inputCls} mt-2`} />
          </div>

          <div>
            <p className="text-sm font-semibold text-[#52605a]">Required documents</p>
            <div className="mt-2 grid gap-2 sm:grid-cols-2">
              {DOCUMENT_CHECKLIST.map((item) => (
                <CheckboxRow key={item.id} label={item.label} checked={templates[level].documentIds.includes(item.id)} onChange={() => toggleListField(level, "documentIds", item.id)} />
              ))}
            </div>
            <textarea value={templates[level].documentsNote} rows={2} placeholder="Other document notes (optional)" onChange={(event) => updateText(level, "documentsNote", event.target.value)} className={`${inputCls} mt-2`} />
          </div>

          <div>
            <p className="text-sm font-semibold text-[#52605a]">Suggested hotel standard</p>
            <p className="mt-1 text-xs text-[#68716d]">Prefills unconfirmed hotel rows for each city when the template is applied.</p>
            <div className="mt-2 space-y-2">
              {templates[level].accommodationSuggestions.map((item, index) => (
                <div key={index} className="space-y-1.5 rounded-lg border border-[#e4e9e6] p-2">
                  <div className="flex flex-wrap items-center gap-2">
                    <input aria-label="City" placeholder="City" value={item.city} onChange={(event) => updateSuggestion(level, index, { city: event.target.value })} className="w-32 rounded-lg border border-[#d3dad7] bg-[#f8faf9] px-3 py-2 text-sm" />
                    <input aria-label="Expected standard" placeholder="Expected standard" value={item.expectedStandard} onChange={(event) => updateSuggestion(level, index, { expectedStandard: event.target.value })} className="flex-1 rounded-lg border border-[#d3dad7] bg-[#f8faf9] px-3 py-2 text-sm" />
                    <button type="button" className="text-sm text-red-600" onClick={() => removeSuggestion(level, index)}>Remove</button>
                  </div>
                  <div className="flex items-center gap-1">
                    {[1, 2, 3, 4, 5].map((star) => (
                      <button key={star} type="button" aria-label={`${star} star${star > 1 ? "s" : ""}`}
                        onClick={() => updateSuggestion(level, index, { expectedStandard: withStars(item.expectedStandard, star) })}
                        className="text-xl leading-none" style={{ color: star <= starsFromText(item.expectedStandard) ? "#f4b41b" : "#d3dad7" }}>
                        ★
                      </button>
                    ))}
                  </div>
                </div>
              ))}
              <button type="button" onClick={() => addSuggestion(level)} className="rounded-lg border px-3 py-2 text-sm">Add city</button>
            </div>
            <p className="mt-3 text-sm font-semibold text-[#52605a]">Room sharing offered</p>
            <div className="mt-2 grid gap-2 sm:grid-cols-3">
              {ROOM_SHARING_OPTIONS.map((option) => (
                <CheckboxRow key={option.id} label={option.label} checked={templates[level].roomSharingIds.includes(option.id)} onChange={() => toggleListField(level, "roomSharingIds", option.id)} />
              ))}
            </div>
            <textarea value={templates[level].accommodationNote} rows={2} placeholder="Other accommodation notes (optional)" onChange={(event) => updateText(level, "accommodationNote", event.target.value)} className={`${inputCls} mt-2`} />
          </div>

          <label className="block text-sm font-semibold text-[#52605a]">
            Service details (flight, transport, guide)
            <textarea value={templates[level].servicesNote} rows={2} onChange={(event) => updateText(level, "servicesNote", event.target.value)} className={inputCls} />
          </label>
          <label className="block text-sm font-semibold text-[#52605a]">
            Price basis and mandatory fees
            <textarea value={templates[level].priceBasis} rows={2} onChange={(event) => updateText(level, "priceBasis", event.target.value)} className={inputCls} />
          </label>
          <label className="block text-sm font-semibold text-[#52605a]">
            Exclusions
            <textarea value={templates[level].exclusions} rows={2} onChange={(event) => updateText(level, "exclusions", event.target.value)} className={inputCls} />
          </label>
          <label className="block text-sm font-semibold text-[#52605a]">
            Child and infant policy
            <textarea value={templates[level].childPolicy} rows={2} onChange={(event) => updateText(level, "childPolicy", event.target.value)} className={inputCls} />
          </label>

          <label className="block text-sm font-semibold text-[#52605a]">Registration fee basis
            <select value={templates[level].registrationFeeBasis ?? ""} onChange={(event) => {
              const value = event.target.value;
              setTemplates((current) => {
                const template = { ...current[level] };
                if (value === "per_booking" || value === "per_traveller") template.registrationFeeBasis = value;
                else delete template.registrationFeeBasis;
                return { ...current, [level]: template };
              });
            }} className={inputCls}>
              <option value="">Leave unchanged</option><option value="per_traveller">Per traveller</option><option value="per_booking">Once per booking</option>
            </select>
          </label>
          <label className="block text-sm font-semibold text-[#52605a]">Initial installment percentage
            <select value={templates[level].installmentSplit ?? ""} onChange={(event) => {
              const value = Number(event.target.value);
              setTemplates((current) => {
                const template = { ...current[level] };
                if (value === 30 || value === 50 || value === 60 || value === 70) template.installmentSplit = value;
                else delete template.installmentSplit;
                return { ...current, [level]: template };
              });
            }} className={inputCls}>
              <option value="">Leave unchanged</option><option value="30">30 / 70</option><option value="50">50 / 50</option><option value="60">60 / 40</option><option value="70">70 / 30</option>
            </select>
          </label>
          {process.env.NEXT_PUBLIC_ENABLE_AGE_PRICING === "true" && <div className="space-y-2 text-sm text-[#52605a]">
            <label className="block font-semibold">Age discount default
              <select value={templates[level].agePricingRule === undefined ? "unchanged" : templates[level].agePricingRule === null ? "off" : "on"}
                onChange={(event) => setTemplates(current => {
                  const template = { ...current[level] };
                  if (event.target.value === "unchanged") delete template.agePricingRule;
                  else template.agePricingRule = event.target.value === "off" ? null : { adultAge: 12, infantAge: 2, childDiscountPercent: 0, infantDiscountPercent: null };
                  return { ...current, [level]: template };
                })} className={inputCls}>
                <option value="unchanged">Leave unchanged</option><option value="off">Discounts off</option><option value="on">Configure discount</option>
              </select>
            </label>
            {templates[level].agePricingRule && <div className="grid gap-3 sm:grid-cols-2">
              {(["adultAge", "infantAge"] as const).map(key => <label key={key} className="font-semibold">{key === "adultAge" ? "Adult age starts at" : "Infant age ends before"}
                <input type="number" value={templates[level].agePricingRule?.[key] ?? ""} onChange={(event) => setTemplates(current => {
                  const rule = current[level].agePricingRule;
                  return rule ? { ...current, [level]: { ...current[level], agePricingRule: { ...rule, [key]: Number(event.target.value) } } } : current;
                })} className="mt-1.5 w-full rounded-lg border border-[#d3dad7] px-3 py-2" />
              </label>)}
              {(["childDiscountPercent", "infantDiscountPercent"] as const).map(key => <div key={key}>
                <label className="flex items-center gap-2"><input type="checkbox" checked={templates[level].agePricingRule?.[key] != null} onChange={event => setTemplates(current => {
                  const rule = current[level].agePricingRule;
                  return rule ? { ...current, [level]: { ...current[level], agePricingRule: { ...rule, [key]: event.target.checked ? 0 : null } } } : current;
                })} /> {key === "childDiscountPercent" ? "Child" : "Infant"} discount</label>
                {templates[level].agePricingRule?.[key] != null && <input aria-label={`${key === "childDiscountPercent" ? "Child" : "Infant"} discount percentage`} type="number" min={0} max={100}
                  value={templates[level].agePricingRule?.[key] ?? ""} onChange={event => setTemplates(current => {
                    const rule = current[level].agePricingRule;
                    return rule ? { ...current, [level]: { ...current[level], agePricingRule: { ...rule, [key]: Number(event.target.value) } } } : current;
                  })} className="mt-1.5 w-full rounded-lg border border-[#d3dad7] px-3 py-2" />}
              </div>)}
            </div>}
          </div>}
        </div>
      ))}
      <button type="button" onClick={save} disabled={loading || !loaded || saving} className="mt-4 rounded-lg bg-[#0d7d5f] px-4 py-2 text-sm font-bold text-white disabled:opacity-50">
        {saving ? "Saving..." : "Save templates"}
      </button>
    </section>
  );
}
