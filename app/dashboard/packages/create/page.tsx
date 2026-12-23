"use client";

import type { ReactElement } from "react";
import Link from "next/link";
import { ArrowLeft, Loader2, PackagePlus } from "lucide-react";
import { usePackageForm, WIZARD_STEPS, type WizardStepId } from "./wizard/use-package-form";
import { StepTabs } from "./wizard/shared";
import { DraftSummary } from "./wizard/draft-summary";
import { StepTemplate } from "./wizard/step-template";
import { StepStart } from "./wizard/step-start";
import { StepJourney } from "./wizard/step-journey";
import { StepServices } from "./wizard/step-services";
import { StepItinerary } from "./wizard/step-itinerary";
import { StepPrice } from "./wizard/step-price";
import { StepReview } from "./wizard/step-review";
import { PackageLifecycleBar } from "@/components/packages/package-lifecycle-bar";

const STEP_COMPONENTS: Record<Exclude<WizardStepId, "review" | "template">, (props: { state: ReturnType<typeof usePackageForm> }) => ReactElement> = {
  start: StepStart,
  journey: StepJourney,
  services: StepServices,
  itinerary: StepItinerary,
  price: StepPrice,
};

export default function CreatePackagePage() {
  const state = usePackageForm();
  const { loading, isEdit, step, setStep, error, submit, lifecycle, editId, applyLifecycleChange } = state;

  if (loading) {
    return (
      <main className="grid min-h-[60vh] place-items-center p-8">
        <Loader2 className="size-8 animate-spin text-[#0d7d5f]" />
      </main>
    );
  }

  const stepIndex = WIZARD_STEPS.findIndex((item) => item.id === step);
  const completed = WIZARD_STEPS.slice(0, stepIndex).map((item) => item.id);

  const StepComponent = step === "review" || step === "template" ? null : STEP_COMPONENTS[step];

  return (
    <main className="space-y-6 p-5 sm:p-8">
      <Link href="/dashboard/packages" className="inline-flex items-center gap-2 text-sm font-bold text-[#0d7d5f]">
        <ArrowLeft className="size-4" /> Back to packages
      </Link>
      <header>
        <p className="text-[11px] font-bold uppercase tracking-[0.16em] text-[#07845f]">Packages / {isEdit ? "Edit" : "Create"}</p>
        <h1 className="mt-2 flex items-center gap-3 font-brand text-3xl font-bold text-[#17201c]">
          <PackagePlus className="size-7 text-[#0d7d5f]" /> {isEdit ? "Edit package" : "Create package"}
        </h1>
        <p className="mt-2 text-sm text-[#68716d]">
          {isEdit ? "Update package details and payment configuration." : "Walk through each step to set up a package for an approved operator."}
        </p>
      </header>
      <form onSubmit={submit} className="space-y-6">
        <StepTabs current={step} onSelect={setStep} completed={completed} />
        <div className="grid gap-6 xl:grid-cols-[1fr_360px]">
          <div className="space-y-6">
            {isEdit && editId && lifecycle && (
              <PackageLifecycleBar packageId={editId} lifecycle={lifecycle} onChanged={applyLifecycleChange} />
            )}
            {error && step !== "review" && (
              <p className="rounded-lg bg-[#fff0ee] p-3 text-sm font-semibold text-[#a43229]">{error}</p>
            )}
            {step === "template" ? (
              <StepTemplate state={state} onContinue={setStep} />
            ) : step === "review" ? (
              <StepReview state={state} onEditStep={setStep} />
            ) : (
              StepComponent && <StepComponent state={state} />
            )}
            <div className="flex items-center justify-between">
              <button
                type="button"
                disabled={stepIndex === 0}
                onClick={() => setStep(WIZARD_STEPS[Math.max(0, stepIndex - 1)].id)}
                className="rounded-lg border border-[#dbe2de] px-4 py-2 text-sm font-bold text-[#52605a] disabled:opacity-40"
              >
                Back
              </button>
              {stepIndex < WIZARD_STEPS.length - 1 && (
                <button
                  type="button"
                  onClick={() => setStep(WIZARD_STEPS[stepIndex + 1].id)}
                  className="rounded-lg bg-[#0d7d5f] px-4 py-2 text-sm font-bold text-white hover:bg-[#0b6b51]"
                >
                  Continue
                </button>
              )}
            </div>
          </div>
          <DraftSummary state={state} />
        </div>
      </form>
    </main>
  );
}
