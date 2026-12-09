"use client";

import { AlertCircle, CheckCircle2, Loader2 } from "lucide-react";
import type { PackageFormState } from "./use-package-form";
import { INCLUSION_PRESETS } from "./wizard-content";

export function DraftSummary({ state }: { state: PackageFormState }) {
  const { form, selectedOperator, operatorId, priceOnRequest, packagePrice, missing, saving, isEdit, installmentValid, selectedInclusionIds } = state;
  const includedLabels = INCLUSION_PRESETS.filter((item) => selectedInclusionIds.includes(item.id)).map((item) => item.label);

  return (
    <aside className="h-fit space-y-5 rounded-2xl border border-[#dbe2de] bg-white p-6 shadow-sm">
      <div>
        <p className="text-[11px] font-bold uppercase tracking-[0.14em] text-[#68716d]">Draft summary</p>
        <h2 className="mt-1 font-brand text-lg font-bold text-[#17201c]">{form.title.trim() || "Untitled package"}</h2>
        <p className="mt-1 text-sm text-[#68716d]">
          {form.type.charAt(0).toUpperCase() + form.type.slice(1)} · {form.serviceLevel.charAt(0).toUpperCase() + form.serviceLevel.slice(1)}
        </p>
      </div>
      <div className="space-y-2 rounded-xl border border-[#dbe2de] bg-[#f8faf9] p-4 text-sm">
        <div className="flex items-center justify-between">
          <span className="text-[#68716d]">Operator</span>
          <span className="font-semibold text-[#17201c]">
            {selectedOperator ? (selectedOperator.companyName || selectedOperator.tradingName) : operatorId ? "Loading…" : "Not selected"}
          </span>
        </div>
        <div className="flex items-center justify-between">
          <span className="text-[#68716d]">Price</span>
          <span className="font-semibold text-[#17201c]">
            {priceOnRequest ? "On request" : packagePrice > 0 ? `₦${packagePrice.toLocaleString()}` : "Not set"}
          </span>
        </div>
      </div>
      <div>
        <p className="text-sm font-bold text-[#17201c]">Included</p>
        {includedLabels.length ? (
          <ul className="mt-2 space-y-1.5 text-sm text-[#36413d]">
            {includedLabels.map((label) => (
              <li key={label} className="flex items-center gap-2">
                <CheckCircle2 className="size-4 text-[#0d7d5f]" /> {label}
              </li>
            ))}
          </ul>
        ) : (
          <p className="mt-2 text-sm text-[#68716d]">Nothing selected yet. Add inclusions in the Services and stay step.</p>
        )}
      </div>
      <div>
        <p className="text-sm font-bold text-[#17201c]">Needed to create</p>
        {missing.length ? (
          <ul className="mt-2 space-y-1.5 text-sm">
            {missing.map((item) => (
              <li key={item} className="flex items-center gap-2 text-[#a43229]">
                <AlertCircle className="size-4" /> {item}
              </li>
            ))}
          </ul>
        ) : (
          <p className="mt-2 flex items-center gap-2 text-sm font-semibold text-[#0d7d5f]">
            <CheckCircle2 className="size-4" /> Ready to {isEdit ? "save" : "create"}
          </p>
        )}
      </div>
      {state.error && (
        <p className="rounded-lg bg-[#fff0ee] p-3 text-sm font-semibold text-[#a43229]">{state.error}</p>
      )}
      <button
        type="submit"
        disabled={saving || missing.length > 0 || !installmentValid}
        className="inline-flex h-11 w-full items-center justify-center gap-2 rounded-lg bg-[#0d7d5f] px-4 text-sm font-bold text-white hover:bg-[#0b6b51] disabled:opacity-50"
      >
        {saving && <Loader2 className="size-4 animate-spin" />}
        {saving ? (isEdit ? "Saving…" : "Creating…") : (isEdit ? "Save package" : "Create package")}
      </button>
    </aside>
  );
}
