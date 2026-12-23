import { DirectBankPreparationPanel } from "@/components/admin/direct-bank-preparation-panel"
import { HeldOperatorWithdrawals } from "@/components/admin/held-operator-withdrawals"
import { PaystackFeesPanel } from "@/components/admin/paystack-fees-panel"
import { SettlementAccountProtectionGuide } from "@/components/admin/settlement-account-protection-guide"
import { SettlementPolicyPanel } from "@/components/admin/settlement-policy-panel"
import { WithdrawalSettingsPanel } from "@/components/admin/withdrawal-settings-panel"
import { requirePermissions } from "@/lib/rbac/server"

export default async function SettlementPolicyPage() {
  await requirePermissions(["settlements.manage"])
  return (
    <main className="space-y-6 p-5 sm:p-8">
      <header>
        <p className="text-[11px] font-bold uppercase tracking-[0.16em] text-[#07845f]">Finance</p>
        <h1 className="mt-2 flex items-center gap-2 font-brand text-3xl font-bold text-[#17201c]">
          Operator payout routing <SettlementAccountProtectionGuide />
        </h1>
        <p className="mt-1 max-w-2xl text-sm text-[#68716d]">
          Choose where an operator&apos;s share of each payment goes, then how they can withdraw it. Money only ever goes to
          a bank account in the business&apos;s verified name.
        </p>
      </header>
      <SettlementPolicyPanel />
      <DirectBankPreparationPanel />
      <WithdrawalSettingsPanel />
      <HeldOperatorWithdrawals />
      <PaystackFeesPanel />
    </main>
  )
}
