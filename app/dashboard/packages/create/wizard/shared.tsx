"use client";

import { ReactNode } from "react";
import { Check } from "lucide-react";
import { WIZARD_STEPS, type WizardStepId } from "./use-package-form";

export function Field({
  label, value, onChange, type = "text", required = false, disabled = false, readOnly = false, min, step, hint,
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  type?: string;
  required?: boolean;
  disabled?: boolean;
  readOnly?: boolean;
  min?: number;
  step?: string;
  hint?: string;
}) {
  return (
    <label className="text-sm font-semibold text-[#52605a]">
      {label}
      <input
        required={required}
        type={type}
        value={value}
        onChange={(event) => onChange(event.target.value)}
        disabled={disabled}
        readOnly={readOnly}
        min={min}
        step={step}
        className="mt-1.5 h-11 w-full rounded-lg border border-[#d3dad7] bg-[#f8faf9] px-3 text-sm font-normal text-[#17201c] outline-none focus:border-[#0d7d5f]"
      />
      {hint && <span className="mt-1 block text-xs font-normal text-[#68716d]">{hint}</span>}
    </label>
  );
}

export function TextAreaField({
  label, value, onChange, rows = 3, placeholder, hint,
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  rows?: number;
  placeholder?: string;
  hint?: string;
}) {
  return (
    <label className="block text-sm font-semibold text-[#52605a]">
      {label}
      <textarea
        value={value}
        onChange={(event) => onChange(event.target.value)}
        rows={rows}
        placeholder={placeholder}
        className="mt-1.5 w-full rounded-lg border border-[#d3dad7] bg-[#f8faf9] px-3 py-2 text-sm font-normal outline-none focus:border-[#0d7d5f]"
      />
      {hint && <span className="mt-1 block text-xs font-normal text-[#68716d]">{hint}</span>}
    </label>
  );
}

export function CheckboxRow({ label, checked, onChange }: { label: string; checked: boolean; onChange: (checked: boolean) => void }) {
  return (
    <label className="flex items-center gap-2 rounded-lg border border-[#dbe2de] bg-[#f8faf9] px-3 py-2.5 text-sm font-medium text-[#36413d]">
      <input type="checkbox" checked={checked} onChange={(event) => onChange(event.target.checked)} className="size-4 accent-[#0d7d5f]" />
      {label}
    </label>
  );
}

export function RadioCard({ label, description, selected, onSelect }: { label: string; description?: string; selected: boolean; onSelect: () => void }) {
  return (
    <button
      type="button"
      onClick={onSelect}
      aria-pressed={selected}
      className={`flex items-start gap-3 rounded-xl border p-4 text-left transition-colors ${selected ? "border-[#0d7d5f] bg-[#eafbf3]" : "border-[#dbe2de] bg-white hover:border-[#b7c4bf]"}`}
    >
      <span className={`mt-0.5 flex size-5 shrink-0 items-center justify-center rounded-full border ${selected ? "border-[#0d7d5f] bg-[#0d7d5f] text-white" : "border-[#c3cdc8]"}`}>
        {selected && <Check className="size-3.5" />}
      </span>
      <span>
        <span className="block text-sm font-bold text-[#17201c]">{label}</span>
        {description && <span className="mt-0.5 block text-xs text-[#68716d]">{description}</span>}
      </span>
    </button>
  );
}

export function SectionCard({ title, description, children }: { title: string; description?: string; children: ReactNode }) {
  return (
    <section className="rounded-2xl border border-[#dbe2de] bg-white p-6 shadow-sm">
      <h2 className="font-brand text-lg font-bold text-[#17201c]">{title}</h2>
      {description && <p className="mt-1 text-sm text-[#68716d]">{description}</p>}
      <div className="mt-5 space-y-5">{children}</div>
    </section>
  );
}

export function StepTabs({ current, onSelect, completed }: { current: WizardStepId; onSelect: (step: WizardStepId) => void; completed: WizardStepId[] }) {
  return (
    <nav className="flex flex-wrap gap-2 rounded-2xl border border-[#dbe2de] bg-white p-2 shadow-sm">
      {WIZARD_STEPS.map((step, index) => {
        const isCurrent = step.id === current;
        const isDone = completed.includes(step.id);
        return (
          <button
            key={step.id}
            type="button"
            onClick={() => onSelect(step.id)}
            className={`flex items-center gap-2 rounded-xl px-3 py-2 text-sm font-bold transition-colors ${
              isCurrent ? "bg-[#0d7d5f] text-white" : isDone ? "text-[#0d7d5f] hover:bg-[#eafbf3]" : "text-[#68716d] hover:bg-[#f2f5f3]"
            }`}
          >
            <span className={`flex size-5 items-center justify-center rounded-full text-[11px] ${isCurrent ? "bg-white/20" : isDone ? "bg-[#cfeee0]" : "bg-[#eef1ef]"}`}>
              {isDone && !isCurrent ? <Check className="size-3" /> : index + 1}
            </span>
            {step.label}
          </button>
        );
      })}
    </nav>
  );
}
