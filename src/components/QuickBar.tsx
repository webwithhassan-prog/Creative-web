"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { Plus, Search } from "lucide-react";
import { openSearch } from "@/components/CommandPalette";

const NEW_ITEMS = [
  { href: "/purchases/new", label: "Purchase" },
  { href: "/sales/new", label: "Sale" },
  { href: "/payments/new", label: "Payment" },
  { href: "/parties/new?type=SUPPLIER", label: "Supplier" },
  { href: "/parties/new?type=CUSTOMER", label: "Customer" },
  { href: "/products/new", label: "Product" },
];

function NewMenu({ compact }: { compact?: boolean }) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent) => {
      if (!ref.current?.contains(e.target as Node)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    document.addEventListener("mousedown", onDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onDown);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  return (
    <div ref={ref} className="relative">
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        aria-haspopup="menu"
        aria-expanded={open}
        aria-label="Create new"
        className={
          compact
            ? "flex h-10 w-10 items-center justify-center rounded-sm bg-gold text-forest-dark"
            : "flex h-9 w-full items-center justify-center gap-1.5 rounded-sm bg-gold px-3 text-sm font-semibold text-forest-dark transition hover:bg-gold-bright"
        }
      >
        <Plus size={compact ? 20 : 16} />
        {!compact && "New"}
      </button>
      {open && (
        <div
          role="menu"
          className={`absolute z-50 mt-1 w-44 overflow-hidden rounded-sm border border-rule-strong bg-paper py-1 shadow-lg ${
            compact ? "right-0" : "left-0"
          }`}
        >
          {NEW_ITEMS.map((item) => (
            <Link
              key={item.href}
              href={item.href}
              role="menuitem"
              onClick={() => setOpen(false)}
              className="block px-3 py-2.5 text-sm text-ink hover:bg-paper-alt"
            >
              New {item.label}
            </Link>
          ))}
        </div>
      )}
    </div>
  );
}

/** Search + New buttons in the desktop sidebar. */
export function SidebarQuickBar() {
  return (
    <div className="flex gap-2 border-b border-paper/10 px-4 py-3">
      <button
        type="button"
        onClick={openSearch}
        className="flex h-9 min-w-0 flex-1 items-center gap-2 rounded-sm bg-paper/10 px-2.5 text-left text-sm text-paper/70 transition hover:bg-paper/15 hover:text-paper"
      >
        <Search size={15} className="shrink-0" />
        <span className="flex-1 truncate">Search</span>
        <kbd className="hidden rounded-sm border border-paper/20 px-1 text-[10px] font-semibold md:inline">Ctrl K</kbd>
      </button>
      <div className="w-20 shrink-0">
        <NewMenu />
      </div>
    </div>
  );
}

/** Icon buttons for the mobile top bar. */
export function MobileQuickBar() {
  return (
    <div className="ml-auto flex items-center gap-1.5">
      <button
        type="button"
        onClick={openSearch}
        aria-label="Search"
        className="flex h-10 w-10 items-center justify-center rounded-sm hover:bg-paper/10"
      >
        <Search size={20} />
      </button>
      <NewMenu compact />
    </div>
  );
}
