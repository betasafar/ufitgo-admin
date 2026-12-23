"use client";

import { AccommodationFields } from "../accommodation-fields";
import { CheckboxRow, Field, TextAreaField, SectionCard } from "./shared";
import { INCLUSION_PRESETS, ROOM_SHARING_OPTIONS } from "./wizard-content";
import type { PackageFormState } from "./use-package-form";

export function StepServices({ state }: { state: PackageFormState }) {
  const {
    selectedInclusionIds, setSelectedInclusionIds, inclusionsNote, setInclusionsNote, inclusionsOverride, setInclusionsOverride,
    form, update,
    airline, setAirline, routingConfirmed, setRoutingConfirmed, routingText, setRoutingText, servicesExtra, setServicesExtra,
    accommodationDetails, setAccommodationDetails, mealPlanMeals, setMealPlanMeals, mealPlanNote, setMealPlanNote,
    selectedRoomSharingIds, setSelectedRoomSharingIds, accommodationExtra, setAccommodationExtra,
  } = state;

  const toggleInclusion = (id: string) =>
    setSelectedInclusionIds(selectedInclusionIds.includes(id) ? selectedInclusionIds.filter((item) => item !== id) : [...selectedInclusionIds, id]);
  const toggleRoomSharing = (id: string) =>
    setSelectedRoomSharingIds(selectedRoomSharingIds.includes(id) ? selectedRoomSharingIds.filter((item) => item !== id) : [...selectedRoomSharingIds, id]);

  return (
    <div className="space-y-6">
      <SectionCard title="What's included" description="Tick everything covered by the package price. These become the inclusions pilgrims see.">
        {inclusionsOverride && (
          <p className="rounded-lg bg-[#fff8e6] p-3 text-xs font-semibold text-[#8a6116]">
            This package has custom inclusions text that doesn&apos;t match the checklist below. Ticking any box replaces it with generated text.
          </p>
        )}
        <div className="grid gap-2 sm:grid-cols-2">
          {INCLUSION_PRESETS.map((item) => (
            <CheckboxRow
              key={item.id}
              label={item.label}
              checked={selectedInclusionIds.includes(item.id)}
              onChange={() => {
                setInclusionsOverride(false);
                toggleInclusion(item.id);
              }}
            />
          ))}
        </div>
        <TextAreaField label="Other inclusions (one per line)" value={inclusionsOverride ? form.inclusions : inclusionsNote} onChange={(value) => {
          if (inclusionsOverride) update("inclusions", value);
          else setInclusionsNote(value);
        }} rows={3} />
      </SectionCard>

      <SectionCard title="Flight" description="Optional. Appears as part of the service details shown to pilgrims.">
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Airline (optional)" value={airline} onChange={setAirline} />
          <label className="text-sm font-semibold text-[#52605a]">
            Routing
            <select
              value={routingConfirmed ? "confirmed" : "unconfirmed"}
              onChange={(event) => setRoutingConfirmed(event.target.value === "confirmed")}
              className="mt-1.5 h-11 w-full rounded-lg border border-[#d3dad7] bg-[#f8faf9] px-3 text-sm font-normal"
            >
              <option value="unconfirmed">Not yet confirmed</option>
              <option value="confirmed">Confirmed</option>
            </select>
          </label>
        </div>
        {routingConfirmed && <Field label="Routing details" value={routingText} onChange={setRoutingText} />}
        <TextAreaField label="Other service details (optional)" value={servicesExtra} onChange={setServicesExtra} rows={2} />
      </SectionCard>

      <SectionCard title="Accommodation and stay" description="Add each city pilgrims stay in, and mark whether the hotel is confirmed yet.">
        <AccommodationFields value={accommodationDetails} onChange={setAccommodationDetails} />
        <div>
          <p className="text-sm font-semibold text-[#52605a]">Room sharing offered</p>
          <div className="mt-2 grid gap-2 sm:grid-cols-3">
            {ROOM_SHARING_OPTIONS.map((option) => (
              <CheckboxRow key={option.id} label={option.label} checked={selectedRoomSharingIds.includes(option.id)} onChange={() => toggleRoomSharing(option.id)} />
            ))}
          </div>
        </div>
        <div>
          <p className="text-sm font-semibold text-[#52605a]">Meals included</p>
          <div className="mt-2 grid gap-2 sm:grid-cols-3">
            {[["breakfast", "Breakfast"], ["iftar", "Iftar"], ["sahur", "Sahur"]].map(([id, label]) => (
              <CheckboxRow key={id} label={label} checked={mealPlanMeals.includes(id)} onChange={() => setMealPlanMeals(mealPlanMeals.includes(id) ? mealPlanMeals.filter((m) => m !== id) : [...mealPlanMeals, id])} />
            ))}
          </div>
          <div className="mt-2">
            <Field label="Meal note (optional)" value={mealPlanNote} onChange={setMealPlanNote} />
          </div>
        </div>
        <TextAreaField label="Other accommodation notes (optional)" value={accommodationExtra} onChange={setAccommodationExtra} rows={2} />
      </SectionCard>
    </div>
  );
}
