"use client";

import Link from "next/link";
import { ArrowLeft, FileText } from "lucide-react";
import { PackageTemplatesEditor } from "../create/package-templates";

export default function PackageTemplatesPage() {
  return (
    <main className="space-y-6 p-5 sm:p-8">
      <Link href="/dashboard/packages" className="inline-flex items-center gap-2 text-sm font-bold text-[#0d7d5f]">
        <ArrowLeft className="size-4" /> Back to packages
      </Link>
      <header>
        <p className="text-[11px] font-bold uppercase tracking-[0.16em] text-[#07845f]">Packages / Templates</p>
        <h1 className="mt-2 flex items-center gap-3 font-brand text-3xl font-bold text-[#17201c]">
          <FileText className="size-7 text-[#0d7d5f]" /> Package templates
        </h1>
        <p className="mt-2 text-sm text-[#68716d]">
          Configure the Silver, Gold and Platinum templates admins can apply from the Template step when creating a package.
        </p>
      </header>
      <PackageTemplatesEditor />
    </main>
  );
}
