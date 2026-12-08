import { CancellationPolicyEditor } from "@/components/admin/cancellation-policy-editor"
import { requirePermissions } from "@/lib/rbac/server"

export default async function CancellationPolicyPage() {
  await requirePermissions(["compliance.manage"])
  return (
    <main className="space-y-6 p-5 sm:p-8">
      <header>
        <p className="text-[11px] font-bold uppercase tracking-[0.16em] text-[#07845f]">Compliance</p>
        <h1 className="mt-2 font-brand text-3xl font-bold text-[#17201c]">Cancellation policy</h1>
        <p className="mt-1 max-w-2xl text-sm text-[#68716d]">The refund tables customers accept before paying and operators agree to.</p>
      </header>
      <CancellationPolicyEditor />
    </main>
  )
}
