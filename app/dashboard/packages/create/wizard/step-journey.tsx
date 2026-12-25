"use client";

import { Field, SectionCard } from "./shared";
import type { PackageFormState } from "./use-package-form";

export function StepJourney({ state }: { state: PackageFormState }) {
  const { form, update, setForm, datesConfirmed, setDatesConfirmed, bookedSlots, availableSlots, isEdit } = state;

  return (
    <SectionCard title="Journey" description="When pilgrims travel and how many slots are available.">
      <div className="grid gap-4 sm:grid-cols-2">
        {form.type === "umrah" && (
          <label className="text-sm font-semibold text-[#52605a]">
            Umrah season
            <select
              value={form.season}
              onChange={(event) => update("season", event.target.value)}
              className="mt-1.5 h-11 w-full rounded-lg border border-[#d3dad7] bg-[#f8faf9] px-3 text-sm font-normal"
            >
              <option value="">No seasonal classification</option>
              <option value="ramadan">Ramadan Umrah</option>
            </select>
          </label>
        )}
        {(form.type === "hajj" || (form.type === "umrah" && form.season === "ramadan")) && (
          <Field label="Selling season year" type="number" value={form.seasonYear} onChange={(value) => update("seasonYear", value)} min={2000} />
        )}
        <Field label="Duration (days)" type="number" value={form.duration} onChange={(value) => update("duration", value)} min={1} />
        <Field label="Pilgrim slots" type="number" value={form.capacity} onChange={(value) => update("capacity", value)} min={bookedSlots || 1} />
        {isEdit && (
          <div className="rounded-lg border border-[#dbe2de] bg-[#f8faf9] p-3 text-sm text-[#52605a] sm:col-span-2">
            <span className="font-bold text-[#17201c]">Availability:</span> {bookedSlots} booked · {availableSlots} available. Confirmed bookings cannot be changed here.
          </div>
        )}
        <Field label="Departure city" value={form.departingFrom} onChange={(value) => update("departingFrom", value)} />
        <Field label="Destination" value={form.goingTo} onChange={(value) => update("goingTo", value)} hint="Leave blank if not yet confirmed." />
      </div>
      <div>
        <p className="text-sm font-semibold text-[#52605a]">Departure dates</p>
        <div className="mt-2 grid gap-3 sm:grid-cols-2">
          <button
            type="button"
            onClick={() => setDatesConfirmed(true)}
            className={`rounded-xl border p-3 text-left text-sm font-bold ${datesConfirmed ? "border-[#0d7d5f] bg-[#eafbf3] text-[#0d7d5f]" : "border-[#dbe2de] text-[#68716d]"}`}
          >
            Dates are confirmed
          </button>
          <button
            type="button"
            onClick={() => setDatesConfirmed(false)}
            className={`rounded-xl border p-3 text-left text-sm font-bold ${!datesConfirmed ? "border-[#0d7d5f] bg-[#eafbf3] text-[#0d7d5f]" : "border-[#dbe2de] text-[#68716d]"}`}
          >
            Only an expected range
          </button>
        </div>
        {datesConfirmed ? (
          <div className="mt-3 grid gap-4 sm:grid-cols-2">
            <Field label="Departure date" type="date" value={form.departureDate} onChange={(value) => update("departureDate", value)} />
            <Field label="Return date" type="date" value={form.returnDate} onChange={(value) => update("returnDate", value)} />
          </div>
        ) : (
          <div className="mt-3">
            <p className="text-sm text-[#68716d]">
              Common for Hajj packages advertised before Saudi authorities confirm dates. This is not a confirmed travel date and does not block bookings or cancellations.
            </p>
            <div className="mt-2 grid gap-4 sm:grid-cols-2">
              <Field label="Expected departure from" type="date" value={form.expectedDepartureStart} onChange={(value) => update("expectedDepartureStart", value)} />
              <Field label="Expected departure to" type="date" value={form.expectedDepartureEnd} onChange={(value) => update("expectedDepartureEnd", value)} />
            </div>
          </div>
        )}
        <div className="mt-3">
          <Field label="Booking close date (optional)" type="date" value={form.bookingCloseDate} onChange={(value) => update("bookingCloseDate", value)} />
        </div>
      </div>
    </SectionCard>
  );
}
