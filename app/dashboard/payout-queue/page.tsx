import { ManualPayoutQueue } from "@/components/admin/manual-payout-queue"
import { SettlementAccountProtectionGuide } from "@/components/admin/settlement-account-protection-guide"
import { requirePermissions } from "@/lib/rbac/server"

export default async function PayoutQueuePage() {
  await requirePermissions(["settlements.manage"])
  return (
    <main className="space-y-6 p-5 sm:p-8">
      <header>
        <p className="text-[11px] font-bold uppercase tracking-[0.16em] text-[#07845f]">Finance</p>
        <h1 className="mt-2 flex items-center gap-2 font-brand text-3xl font-bold text-[#17201c]">
          Manual payout queue <SettlementAccountProtectionGuide />
        </h1>
        <p className="mt-1 max-w-2xl text-sm text-[#68716d]">
          Payouts only go to the operator&apos;s approved account, which must be in their verified business name. A recently
          changed account can&apos;t be paid for 24 hours.
        </p>
      </header>
      <ManualPayoutQueue />
    </main>
  )
}
