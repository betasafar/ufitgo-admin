"use client"

import { useEffect, useState } from "react"
import { useQuery } from "@tanstack/react-query"
import { SearchableSelect } from "@/components/admin/onboarding-controls"
import { TARGET_NOUN, toTargetOptions, type TargetLevel, type TargetOption } from "@/lib/commissions"

const labelClass = "mb-1 block text-xs font-bold uppercase tracking-[0.06em] text-[#78817d]"
const inputClass = "h-11 w-full rounded-lg border border-[#d3dad7] bg-[#f8faf9] px-3 text-sm outline-none focus:border-[#0d7d5f]"

const ENDPOINTS: Record<Exclude<TargetLevel, "PLATFORM">, string> = {
  OPERATOR: "/api/admin/operator-auth/operators",
  PACKAGE: "/api/admin/operator-auth/packages",
  ADDON: "/api/admin/operator-auth/extensions",
}

async function loadOptions(level: Exclude<TargetLevel, "PLATFORM">, search: string): Promise<TargetOption[]> {
  const params = new URLSearchParams()
  if (level !== "ADDON") {
    params.set("limit", "20")
    if (search.trim()) params.set("search", search.trim())
  }
  const response = await fetch(`${ENDPOINTS[level]}${params.size ? `?${params}` : ""}`, { cache: "no-store" })
  const payload = await response.json().catch(() => null)
  if (!response.ok) throw new Error(payload?.message || "Unable to load the list")
  return toTargetOptions(level, payload)
}

// Partners and packages are searched on the server as the admin types; the short add-on catalogue is filtered in the browser.
export function CommissionTargetPicker({ level, value, onChange, currentLabel }: {
  level: Exclude<TargetLevel, "PLATFORM">
  value: string
  onChange: (value: string) => void
  currentLabel?: string
}) {
  const [search, setSearch] = useState("")
  const [debounced, setDebounced] = useState("")
  const serverSearch = level !== "ADDON"
  useEffect(() => {
    const timer = setTimeout(() => setDebounced(search), 300)
    return () => clearTimeout(timer)
  }, [search])
  useEffect(() => { setSearch(""); setDebounced("") }, [level])

  const { data = [], isFetching, isError } = useQuery({
    queryKey: ["commission-targets", level, serverSearch ? debounced : ""],
    queryFn: () => loadOptions(level, debounced),
    staleTime: 60_000,
  })

  // Keep the chosen item visible even when it is not in the current search results.
  const options = value && !data.some((option) => option.value === value)
    ? [{ value, label: currentLabel || `Selected (ID ${value})` }, ...data]
    : data
  const noun = TARGET_NOUN[level]
  const label = `${noun.charAt(0).toUpperCase()}${noun.slice(1)}`

  return (
    <div>
      <SearchableSelect
        label={label}
        value={value}
        options={options}
        onChange={onChange}
        onSearch={serverSearch ? setSearch : undefined}
        placeholder={`Search and select a ${noun}`}
        emptyText={isError ? "Could not load the list. Try again." : isFetching ? "Searching…" : `No ${noun} found.`}
        labelClassName={labelClass}
        inputClassName={inputClass}
      />
    </div>
  )
}
