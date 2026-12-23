"use client"

import { useState } from "react"
import { X } from "lucide-react"
import { OperatorSelect } from "@/components/operators/operator-select"
import { OperatorPackageCategories } from "@/components/operators/operator-package-categories"

// Create, rename, reorder and delete an operator's categories without leaving the packages list.
export function ManageCategoriesDialog({ initialOperatorId, onClose, onChanged }: {
  initialOperatorId?: string
  onClose: () => void
  onChanged: () => void
}) {
  const [operatorId, setOperatorId] = useState(initialOperatorId ?? "")
  return (
    <div role="dialog" aria-modal="true" aria-label="Manage categories" className="fixed inset-0 z-50 flex items-center justify-center bg-[#17201c]/45 p-3">
      <div className="max-h-[92vh] w-full max-w-2xl overflow-y-auto rounded-xl bg-white p-6 shadow-2xl">
        <div className="flex items-start justify-between gap-4">
          <h2 className="font-brand text-lg font-bold text-[#17201c]">Manage categories</h2>
          <button type="button" onClick={onClose} aria-label="Close" className="rounded-lg p-1 text-[#52605a] hover:bg-[#f2f5f4]"><X className="size-5" /></button>
        </div>
        <div className="mt-4">
          <OperatorSelect value={operatorId} onChange={setOperatorId} label="Operator" />
        </div>
        <div className="mt-5">
          {operatorId ? (
            <OperatorPackageCategories key={operatorId} operatorId={operatorId} embedded onChanged={onChanged} />
          ) : (
            <p className="rounded-lg bg-[#f7f9f8] p-4 text-sm text-[#68716d]">Choose an operator to see and edit their categories, for example Itikaf, Basic, Executive and VIP.</p>
          )}
        </div>
      </div>
    </div>
  )
}
