"use client"

import { useQuery } from "@tanstack/react-query"
import { SearchableSelect } from "@/components/admin/onboarding-controls"

type OperatorOption = { id: string; name: string }

async function loadOperators(): Promise<OperatorOption[]> {
  const response = await fetch("/api/admin/operator-auth/operators?limit=100", { cache: "no-store" })
  const payload = await response.json().catch(() => null)
  if (!response.ok) throw new Error(payload?.message || "Unable to load operators")
  const rows: any[] = Array.isArray(payload?.data) ? payload.data : Array.isArray(payload?.operators) ? payload.operators : Array.isArray(payload) ? payload : []
  return rows
    .map((row) => ({ id: String(row?.id ?? row?.userId ?? ""), name: String(row?.companyName ?? row?.name ?? "").trim() }))
    .filter((row) => row.id && row.name)
    .sort((a, b) => a.name.localeCompare(b.name))
}

// A searchable operator picker. An empty value means "all operators" when allowAll is set.
export function OperatorSelect({ value, onChange, allowAll = false, label = "Operator", hideLabel = false, placeholder }: {
  value: string
  onChange: (value: string) => void
  allowAll?: boolean
  label?: string
  hideLabel?: boolean
  placeholder?: string
}) {
  const { data = [], isError } = useQuery({ queryKey: ["operator-options"], queryFn: loadOperators, staleTime: 5 * 60_000 })
  const options = [...(allowAll ? [{ value: "", label: "All operators" }] : []), ...data.map((operator) => ({ value: operator.id, label: operator.name }))]
  return (
    <SearchableSelect
      label={label}
      value={value}
      options={options}
      onChange={onChange}
      placeholder={placeholder ?? (allowAll ? "All operators" : "Search for an operator")}
      emptyText={isError ? "Could not load operators." : "No operator found."}
      labelClassName={hideLabel ? "sr-only" : "mb-1 block text-xs font-bold uppercase tracking-[0.06em] text-[#78817d]"}
      inputClassName="h-11 w-full rounded-lg border border-[#d3dad7] bg-[#f8faf9] px-3 text-sm text-[#36413d] outline-none focus:border-[#0d7d5f]"
    />
  )
}
