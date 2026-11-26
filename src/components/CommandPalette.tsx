"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import {
  BookOpen,
  Boxes,
  CornerDownLeft,
  FileText,
  LayoutDashboard,
  Plus,
  Receipt,
  Search,
  ShoppingCart,
  Users,
  Wallet,
  type LucideIcon,
} from "lucide-react";
import type { SearchResult } from "@/app/api/search/route";

export const OPEN_SEARCH_EVENT = "cdc:open-search";

type Item = { key: string; label: string; detail: string; href: string; icon: LucideIcon; group: string };

const ACTIONS: Item[] = [
  { key: "a-purchase", label: "New Purchase", detail: "Record goods bought", href: "/purchases/new", icon: Plus, group: "Actions" },
  { key: "a-sale", label: "New Sale", detail: "Record goods sold", href: "/sales/new", icon: Plus, group: "Actions" },
  { key: "a-payment", label: "Record Payment", detail: "Money paid or received", href: "/payments/new", icon: Wallet, group: "Actions" },
  { key: "a-supplier", label: "Add Supplier", detail: "New supplier account", href: "/parties/new?type=SUPPLIER", icon: Users, group: "Actions" },
  { key: "a-customer", label: "Add Customer", detail: "New customer account", href: "/parties/new?type=CUSTOMER", icon: Users, group: "Actions" },
  { key: "a-product", label: "Add Product", detail: "New inventory item", href: "/products/new", icon: Boxes, group: "Actions" },
  { key: "g-dashboard", label: "Dashboard", detail: "Overview", href: "/", icon: LayoutDashboard, group: "Go to" },
  { key: "g-daybook", label: "Day Book", detail: "Report", href: "/reports/day-book", icon: BookOpen, group: "Go to" },
  { key: "g-aging", label: "Aging Report", detail: "Report", href: "/reports/aging", icon: BookOpen, group: "Go to" },
  { key: "g-trial", label: "Trial Balance", detail: "Report", href: "/reports/trial-balance", icon: BookOpen, group: "Go to" },
  { key: "g-tax", label: "Tax Summary", detail: "Report", href: "/reports/tax-summary", icon: BookOpen, group: "Go to" },
];

const KIND_ICON: Record<SearchResult["kind"], LucideIcon> = {
  Supplier: Users,
  Customer: Users,
  Product: Boxes,
  Purchase: ShoppingCart,
  Sale: Receipt,
  Payment: Wallet,
};

export function openSearch() {
  window.dispatchEvent(new Event(OPEN_SEARCH_EVENT));
}

export function CommandPalette() {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [results, setResults] = useState<SearchResult[]>([]);
  const [loading, setLoading] = useState(false);
  const [active, setActive] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);
  const listRef = useRef<HTMLUListElement>(null);
  const returnFocus = useRef<HTMLElement | null>(null);

  const show = useCallback(() => {
    returnFocus.current = document.activeElement as HTMLElement | null;
    setOpen(true);
  }, []);

  const close = useCallback(() => {
    setOpen(false);
    setQuery("");
    setResults([]);
    setActive(0);
    returnFocus.current?.focus?.();
  }, []);

  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      const target = e.target as HTMLElement;
      const typing = target.isContentEditable || ["INPUT", "TEXTAREA", "SELECT"].includes(target.tagName);
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        show();
      } else if (e.key === "/" && !typing) {
        e.preventDefault();
        show();
      }
    }
    window.addEventListener("keydown", onKey);
    window.addEventListener(OPEN_SEARCH_EVENT, show);
    return () => {
      window.removeEventListener("keydown", onKey);
      window.removeEventListener(OPEN_SEARCH_EVENT, show);
    };
  }, [show]);

  useEffect(() => {
    if (open) requestAnimationFrame(() => inputRef.current?.focus());
  }, [open]);

  useEffect(() => {
    const q = query.trim();
    if (q.length < 2) return;
    const controller = new AbortController();
    const timer = setTimeout(async () => {
      setLoading(true);
      try {
        const res = await fetch(`/api/search?q=${encodeURIComponent(q)}`, { signal: controller.signal });
        if (res.ok) setResults((await res.json()).results);
      } catch {
        // aborted or offline — keep the previous results
      } finally {
        if (!controller.signal.aborted) setLoading(false);
      }
    }, 180);
    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [query]);

  const items: Item[] = useMemo(() => {
    const q = query.trim().toLowerCase();
    const actions = q ? ACTIONS.filter((a) => a.label.toLowerCase().includes(q)) : ACTIONS;
    const found =
      q.length >= 2
        ? results.map((r, i) => ({
            key: `r-${i}-${r.href}`,
            label: r.label,
            detail: r.detail,
            href: r.href,
            icon: KIND_ICON[r.kind] ?? FileText,
            group: r.kind === "Supplier" || r.kind === "Customer" ? "Accounts" : `${r.kind}s`,
          }))
        : [];
    return [...found, ...actions];
  }, [query, results]);

  useEffect(() => {
    listRef.current?.querySelector<HTMLElement>(`[data-index="${active}"]`)?.scrollIntoView({ block: "nearest" });
  }, [active]);

  function go(item: Item | undefined) {
    if (!item) return;
    close();
    router.push(item.href);
  }

  if (!open) return null;

  let lastGroup = "";
  return (
    <div className="no-print fixed inset-0 z-[60] flex items-start justify-center bg-black/50 p-3 pt-[8vh] sm:p-6 sm:pt-[12vh]" onMouseDown={close}>
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Search and quick actions"
        onMouseDown={(e) => e.stopPropagation()}
        className="flex max-h-[80vh] w-full max-w-xl flex-col overflow-hidden rounded-md border border-rule-strong bg-paper shadow-2xl"
      >
        <div className="flex items-center gap-3 border-b border-rule px-4">
          <Search size={18} className="shrink-0 text-ink-soft" aria-hidden="true" />
          <input
            ref={inputRef}
            autoFocus
            value={query}
            onChange={(e) => {
              setQuery(e.target.value);
              setActive(0);
              if (e.target.value.trim().length < 2) setResults([]);
            }}
            onKeyDown={(e) => {
              if (e.key === "ArrowDown") {
                e.preventDefault();
                setActive((i) => Math.min(i + 1, items.length - 1));
              } else if (e.key === "ArrowUp") {
                e.preventDefault();
                setActive((i) => Math.max(i - 1, 0));
              } else if (e.key === "Enter") {
                e.preventDefault();
                go(items[active]);
              } else if (e.key === "Escape") {
                e.preventDefault();
                close();
              } else if (e.key === "Tab") {
                e.preventDefault();
              }
            }}
            placeholder="Search accounts, invoices, products… or type an action"
            aria-label="Search"
            aria-controls="palette-results"
            aria-activedescendant={items[active] ? `palette-${items[active].key}` : undefined}
            className="h-14 min-w-0 flex-1 bg-transparent text-base text-ink outline-none placeholder:text-ink-soft"
          />
          {loading && <span className="text-xs text-ink-soft">Searching…</span>}
          <kbd className="hidden rounded-sm border border-rule-strong px-1.5 py-0.5 text-[10px] font-semibold text-ink-soft sm:inline">Esc</kbd>
        </div>

        <ul id="palette-results" ref={listRef} role="listbox" className="overflow-y-auto py-2">
          {query.trim().length >= 2 && loading && results.length === 0 && (
            <li className="px-4 py-3 text-sm text-ink-soft">Searching…</li>
          )}
          {query.trim().length >= 2 && !loading && results.length === 0 && (
            <li className="px-4 py-3 text-sm text-ink-soft">No accounts, invoices or products match “{query.trim()}”.</li>
          )}
          {items.map((item, index) => {
            const heading = item.group !== lastGroup ? item.group : null;
            lastGroup = item.group;
            const Icon = item.icon;
            return (
              <li key={item.key}>
                {heading && (
                  <p className="px-4 pb-1 pt-3 text-[10px] font-semibold uppercase tracking-wide text-ink-soft">{heading}</p>
                )}
                <button
                  type="button"
                  id={`palette-${item.key}`}
                  role="option"
                  aria-selected={index === active}
                  data-index={index}
                  onMouseMove={() => setActive(index)}
                  onClick={() => go(item)}
                  className={`flex w-full items-center gap-3 px-4 py-2.5 text-left ${index === active ? "bg-forest/10" : ""}`}
                >
                  <Icon size={16} className="shrink-0 text-forest" aria-hidden="true" />
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-sm font-medium text-ink">{item.label}</span>
                    <span className="block truncate text-xs text-ink-soft">{item.detail}</span>
                  </span>
                  {index === active && <CornerDownLeft size={14} className="shrink-0 text-ink-soft" aria-hidden="true" />}
                </button>
              </li>
            );
          })}
        </ul>

        <div className="hidden border-t border-rule px-4 py-2 text-[11px] text-ink-soft sm:block">
          ↑ ↓ to move · Enter to open · Ctrl K or / to open from anywhere
        </div>
      </div>
    </div>
  );
}
