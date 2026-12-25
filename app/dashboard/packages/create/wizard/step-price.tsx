"use client";

import { AppSelect } from "@/components/ui/app-select";
import { CheckboxRow, Field, TextAreaField, SectionCard } from "./shared";
import { paymentPlans, splitOptions } from "./use-package-form";
import type { PackageFormState } from "./use-package-form";

export function StepPrice({ state }: { state: PackageFormState }) {
  const {
    form, update,
    priceOnRequest, packagePrice, usesRegistration, usesInstallments,
    operatorPolicies, selectedSplit, applySplit, installmentValid,
    groupDiscountEnabled, ageRule, setAgeRule,
  } = state;

  return (
    <div className="space-y-6">
      <SectionCard title="Price">
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Price per pilgrim package (NGN)" type="number" step="0.01" value={form.price} onChange={(value) => update("price", value)} disabled={priceOnRequest} />
          <label className="flex items-center gap-2 self-end pb-2 text-sm font-semibold text-[#52605a]">
            <input type="checkbox" checked={priceOnRequest} onChange={(event) => update("priceOnRequest", String(event.target.checked))} className="size-4 accent-[#0d7d5f]" />
            Price on request
          </label>
        </div>
        {priceOnRequest && (
          <div className="rounded-xl border border-[#cfe3da] bg-[#f4faf7] p-4">
            <Field label="Pre-booking amount per traveller (NGN, optional)" type="number" step="0.01" value={form.prebookingAmount} onChange={(value) => update("prebookingAmount", value)} />
            <p className="mt-2 text-sm leading-6 text-[#52605a]">
              Use this when the final price is not known yet. Travellers can reserve now by paying this amount. The app labels it a pre-booking deposit, not the final price. When the operator confirms the price, announce it from the package page and each pre-booked traveller is charged the balance.
            </p>
          </div>
        )}
        <TextAreaField label="Price basis and mandatory fees" value={form.priceBasis} onChange={(value) => update("priceBasis", value)} rows={3} />
        <TextAreaField label="Exclusions" value={form.exclusions} onChange={(value) => update("exclusions", value)} rows={3} placeholder="What's not included, e.g. gifts, laundry, personal expenses" />
      </SectionCard>

      <SectionCard title="How pilgrims pay">
        <label className="block text-sm font-semibold text-[#52605a]">
          Allowed customer payment flow
          <AppSelect value={form.paymentPlan} onValueChange={(value) => update("paymentPlan", value)} options={paymentPlans} className="mt-1.5 w-full" />
        </label>
        {usesRegistration && (
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Registration fee (NGN)" type="number" step="0.01" value={form.registrationFee} onChange={(value) => update("registrationFee", value)} required />
            <label className="text-sm font-semibold text-[#52605a]">
              Registration fee charged
              <select value={form.registrationFeeBasis} onChange={(event) => update("registrationFeeBasis", event.target.value)} className="mt-1.5 h-11 w-full rounded-lg border border-[#d3dad7] bg-[#f8faf9] px-3 text-sm font-normal">
                <option value="per_traveller">Per traveller</option>
                <option value="per_booking">Once per booking</option>
              </select>
              <span className="mt-1 block text-xs font-normal">Per traveller includes infants. The fee is paid in full.</span>
            </label>
            <Field label="Registration closes" type="date" value={form.registrationCloseDate} onChange={(value) => update("registrationCloseDate", value)} />
            <Field
              label="Require deposit within days of close"
              type="number"
              value={form.depositRequiredWithinDays}
              onChange={(value) => update("depositRequiredWithinDays", value)}
              hint="Within this window, the registration fee and initial deposit must be paid together."
            />
          </div>
        )}
        <label className="block text-sm font-semibold text-[#52605a]">
          Operator cancellation and refund policy
          <AppSelect
            value={form.operatorPolicyVersionId}
            onValueChange={(value) => update("operatorPolicyVersionId", value)}
            options={[{ value: "", label: "No policy assigned yet" }, ...operatorPolicies.map((policy) => ({ value: policy.id, label: `${policy.title} (v${policy.version})` }))]}
            className="mt-1.5 w-full"
          />
          <span className="mt-1 block text-xs font-normal text-[#68716d]">Create and publish operator-specific policies in Administration → Operator policies. Assigned policies must be accepted before booking.</span>
        </label>
        {usesInstallments && (
          <div className="rounded-xl border border-primary/20 bg-primary/5 p-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <p className="text-sm font-semibold text-[#17201c]">Choose a split</p>
                <p className="mt-1 text-xs text-[#68716d]">Package cost: ₦{packagePrice.toLocaleString()}. The selected percentage also applies to tier prices.</p>
              </div>
              <div className="flex flex-wrap gap-2">
                {splitOptions.map((split) => (
                  <button
                    key={split.value}
                    type="button"
                    disabled={packagePrice <= 0}
                    onClick={() => applySplit(split.value)}
                    aria-pressed={selectedSplit === split.value}
                    className={`rounded-lg border border-primary/25 px-3 py-2 text-xs font-bold text-primary hover:bg-primary/10 disabled:opacity-50 ${selectedSplit === split.value ? "bg-primary/15 ring-2 ring-primary" : "bg-white"}`}
                  >
                    {split.label}
                  </button>
                ))}
              </div>
            </div>
            {selectedSplit === null && Number(form.initialPayment) > 0 && Number(form.finalBalance) > 0 && (
              <p className="mt-2 text-xs text-[#68716d]">Existing custom split. Choose a preset before changing the package price.</p>
            )}
            <div className="mt-4 grid gap-4 sm:grid-cols-2">
              <Field label="Initial payment (NGN)" type="number" step="0.01" value={form.initialPayment} onChange={(value) => update("initialPayment", value)} readOnly required />
              <Field label="Final balance (NGN)" type="number" step="0.01" value={form.finalBalance} onChange={(value) => update("finalBalance", value)} readOnly required />
            </div>
            <Field label="Final payment due date (optional)" type="date" value={form.finalPaymentDueDate} onChange={(value) => update("finalPaymentDueDate", value)} />
            {!installmentValid && <p className="mt-2 text-sm font-semibold text-[#a43229]">Choose a split with two positive payments that add up to the package cost.</p>}
          </div>
        )}
        <TextAreaField label="Payment instructions" value={form.paymentNote} onChange={(value) => update("paymentNote", value)} rows={3} />
      </SectionCard>

      <SectionCard title="Sales and offers">
        <label className="block text-sm font-semibold text-[#52605a]">
          Sales status
          <select value={form.salesStatus} onChange={(event) => update("salesStatus", event.target.value)} className="mt-1.5 h-11 w-full rounded-lg border border-[#d3dad7] bg-[#f8faf9] px-3 text-sm font-normal sm:w-64">
            <option value="open">Open</option>
            <option value="paused">Paused</option>
            <option value="closed">Closed</option>
          </select>
        </label>
        <CheckboxRow label="Enable group discount" checked={groupDiscountEnabled} onChange={(checked) => update("groupDiscountEnabled", String(checked))} />
        {groupDiscountEnabled && (
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Minimum pilgrims" type="number" value={form.groupDiscountThreshold} onChange={(value) => update("groupDiscountThreshold", value)} required min={1} />
            <Field label="Discount percentage" type="number" value={form.groupDiscountPercentage} onChange={(value) => update("groupDiscountPercentage", value)} required min={0} />
          </div>
        )}
        {process.env.NEXT_PUBLIC_ENABLE_AGE_PRICING === "true" && (
          <div className="space-y-3 rounded-xl border border-[#dbe2de] p-4">
            <CheckboxRow
              label="Enable child or infant discounts"
              checked={Boolean(ageRule)}
              onChange={(checked) => setAgeRule(checked ? { adultAge: "12", infantAge: "2", childDiscountPercent: null, infantDiscountPercent: null } : null)}
            />
            <p className="text-sm text-[#52605a]">Requires a confirmed departure. Ages will be verified against passports; registration fees are not discounted.</p>
            {ageRule && (
              <div className="grid gap-3 sm:grid-cols-2">
                <Field label="Adult age starts at" type="number" value={ageRule.adultAge} onChange={(value) => setAgeRule({ ...ageRule, adultAge: value })} min={2} />
                <Field label="Infant age ends before" type="number" value={ageRule.infantAge} onChange={(value) => setAgeRule({ ...ageRule, infantAge: value })} min={1} />
                {(["childDiscountPercent", "infantDiscountPercent"] as const).map((key) => (
                  <div key={key}>
                    <label className="flex items-center gap-2 text-sm">
                      <input type="checkbox" checked={ageRule[key] !== null} onChange={(event) => setAgeRule({ ...ageRule, [key]: event.target.checked ? "" : null })} />
                      Offer {key === "childDiscountPercent" ? "child" : "infant"} discount
                    </label>
                    {ageRule[key] !== null && <Field label="Discount percentage" type="number" value={ageRule[key] ?? ""} onChange={(value) => setAgeRule({ ...ageRule, [key]: value })} min={0} />}
                  </div>
                ))}
              </div>
            )}
          </div>
        )}
      </SectionCard>
    </div>
  );
}
