"use client"

import { useEffect, useState } from "react"
import Link from "next/link"
import { ChevronDown, ChevronUp, Target, Users } from "lucide-react"
import { TreasurySubnav } from "@/components/treasury/treasury-subnav"

type UfitSaveRecord = {
  id: string
  userId: string | null
  userName: string
  userEmail: string | null
  title: string
  currentAmount: number
  targetAmount: number
  status: string
  lockedUntil: string | null
  createdAt: string
}

type WefitGroupMemberRecord = {
  id: string
  userId: string
  name: string
  role: string
  status: string
  netContributed: number
  totalContributed: number
  totalWithdrawn: number
  joinedAt: string
}

type WefitGroupTxRecord = {
  id: string
  userId: string
  memberName: string
  type: string
  method: string
  amount: number
  reference: string
  status: string
  createdAt: string
}

type WefitGroupRecord = {
  id: string
  title: string
  category: string
  inviteCode: string
  currentAmount: number
  targetAmount: number
  deadline: string | null
  contributionFrequency: string
  status: string
  adminUserId: string
  adminName: string
  activeMembersCount: number
  pendingMembersCount: number
  createdAt: string
  members: WefitGroupMemberRecord[]
  transactions: WefitGroupTxRecord[]
}

type TreasuryReconciliation = {
  generatedAt: string
  poolBacking?: {
    status: "verification_incomplete"
    withdrawalsEnabled: false
    blockers: string[]
    pools: {
      provider: "providus" | "paystack"
      status: "observed" | "sandbox_only" | "unavailable"
      diagnostic?: { code: string; message: string }
      evidence: {
        environment: "live" | "sandbox"
        currency: "NGN"
        availableKobo: string
        bookedKobo?: string
        observedAt: string
      } | null
    }[]
  }
  testDataPolicy?: { excludedAccounts: number; note: string }
  platformFeePolicy: { percent: number; cap: number }
  customerLiability: {
    totalCustomerLiability: number
    ufitFlex: { balance: number; fundedWalletsCount: number }
    ufitSave: { balance: number; activeGoalsCount: number }
    wefitSave: { balance: number; activeMembersCount: number }
  }
  ufitgoRevenue: {
    totalUfitgoEarnedRevenue: number
    totalFintechFeeRevenue: number
    ufitSaveBreakFeeRevenue: number
    wefitSaveBreakFeeRevenue: number
    ufitFlexExcessWithdrawalFeeRevenue: number
    packageCommissionRevenue: number
    intelligencePassRevenue: number
  }
  operatorEscrow: {
    totalOperatorPayable: number
  }
  paystackSettlement: {
    paystackTransferBalanceNgn: number | null
    revenueSubaccountCode: string | null
    settlementBankNote: string
  }
  ufitSaveRecords?: UfitSaveRecord[]
  wefitSaveRecords?: {
    groups: WefitGroupRecord[]
  }
}

function formatKobo(kobo: string) {
  const digits = kobo.padStart(3, "0")
  return `₦${BigInt(digits.slice(0, -2)).toLocaleString("en-NG")}.${digits.slice(-2)}`
}

function formatAmount(amount: number | undefined) {
  return amount === undefined ? "—" : `₦${amount.toLocaleString("en-NG", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`
}

function formatObservedAt(value: string) {
  return new Date(value).toLocaleString("en-GB", {
    day: "2-digit", month: "short", hour: "2-digit", minute: "2-digit", timeZone: "Africa/Lagos",
  })
}

export default function TreasuryFloatPage() {
  const [treasury, setTreasury] = useState<TreasuryReconciliation | null>(null)
  const [subaccountBankCode, setSubaccountBankCode] = useState("101")
  const [subaccountAccountNumber, setSubaccountAccountNumber] = useState("")
  const [subaccountBusinessName, setSubaccountBusinessName] = useState("UfitGo Corporate Revenue")
  const [creatingSubaccount, setCreatingSubaccount] = useState(false)
  const [createdSubaccountCode, setCreatedSubaccountCode] = useState<string | null>(null)
  const [loading, setLoading] = useState(true)
  const [notice, setNotice] = useState("")
  const [error, setError] = useState("")
  const [recordsTab, setRecordsTab] = useState<"wefitsave" | "ufitsave">("wefitsave")
  const [expandedGroupId, setExpandedGroupId] = useState<string | null>(null)

  const load = async () => {
    setLoading(true)
    setTreasury(null)
    setError("")
    let responseStatus: number | null = null
    let diagnosticStage = "request"
    try {
      const treasuryResponse = await fetch("/api/admin/fcmb-diagnostics/treasury-reconciliation", {
        cache: "no-store",
      })
      responseStatus = treasuryResponse.status
      diagnosticStage = "response"
      const treasuryPayload = await treasuryResponse.json().catch(() => null)
      if (!treasuryResponse.ok || !treasuryPayload?.customerLiability) throw new Error(treasuryPayload?.message || "Unable to load treasury reconciliation.")
      const providers = (treasuryPayload.poolBacking?.pools ?? []).map(
        ({ provider, status, diagnostic }: NonNullable<TreasuryReconciliation["poolBacking"]>["pools"][number]) => ({
          provider,
          status,
          diagnosticCode: diagnostic?.code ?? null,
        }),
      )
      console.info("[TreasuryFloat] Reconciliation loaded", {
        httpStatus: responseStatus,
        generatedAt: treasuryPayload.generatedAt,
        poolBackingStatus: treasuryPayload.poolBacking?.status ?? "missing",
        withdrawalsEnabled: treasuryPayload.poolBacking?.withdrawalsEnabled ?? false,
        providers,
      })
      for (const pool of providers) {
        if (pool.status === "unavailable") {
          console.warn("[TreasuryFloat] Provider balance unavailable", {
            provider: pool.provider,
            diagnosticCode: pool.diagnosticCode ?? "diagnostic_missing",
          })
        }
      }
      setTreasury(treasuryPayload)
    } catch (err) {
      setTreasury(null)
      setError(err instanceof Error ? err.message : "Unable to load treasury float reconciliation.")
      console.error("[TreasuryFloat] Reconciliation request failed", {
        stage: diagnosticStage,
        httpStatus: responseStatus,
        errorType: err instanceof Error ? err.name : "UnknownError",
      })
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    void load()
  }, [])

  const createRevenueSubaccount = async () => {
    const cleanNuban = subaccountAccountNumber.trim()
    if (cleanNuban.length !== 10) {
      setError("Please enter a valid 10-digit NUBAN account number for your UfitGo Corporate Revenue Account.")
      return
    }
    setCreatingSubaccount(true)
    setError("")
    setNotice("")
    try {
      const response = await fetch("/api/admin/fcmb-diagnostics/paystack-subaccount/create", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          businessName: subaccountBusinessName.trim() || "UfitGo Corporate Revenue",
          bankCode: subaccountBankCode.trim(),
          accountNumber: subaccountAccountNumber.trim(),
        }),
      })
      const payload = await response.json().catch(() => null)
      if (!response.ok) {
        throw new Error(payload?.message || "Failed to create Paystack revenue subaccount.")
      }
      setCreatedSubaccountCode(payload?.subaccountCode || null)
      setNotice(
        `Created Paystack Corporate Revenue Subaccount (${payload?.subaccountCode}). Set PAYSTACK_REVENUE_SUBACCOUNT_CODE=${payload?.subaccountCode} in ufitgo-user-api .env to auto-split direct UfitGo revenue!`
      )
      await load()
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to create Paystack revenue subaccount.")
    } finally {
      setCreatingSubaccount(false)
    }
  }

  return (
    <div className="space-y-6 p-5 sm:p-8">
      <TreasurySubnav
        title="Float & Revenue"
        subtitle="Provider balances, ledger totals and reconciliation."
        loading={loading}
        onRefresh={() => void load()}
      />

      {notice && (
        <div className="rounded-lg border border-[#a9e6ca] bg-[#eaf9f0] p-3 text-sm font-medium text-[#13633c]">
          {notice}
        </div>
      )}
      {error && (
        <div className="rounded-lg border border-[#f1c4bd] bg-[#fff0ee] p-3 text-sm font-medium text-[#a83b31]">
          {error}
        </div>
      )}
      <section aria-label="Provider balances" className="rounded-xl border border-[#d7e2dc] bg-white p-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="font-bold">Provider balances</h2>
          <span className="rounded-full bg-amber-50 px-2.5 py-1 text-xs font-medium text-amber-800">Withdrawals disabled</span>
        </div>
        <p className="mt-1 text-sm text-[#63736b]">
          Cash snapshots only. Ownership and backing are not reconciled.
        </p>
        {!treasury?.poolBacking ? (
          <p role="status" className="mt-3 text-sm">
            {loading ? "Checking provider cash..." : "Provider evidence is unavailable. Do not treat unknown cash as zero or as verified backing."}
          </p>
        ) : (
          <>
            <div className="mt-4 grid gap-3 md:grid-cols-2">
              {treasury.poolBacking.pools.map((pool) => (
                <div key={pool.provider} className="min-w-0 rounded-lg border border-[#e5ede8] p-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <h3 className="text-sm font-semibold">{pool.provider === "providus" ? "Providus merchant wallet" : "Paystack transfer balance"}</h3>
                    {pool.evidence && (
                      <span className="rounded-full bg-[#f4f8f6] px-2 py-0.5 text-xs text-[#5c6d64]">
                        {pool.evidence.environment === "sandbox" ? "Sandbox · test funds" : "Live · unreconciled"}
                      </span>
                    )}
                  </div>
                  {pool.evidence ? (
                    <>
                      <p className="mt-3 break-words text-2xl font-bold tabular-nums">
                        {formatKobo(pool.evidence.availableKobo)}
                      </p>
                      <p className="mt-1 text-xs text-[#63736b]">
                        Available · <time dateTime={pool.evidence.observedAt} title={pool.evidence.observedAt}>
                          {formatObservedAt(pool.evidence.observedAt)} WAT
                        </time>
                      </p>
                    </>
                  ) : (
                    <div role="status" className="mt-2 text-sm">
                      <p className="font-semibold text-amber-800">Balance unavailable</p>
                      {pool.diagnostic && (
                        <p className="mt-1 text-xs text-[#63736b]">{pool.diagnostic.message}</p>
                      )}
                    </div>
                  )}
                </div>
              ))}
            </div>
            <details className="mt-4 border-t border-[#e5ede8] pt-3 text-xs text-[#63736b]">
              <summary className="cursor-pointer font-semibold text-[#204236]">Balance details &amp; verification</summary>
              <p className="mt-3">Backing verification incomplete. No funds are reserved by these reads.</p>
              {treasury.poolBacking.pools.map((pool) => (
                <div key={pool.provider} className="mt-2 break-words">
                  <strong className="capitalize">{pool.provider}</strong>
                  {pool.evidence?.bookedKobo !== undefined && <> · Booked: {formatKobo(pool.evidence.bookedKobo)}</>}
                  {pool.evidence && <> · Observed: {pool.evidence.observedAt}</>}
                  {pool.diagnostic && <> · {pool.diagnostic.code}</>}
                </div>
              ))}
              <ul className="mt-3 list-disc space-y-1 pl-5">
                {treasury.poolBacking.blockers.map((blocker) => <li key={blocker}>{blocker}</li>)}
              </ul>
            </details>
          </>
        )}
        <Link href="/dashboard/treasury/opening-review" className="mt-4 inline-block text-sm font-semibold text-[#07845f] hover:underline">
          Review reconciliation →
        </Link>
      </section>

      <section className="rounded-xl border border-[#d7e2dc] bg-white p-5 shadow-[0_10px_30px_rgba(20,55,40,0.06)]">
        <h2 className="font-bold">Ledger overview</h2>
        <p className="mt-1 text-sm text-[#63736b]">Amounts recorded internally, not confirmed bank cash.</p>

        <div className="mt-4 grid gap-4 lg:grid-cols-3">
          <div className="min-w-0 rounded-lg border border-[#e5ede8] p-4">
            <div className="flex items-center justify-between">
              <span className="text-sm font-semibold text-[#204236]">
                Owed to customers
              </span>
            </div>
            <div className="mt-3 text-2xl font-extrabold text-[#78350f]">
              {formatAmount(treasury?.customerLiability?.totalCustomerLiability)}
            </div>
            <p className="mt-1 text-xs text-[#92400e]">
              Protected customer balances · do not spend
            </p>
            <details className="mt-3 text-xs text-[#63736b]">
              <summary className="cursor-pointer font-semibold">View breakdown</summary>
              <div className="mt-3 space-y-2">
              <div className="flex justify-between">
                <span>UfitFlex Balances ({treasury?.customerLiability?.ufitFlex?.fundedWalletsCount ?? 0} active):</span>
                <strong>₦{Number(treasury?.customerLiability?.ufitFlex?.balance ?? 0).toLocaleString("en-NG", { minimumFractionDigits: 2 })}</strong>
              </div>
              <div className="flex justify-between">
                <span>UfitSave Personal Goals ({treasury?.customerLiability?.ufitSave?.activeGoalsCount ?? 0} active):</span>
                <strong>₦{Number(treasury?.customerLiability?.ufitSave?.balance ?? 0).toLocaleString("en-NG", { minimumFractionDigits: 2 })}</strong>
              </div>
              <div className="flex justify-between">
                <span>WefitSave Group Pools ({treasury?.customerLiability?.wefitSave?.activeMembersCount ?? 0} savers):</span>
                <strong>₦{Number(treasury?.customerLiability?.wefitSave?.balance ?? 0).toLocaleString("en-NG", { minimumFractionDigits: 2 })}</strong>
              </div>
              </div>
            </details>
          </div>

          <div className="min-w-0 rounded-lg border border-[#e5ede8] p-4">
            <div className="flex items-center justify-between">
              <span className="text-sm font-semibold text-[#204236]">
                Recorded revenue
              </span>
            </div>
            <div className="mt-3 text-2xl font-extrabold text-[#065f46]">
              {formatAmount(treasury?.ufitgoRevenue?.totalUfitgoEarnedRevenue)}
            </div>
            <p className="mt-1 text-xs text-[#166534]">
              Not cleared to sweep
            </p>
            <details className="mt-3 text-xs text-[#63736b]">
              <summary className="cursor-pointer font-semibold">View breakdown</summary>
              <div className="mt-3 space-y-2">
              <div className="flex justify-between">
                <span>UfitSave Break/Cash-Out Fees ({treasury?.platformFeePolicy?.percent ?? 0.9}%):</span>
                <strong>₦{Number(treasury?.ufitgoRevenue?.ufitSaveBreakFeeRevenue ?? 0).toLocaleString("en-NG", { minimumFractionDigits: 2 })}</strong>
              </div>
              <div className="flex justify-between">
                <span>WefitSave Individual Break Fees ({treasury?.platformFeePolicy?.percent ?? 0.9}%):</span>
                <strong>₦{Number(treasury?.ufitgoRevenue?.wefitSaveBreakFeeRevenue ?? 0).toLocaleString("en-NG", { minimumFractionDigits: 2 })}</strong>
              </div>
              <div className="flex justify-between">
                <span>UfitFlex 5th+ Monthly Withdrawal Fees (₦100):</span>
                <strong>₦{Number(treasury?.ufitgoRevenue?.ufitFlexExcessWithdrawalFeeRevenue ?? 0).toLocaleString("en-NG", { minimumFractionDigits: 2 })}</strong>
              </div>
              <div className="flex justify-between">
                <span>Package Booking Commissions:</span>
                <strong>₦{Number(treasury?.ufitgoRevenue?.packageCommissionRevenue ?? 0).toLocaleString("en-NG", { minimumFractionDigits: 2 })}</strong>
              </div>
              <div className="flex justify-between">
                <span>See It First Pass &amp; Intelligence Sales:</span>
                <strong>₦{Number(treasury?.ufitgoRevenue?.intelligencePassRevenue ?? 0).toLocaleString("en-NG", { minimumFractionDigits: 2 })}</strong>
              </div>
              </div>
            </details>
          </div>

          <div className="min-w-0 rounded-lg border border-[#e5ede8] p-4">
            <h3 className="text-sm font-semibold text-[#204236]">Owed to operators</h3>
            <p className="mt-3 text-2xl font-extrabold text-[#204236]">{formatAmount(treasury?.operatorEscrow?.totalOperatorPayable)}</p>
            <p className="mt-1 text-xs text-[#63736b]">Recorded payable · withdrawals disabled</p>
          </div>
        </div>
      </section>

      <details className="rounded-xl border border-[#d7e2dc] bg-white p-5">
        <summary className="cursor-pointer font-semibold">Settlement &amp; revenue settings</summary>
        <div className="mt-4 space-y-4 text-sm">
          <p className="text-xs text-[#63736b]">{treasury?.paystackSettlement?.settlementBankNote ||
            "Verify settlement destinations and protect customer and operator liabilities before any revenue sweep."}</p>
          {treasury?.testDataPolicy && (
            <div className="text-xs text-[#63736b]">
              <p>{treasury.testDataPolicy.excludedAccounts} test accounts excluded from earned revenue. {treasury.testDataPolicy.note}</p>
              <Link className="mt-2 inline-block font-semibold text-[#07845f] hover:underline" href="/dashboard/account-cleanup">Review test accounts</Link>
            </div>
          )}
          <div className="rounded-lg border border-[#e5ede8] p-4">
            <div className="flex items-center justify-between">
              <span className="rounded-full bg-[#e5ede8] px-2.5 py-1 text-[11px] font-extrabold uppercase tracking-wider text-[#204236]">
                Revenue subaccount
              </span>
              {(treasury?.paystackSettlement?.revenueSubaccountCode || createdSubaccountCode) && (
                <span className="rounded-md bg-[#07845f] px-2 py-0.5 font-mono text-[11px] font-bold text-white">
                  {createdSubaccountCode || treasury?.paystackSettlement?.revenueSubaccountCode}
                </span>
              )}
            </div>
            <p className="mt-2 text-xs leading-5 text-[#5c6d64]">
              Configure a corporate revenue subaccount separately from customer float. Confirm the
              actual Paystack split and settlement configuration; creating a subaccount does not
              verify backing or authorize a revenue sweep.
            </p>
            <div className="mt-3 space-y-2">
              <div className="grid grid-cols-3 gap-2">
                <select
                  aria-label="Revenue bank"
                  value={subaccountBankCode}
                  onChange={(e) => setSubaccountBankCode(e.target.value)}
                  className="h-9 rounded-lg border border-[#c9d8d0] bg-white px-2 text-xs font-semibold"
                >
                  <option value="101">Providus (101)</option>
                  <option value="214">FCMB (214)</option>
                  <option value="058">GTBank (058)</option>
                  <option value="044">Access (044)</option>
                  <option value="057">Zenith (057)</option>
                  <option value="033">UBA (033)</option>
                </select>
                <input
                  type="text"
                  maxLength={10}
                  placeholder="10-digit NUBAN"
                  value={subaccountAccountNumber}
                  onChange={(e) => setSubaccountAccountNumber(e.target.value)}
                  className="col-span-2 h-9 rounded-lg border border-[#c9d8d0] bg-white px-3 text-xs font-semibold"
                />
              </div>
              <div className="flex flex-col gap-2 sm:flex-row">
                <input
                  type="text"
                  placeholder="Account Name (e.g. UfitGo Corporate Revenue)"
                  value={subaccountBusinessName}
                  onChange={(e) => setSubaccountBusinessName(e.target.value)}
                  className="h-9 min-w-0 flex-1 rounded-lg border border-[#c9d8d0] bg-white px-3 text-xs"
                />
                <button
                  type="button"
                  disabled={creatingSubaccount}
                  onClick={() => void createRevenueSubaccount()}
                  className="h-9 rounded-lg bg-[#07845f] px-3 text-xs font-bold text-white hover:bg-[#05684b] disabled:opacity-50"
                >
                  {creatingSubaccount ? "Creating..." : "Create Subaccount"}
                </button>
              </div>
            </div>
          </div>
        </div>
      </details>

      <details className="rounded-xl border border-[#d7e2dc] bg-white p-5">
        <summary className="cursor-pointer font-semibold">
          Savings records <span className="ml-2 text-xs font-normal text-[#63736b]">
            {treasury ? `${treasury.wefitSaveRecords?.groups?.length ?? 0} groups · ${treasury.ufitSaveRecords?.length ?? 0} personal plans` : "Unavailable"}
          </span>
        </summary>
        <div className="mt-4">
        <div className="flex flex-col gap-3 border-b border-[#e5ede8] pb-4 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h2 className="text-sm font-semibold text-[#18241f]">Members, goals &amp; transactions</h2>
          </div>

          <div className="inline-flex rounded-lg border border-[#c9d8d0] bg-[#f4f8f6] p-1">
            <button
              type="button"
              onClick={() => setRecordsTab("wefitsave")}
              className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-bold transition ${
                recordsTab === "wefitsave"
                  ? "bg-[#07845f] text-white shadow-sm"
                  : "text-[#204236] hover:bg-white"
              }`}
            >
              <Users className="size-3.5" />
              WefitSave Groups ({treasury?.wefitSaveRecords?.groups?.length ?? 0})
            </button>
            <button
              type="button"
              onClick={() => setRecordsTab("ufitsave")}
              className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-bold transition ${
                recordsTab === "ufitsave"
                  ? "bg-[#07845f] text-white shadow-sm"
                  : "text-[#204236] hover:bg-white"
              }`}
            >
              <Target className="size-3.5" />
              UfitSave Personal ({treasury?.ufitSaveRecords?.length ?? 0})
            </button>
          </div>
        </div>

        {recordsTab === "wefitsave" ? (
          <div className="mt-4 space-y-3">
            {!treasury?.wefitSaveRecords?.groups?.length ? (
              <div className="rounded-xl border border-dashed border-[#c9d8d0] bg-[#f9fbfa] p-8 text-center text-sm text-[#63736b]">
                No WefitSave group pools created yet.
              </div>
            ) : (
              treasury.wefitSaveRecords.groups.map((group) => {
                const isExpanded = expandedGroupId === group.id
                const progress =
                  group.targetAmount > 0
                    ? Math.min(Math.round((group.currentAmount / group.targetAmount) * 100), 100)
                    : 0
                return (
                  <div
                    key={group.id}
                    className="overflow-hidden rounded-xl border border-[#d7e2dc] bg-[#fcfefd]"
                  >
                    <div
                      onClick={() => setExpandedGroupId(isExpanded ? null : group.id)}
                      className="flex cursor-pointer flex-col gap-3 p-4 hover:bg-[#f4f9f6] sm:flex-row sm:items-center sm:justify-between"
                    >
                      <div className="space-y-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="text-sm font-extrabold text-[#18241f]">
                            {group.title}
                          </span>
                          <span className="rounded-md bg-[#ede9fe] px-2 py-0.5 font-mono text-[11px] font-bold text-[#6d28d9]">
                            {group.inviteCode}
                          </span>
                          <span className="rounded-full bg-[#e6f6ef] px-2 py-0.5 text-[10px] font-bold uppercase text-[#07845f]">
                            {group.status}
                          </span>
                          {group.pendingMembersCount > 0 && (
                            <span className="rounded-full bg-[#fef3c7] px-2 py-0.5 text-[10px] font-bold text-[#b45309]">
                              {group.pendingMembersCount} Pending Approval
                            </span>
                          )}
                        </div>
                        <div className="text-xs text-[#5c6d64]">
                          Admin: <strong className="text-[#18241f]">{group.adminName}</strong> ·{" "}
                          {group.activeMembersCount} Approved Member{group.activeMembersCount === 1 ? "" : "s"} ·{" "}
                          Schedule: <strong>{group.contributionFrequency}</strong> · Maturity:{" "}
                          <strong>{group.deadline || "Flexible"}</strong>
                        </div>
                      </div>

                      <div className="flex items-center gap-4">
                        <div className="text-right">
                          <div className="text-sm font-extrabold text-[#07845f]">
                            ₦{Number(group.currentAmount).toLocaleString("en-NG", { minimumFractionDigits: 2 })}{" "}
                            <span className="text-xs font-semibold text-[#5c6d64]">
                              / ₦{Number(group.targetAmount).toLocaleString("en-NG")} ({progress}%)
                            </span>
                          </div>
                          <div className="text-[11px] text-[#63736b]">
                            Click to {isExpanded ? "hide" : "view"} members &amp; ledger
                          </div>
                        </div>
                        {isExpanded ? (
                          <ChevronUp className="size-4 text-[#5c6d64]" />
                        ) : (
                          <ChevronDown className="size-4 text-[#5c6d64]" />
                        )}
                      </div>
                    </div>

                    {isExpanded && (
                      <div className="border-t border-[#e5ede8] bg-white p-4">
                        <div className="grid gap-4 lg:grid-cols-2">
                          {/* Group Members Sub-Ledger */}
                          <div>
                            <h4 className="mb-2 text-xs font-extrabold uppercase tracking-wider text-[#204236]">
                              Group Members ({group.members.length})
                            </h4>
                            <div className="overflow-hidden rounded-lg border border-[#e5ede8]">
                              <table className="w-full text-left text-xs">
                                <thead className="bg-[#f4f8f6] text-[10px] uppercase text-[#5c6d64]">
                                  <tr>
                                    <th className="px-3 py-2 font-bold">Member</th>
                                    <th className="px-3 py-2 font-bold">Role / Status</th>
                                    <th className="px-3 py-2 text-right font-bold">Net Saved</th>
                                  </tr>
                                </thead>
                                <tbody className="divide-y divide-[#edf2ef]">
                                  {group.members.map((m) => (
                                    <tr key={m.id}>
                                      <td className="px-3 py-2 font-bold text-[#18241f]">
                                        <Link
                                          href={`/dashboard/customers/${m.userId}?tab=financials`}
                                          className="hover:text-[#07845f] hover:underline"
                                        >
                                          {m.name}
                                        </Link>
                                      </td>
                                      <td className="px-3 py-2">
                                        <span className="mr-1.5 text-[11px] text-[#5c6d64]">{m.role}</span>
                                        <span
                                          className={`inline-block rounded-full px-2 py-0.5 text-[10px] font-bold ${
                                            m.status === "ACTIVE"
                                              ? "bg-[#dcfce7] text-[#15803d]"
                                              : "bg-[#fef3c7] text-[#b45309]"
                                          }`}
                                        >
                                          {m.status === "ACTIVE" ? "Approved" : "Pending Admin"}
                                        </span>
                                      </td>
                                      <td className="px-3 py-2 text-right font-bold text-[#18241f]">
                                        ₦{Number(m.netContributed).toLocaleString("en-NG", { minimumFractionDigits: 2 })}
                                      </td>
                                    </tr>
                                  ))}
                                </tbody>
                              </table>
                            </div>
                          </div>

                          {/* Recent Group Transactions */}
                          <div>
                            <h4 className="mb-2 text-xs font-extrabold uppercase tracking-wider text-[#204236]">
                              Recent Group Ledger ({group.transactions.length})
                            </h4>
                            {group.transactions.length === 0 ? (
                              <div className="rounded-lg border border-dashed border-[#d7e2dc] p-4 text-center text-xs text-[#63736b]">
                                No contributions or withdrawals recorded yet.
                              </div>
                            ) : (
                              <div className="overflow-hidden rounded-lg border border-[#e5ede8]">
                                <table className="w-full text-left text-xs">
                                  <thead className="bg-[#f4f8f6] text-[10px] uppercase text-[#5c6d64]">
                                    <tr>
                                      <th className="px-3 py-2 font-bold">Member</th>
                                      <th className="px-3 py-2 font-bold">Type / Status</th>
                                      <th className="px-3 py-2 text-right font-bold">Amount</th>
                                    </tr>
                                  </thead>
                                  <tbody className="divide-y divide-[#edf2ef]">
                                    {group.transactions.map((tx) => (
                                      <tr key={tx.id}>
                                        <td className="px-3 py-2 font-medium text-[#18241f]">
                                          {tx.memberName}
                                          <div className="font-mono text-[10px] text-[#63736b]">
                                            {tx.reference}
                                          </div>
                                        </td>
                                        <td className="px-3 py-2">
                                          <span
                                            className={`font-bold ${
                                              tx.type === "WITHDRAWAL"
                                                ? "text-[#b45309]"
                                                : "text-[#07845f]"
                                            }`}
                                          >
                                            {tx.type}
                                          </span>
                                          <div className="text-[10px] text-[#63736b]">{tx.status}</div>
                                        </td>
                                        <td className="px-3 py-2 text-right font-bold text-[#18241f]">
                                          {tx.type === "WITHDRAWAL" ? "-" : "+"}₦
                                          {Number(tx.amount).toLocaleString("en-NG", { minimumFractionDigits: 2 })}
                                        </td>
                                      </tr>
                                    ))}
                                  </tbody>
                                </table>
                              </div>
                            )}
                          </div>
                        </div>
                      </div>
                    )}
                  </div>
                )
              })
            )}
          </div>
        ) : (
          <div className="mt-4 overflow-hidden rounded-xl border border-[#d7e2dc]">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-[#f4f8f6] text-[10px] uppercase tracking-wider text-[#5c6d64]">
                  <tr>
                    <th className="px-4 py-3 font-bold">Customer</th>
                    <th className="px-4 py-3 font-bold">Goal Title</th>
                    <th className="px-4 py-3 font-bold">Saved Balance</th>
                    <th className="px-4 py-3 font-bold">Target Amount</th>
                    <th className="px-4 py-3 font-bold">Status</th>
                    <th className="px-4 py-3 font-bold">Maturity / Lock Date</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#edf2ef]">
                  {!treasury?.ufitSaveRecords?.length ? (
                    <tr>
                      <td colSpan={6} className="px-4 py-8 text-center text-sm text-[#63736b]">
                        No UfitSave personal goals found.
                      </td>
                    </tr>
                  ) : (
                    treasury.ufitSaveRecords.map((goal) => (
                      <tr key={goal.id} className="hover:bg-[#f9fbfa]">
                        <td className="px-4 py-3 font-bold text-[#18241f]">
                          {goal.userId ? (
                            <Link
                              href={`/dashboard/customers/${goal.userId}?tab=financials`}
                              className="hover:text-[#07845f] hover:underline"
                            >
                              {goal.userName}
                            </Link>
                          ) : (
                            goal.userName
                          )}
                          {goal.userEmail && (
                            <div className="text-[11px] font-normal text-[#63736b]">{goal.userEmail}</div>
                          )}
                        </td>
                        <td className="px-4 py-3 font-semibold text-[#18241f]">{goal.title}</td>
                        <td className="px-4 py-3 font-extrabold text-[#07845f]">
                          ₦{Number(goal.currentAmount).toLocaleString("en-NG", { minimumFractionDigits: 2 })}
                        </td>
                        <td className="px-4 py-3 font-semibold text-[#5c6d64]">
                          ₦{Number(goal.targetAmount).toLocaleString("en-NG", { minimumFractionDigits: 2 })}
                        </td>
                        <td className="px-4 py-3">
                          <span className="rounded-full bg-[#e6f6ef] px-2.5 py-0.5 text-[10px] font-bold text-[#07845f]">
                            {goal.status}
                          </span>
                        </td>
                        <td className="px-4 py-3 text-[#5c6d64]">
                          {goal.lockedUntil
                            ? new Date(goal.lockedUntil).toLocaleDateString("en-GB", {
                                day: "2-digit",
                                month: "short",
                                year: "numeric",
                              })
                            : "Flexible"}
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        )}
        </div>
      </details>
    </div>
  )
}
