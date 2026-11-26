import { formatMoney } from "@/lib/format";

/** Signed balance (positive = they owe us, negative = we owe them). */
export function PartyBalanceHint({ balance, action }: { balance: number; action?: React.ReactNode }) {
  const settled = Math.abs(balance) < 0.005;
  return (
    <p className="mt-1.5 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-ink-soft">
      <span>
        Current balance:{" "}
        {settled ? (
          <span className="font-semibold text-ink">settled</span>
        ) : (
          <span className={`tabular font-semibold ${balance > 0 ? "text-forest" : "text-maroon"}`}>
            {formatMoney(Math.abs(balance))} {balance > 0 ? "receivable" : "payable"}
          </span>
        )}
      </span>
      {!settled && action}
    </p>
  );
}
