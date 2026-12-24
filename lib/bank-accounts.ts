// Customer virtual accounts as the admin API reports them, one row per account, whichever bank issued it.
export type BankAccount = {
  id: string
  accountNumber?: string
  accountName?: string
  provider?: string
  bankName?: string
  activeTier?: number
  status?: string
  createdAt?: string
}

export async function fetchCustomerBankAccounts(): Promise<BankAccount[]> {
  try {
    const custRes = await fetch("/api/admin/customers?page=1&limit=30&kycStatus=verified", {
      cache: "no-store",
    })
    if (!custRes.ok) return []
    const custPayload = await custRes.json().catch(() => null)
    const users: any[] = Array.isArray(custPayload?.data)
      ? custPayload.data
      : Array.isArray(custPayload?.users)
        ? custPayload.users
        : Array.isArray(custPayload)
          ? custPayload
          : []

    // Only inspect users who have completed KYC verification
    const verifiedUsers = users
      .filter((u: any) => u?.kycStatus === "verified" || Array.isArray(u?.baasAccounts))
      .slice(0, 12)

    const formatBankLabel = (provUpper: string) =>
      provUpper === "PAYSTACK"
        ? "Paystack-Titan"
        : provUpper === "PROVIDUS"
          ? "Providus Bank"
          : provUpper === "FCMB"
            ? "FCMB MFB"
            : provUpper

    const results: BankAccount[] = []

    // Process sequentially / in small batches so we never spike the DB connection pool
    for (const u of verifiedUsers) {
      const fullName =
        u.verifiedName || [u.firstName, u.lastName].filter(Boolean).join(" ") || u.email || "Customer"

      // If `/api/admin/customers` already embedded `baasAccounts`, use it with zero extra network calls!
      if (Array.isArray(u.baasAccounts) && u.baasAccounts.length > 0) {
        for (const a of u.baasAccounts) {
          const provUpper = String(a.provider || "PROVIDUS").toUpperCase()
          results.push({
            id: String(a.id || `${u.id}-${a.nubanAccountNumber || a.accountId}`),
            accountNumber: a.nubanAccountNumber || a.accountId || "-",
            accountName: fullName,
            provider: provUpper,
            bankName: formatBankLabel(provUpper),
            activeTier: Number(a.activeTier || u.kycTier || 1),
            status: a.status || "active",
            createdAt: a.createdAt || u.createdAt,
          })
        }
        continue
      }

      try {
        const auditRes = await fetch(`/api/admin/customers/${encodeURIComponent(u.id)}/audit`, {
          cache: "no-store",
        })
        if (!auditRes.ok) continue
        const auditData = await auditRes.json().catch(() => null)
        const accList: any[] = Array.isArray(auditData?.accounts) ? auditData.accounts : []
        for (const a of accList) {
          const provUpper = String(a.provider || "PROVIDUS").toUpperCase()
          results.push({
            id: String(a.id || `${u.id}-${a.nubanAccountNumber || a.accountId}`),
            accountNumber: a.nubanAccountNumber || a.accountId || "-",
            accountName: fullName,
            provider: provUpper,
            bankName: formatBankLabel(provUpper),
            activeTier: Number(a.activeTier || u.kycTier || 1),
            status: a.status || "active",
            createdAt: a.createdAt || u.createdAt,
          })
        }
      } catch {
        // Ignore individual audit lookup errors
      }
    }

    return results
  } catch {
    return []
  }
}
