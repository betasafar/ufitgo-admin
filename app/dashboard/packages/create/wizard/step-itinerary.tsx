"use client";

import { CheckboxRow, TextAreaField, SectionCard } from "./shared";
import { DOCUMENT_CHECKLIST, itineraryStagesForType, type PackageWizardType } from "./wizard-content";
import type { PackageFormState } from "./use-package-form";

export function StepItinerary({ state }: { state: PackageFormState }) {
  const {
    form, update,
    selectedItineraryIds, setSelectedItineraryIds, itineraryNote, setItineraryNote, itineraryOverride, setItineraryOverride,
    selectedDocumentIds, setSelectedDocumentIds, documentsNote, setDocumentsNote, documentsOverride, setDocumentsOverride,
  } = state;

  const stages = itineraryStagesForType(form.type as PackageWizardType);
  const toggleStage = (id: string) =>
    setSelectedItineraryIds(selectedItineraryIds.includes(id) ? selectedItineraryIds.filter((item) => item !== id) : [...selectedItineraryIds, id]);
  const toggleDocument = (id: string) =>
    setSelectedDocumentIds(selectedDocumentIds.includes(id) ? selectedDocumentIds.filter((item) => item !== id) : [...selectedDocumentIds, id]);

  return (
    <div className="space-y-6">
      <SectionCard title="Itinerary" description={stages.length ? "Tick every stage included in this trip. Unticking a stage removes it from the itinerary shown to pilgrims." : "This package type doesn't use the structured itinerary checklist, so describe it directly."}>
        {itineraryOverride && stages.length > 0 && (
          <p className="rounded-lg bg-[#fff8e6] p-3 text-xs font-semibold text-[#8a6116]">
            This package has custom itinerary text that doesn&apos;t match the checklist below. Ticking any box replaces it with generated text.
          </p>
        )}
        {stages.length > 0 && (
          <div className="grid gap-2 sm:grid-cols-2">
            {stages.map((stage) => (
              <CheckboxRow
                key={stage.id}
                label={stage.label}
                checked={selectedItineraryIds.includes(stage.id)}
                onChange={() => {
                  setItineraryOverride(false);
                  toggleStage(stage.id);
                }}
              />
            ))}
          </div>
        )}
        <TextAreaField
          label={stages.length ? "Additional itinerary notes (optional)" : "Itinerary"}
          value={itineraryOverride || !stages.length ? form.itinerary : itineraryNote}
          onChange={(value) => {
            if (itineraryOverride || !stages.length) update("itinerary", value);
            else setItineraryNote(value);
          }}
          rows={stages.length ? 3 : 5}
        />
      </SectionCard>

      <SectionCard title="Documents pilgrims must provide" description="Tick what's required. Unticking removes it from the list shown to pilgrims.">
        {documentsOverride && (
          <p className="rounded-lg bg-[#fff8e6] p-3 text-xs font-semibold text-[#8a6116]">
            This package has custom document text that doesn&apos;t match the checklist below. Ticking any box replaces it with generated text.
          </p>
        )}
        <div className="grid gap-2 sm:grid-cols-2">
          {DOCUMENT_CHECKLIST.map((doc) => (
            <CheckboxRow
              key={doc.id}
              label={doc.label}
              checked={selectedDocumentIds.includes(doc.id)}
              onChange={() => {
                setDocumentsOverride(false);
                toggleDocument(doc.id);
              }}
            />
          ))}
        </div>
        <TextAreaField label="Other document notes (optional)" value={documentsOverride ? form.requiredDocuments : documentsNote} onChange={(value) => {
          if (documentsOverride) update("requiredDocuments", value);
          else setDocumentsNote(value);
        }} rows={2} />
      </SectionCard>

      <SectionCard title="Wording for pilgrims" description="Shown on the package details page.">
        <TextAreaField label="Description" value={form.description} onChange={(value) => update("description", value)} rows={5} />
        <TextAreaField label="Child and infant policy" value={form.childPolicy} onChange={(value) => update("childPolicy", value)} rows={3} />
      </SectionCard>
    </div>
  );
}
