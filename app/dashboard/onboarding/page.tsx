import { requirePermissions } from "@/lib/rbac/server"
import { CustomerInvitationForm } from "@/components/admin/customer-invitation-form"

export default async function OnboardingPage() {
  await requirePermissions(["users.onboard"])
  return <main className="mx-auto max-w-3xl p-5 sm:p-8"><CustomerInvitationForm /></main>
}
