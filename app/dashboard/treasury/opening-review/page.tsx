import { requirePermissions } from "@/lib/rbac/server"
import { TreasuryOpeningReview } from "@/components/treasury/treasury-opening-review"

export default async function TreasuryOpeningReviewPage() {
  await requirePermissions(["finance.summary.read"])
  return <TreasuryOpeningReview />
}
