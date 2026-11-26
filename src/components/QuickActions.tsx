"use client";

import Link from "next/link";
import { Receipt, Search, ShoppingCart, Wallet } from "lucide-react";
import { openSearch } from "@/components/CommandPalette";

const tile =
  "flex flex-col items-center justify-center gap-1.5 rounded-md border border-rule-strong bg-paper px-2 py-3 text-center text-xs font-semibold text-ink shadow-sm transition hover:border-forest hover:bg-forest/5 sm:flex-row sm:gap-2 sm:py-3.5 sm:text-sm";

/** Large one-tap shortcuts for the most common jobs. */
export function QuickActions() {
  return (
    <div className="no-print mb-6 grid grid-cols-4 gap-2 sm:gap-3">
      <Link href="/sales/new" className={tile}>
        <Receipt size={20} className="text-forest" /> New Sale
      </Link>
      <Link href="/purchases/new" className={tile}>
        <ShoppingCart size={20} className="text-forest" /> New Purchase
      </Link>
      <Link href="/payments/new" className={tile}>
        <Wallet size={20} className="text-forest" /> Payment
      </Link>
      <button type="button" onClick={openSearch} className={tile}>
        <Search size={20} className="text-forest" /> Search
      </button>
    </div>
  );
}
