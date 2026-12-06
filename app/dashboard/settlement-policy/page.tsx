import { SettlementPolicyPanel } from "@/components/admin/settlement-policy-panel"
import { WithdrawalSettingsPanel } from "@/components/admin/withdrawal-settings-panel"
import { ManualPayoutQueue } from "@/components/admin/manual-payout-queue"
import { requirePermissions } from "@/lib/rbac/server"

export default async function SettlementPolicyPage() {
  await requirePermissions(["settlements.manage"])
  return (
    <main className="space-y-6 p-5 sm:p-8">
      <header>
        <p className="text-[11px] font-bold uppercase tracking-[0.16em] text-[#07845f]">Finance</p>
        <h1 className="mt-2 font-brand text-3xl font-bold text-[#17201c]">Operator payout routing</h1>
      </header>
      <SettlementPolicyPanel />
      <WithdrawalSettingsPanel />
      <ManualPayoutQueue />
    </main>
  )
}
