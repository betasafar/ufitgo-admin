import { requirePermissions } from "@/lib/rbac/server"
import { AccountCleanupPanel } from "@/components/admin/account-cleanup-panel"

export default async function AccountCleanupPage() {
  await requirePermissions(["users.cleanup"])
  return <main className="mx-auto max-w-5xl px-5 py-8"><AccountCleanupPanel /></main>
}
