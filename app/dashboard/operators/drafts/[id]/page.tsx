import { PartnerForm } from "../../_components/partner-form"

export default async function EditPartnerDraftPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  return <PartnerForm draftId={id} />
}
