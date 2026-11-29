import { requirePermissions } from "@/lib/rbac/server"
import { AssistedOnboardingPanel } from "@/components/admin/assisted-onboarding-panel"

export default async function OnboardingPage() {
  await requirePermissions(["users.onboard"])
  return <main className="mx-auto max-w-3xl p-5 sm:p-8"><AssistedOnboardingPanel /></main>
}
