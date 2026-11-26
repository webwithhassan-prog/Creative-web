/* eslint-disable @next/next/no-img-element -- logo is a stored data URL */
import type { InvoiceDoc } from "@/lib/invoiceDoc";

const cell = "border border-[#9aa0a6] px-2 py-1.5";
const head = "border border-[#9aa0a6] px-2 py-1.5 font-bold";

/** Printable sale invoice, laid out like a standard Pakistani trade invoice. */
export function InvoiceSheet({ doc }: { doc: InvoiceDoc }) {
  const band = doc.isReturn ? "bg-[#f1f2f4]" : "";
  return (
    <div className="invoice-sheet mx-auto w-full max-w-[820px] bg-white p-3 text-[11px] leading-snug text-[#2b2b33] shadow-sm sm:p-8 sm:text-[13px] print:max-w-none print:p-0 print:shadow-none">
      <h2 className="mb-3 text-center text-lg font-bold sm:text-2xl">{doc.title}</h2>

      <div className="flex items-center gap-3 border border-[#9aa0a6] p-3 sm:gap-5 sm:p-4">
        {doc.company.logo && (
          <img src={doc.company.logo} alt="" className="h-14 w-16 shrink-0 object-contain sm:h-20 sm:w-24" />
        )}
        <div className="min-w-0 flex-1">
          <p className="text-base font-bold sm:text-xl">{doc.company.name}</p>
          {doc.company.address && <p className="mt-0.5">{doc.company.address}</p>}
          <div className="mt-1 grid grid-cols-1 gap-x-6 gap-y-0.5 sm:grid-cols-[1fr_1.1fr]">
            {doc.company.phone && (
              <span>
                Phone: <b>{doc.company.phone}</b>
              </span>
            )}
            {doc.company.email && (
              <span className="break-all">
                Email: <b>{doc.company.email}</b>
              </span>
            )}
          </div>
          {doc.company.gstin && <p className="mt-0.5">GSTIN / NTN: {doc.company.gstin}</p>}
        </div>
      </div>

      <table className="mt-2 w-full border-collapse">
        <tbody>
          <tr>
            <td className={`${head} ${band} w-1/2`}>{doc.partyHeading}</td>
            <td className={`${head} ${band} w-1/2`}>{doc.detailsHeading}</td>
          </tr>
          <tr className="align-top">
            <td className={cell}>
              <p className="font-bold">{doc.billTo.name}</p>
              {doc.billTo.address && <p>{doc.billTo.address}</p>}
              {doc.billTo.phone && (
                <p className="mt-2">
                  Contact No: <b>{doc.billTo.phone}</b>
                </p>
              )}
              {doc.billTo.gstin && <p>GSTIN / NTN: {doc.billTo.gstin}</p>}
            </td>
            <td className={doc.original ? "border border-[#9aa0a6] p-0" : cell}>
              <div className={doc.original ? "grid h-full grid-cols-2" : ""}>
                <div className={doc.original ? "px-2 py-1.5" : ""}>
                  <p>
                    No: <span className="font-bold">{doc.invoiceNo}</span>
                  </p>
                  <p>
                    Date: <span className={`whitespace-nowrap ${doc.isReturn ? "font-bold" : ""}`}>{doc.date}</span>
                  </p>
                  {doc.extraDetails.map((d) => (
                    <p key={d.label}>
                      {d.label}: <b>{d.value}</b>
                    </p>
                  ))}
                </div>
                {doc.original && (
                  <div className="border-l border-[#9aa0a6] px-2 py-1.5">
                    <p>
                      Invoice No.: <span className="font-bold">{doc.original.invoiceNo}</span>
                    </p>
                    {doc.original.date && (
                      <p>
                        Invoice date: <span className="whitespace-nowrap font-bold">{doc.original.date}</span>
                      </p>
                    )}
                  </div>
                )}
              </div>
            </td>
          </tr>
        </tbody>
      </table>

      <table className="mt-2 w-full border-collapse">
        <thead>
          <tr>
            <th className={`${head} ${band} w-6 text-left`}>#</th>
            <th className={`${head} ${band} text-left`}>Item Name</th>
            <th className={`${head} ${band} text-right`}>Quantity</th>
            <th className={`${head} ${band} text-right`}>Unit</th>
            <th className={`${head} ${band} text-right`}>Price/ Unit (Rs)</th>
            <th className={`${head} ${band} text-right`}>Amount(Rs)</th>
          </tr>
        </thead>
        <tbody>
          {doc.items.map((item, i) => (
            <tr key={i}>
              <td className={cell}>{i + 1}</td>
              <td className={`${cell} font-semibold`}>{item.name}</td>
              <td className={`${cell} text-right tabular-nums`}>{item.qty}</td>
              <td className={`${cell} text-right`}>{item.unit}</td>
              <td className={`${cell} whitespace-nowrap text-right tabular-nums`}>{item.rate}</td>
              <td className={`${cell} whitespace-nowrap text-right tabular-nums`}>{item.amount}</td>
            </tr>
          ))}
          <tr className="font-bold">
            <td className={cell} />
            <td className={cell}>Total</td>
            <td className={`${cell} text-right tabular-nums`}>{doc.totalQty}</td>
            <td className={cell} />
            <td className={cell} />
            <td className={`${cell} whitespace-nowrap text-right tabular-nums`}>{doc.totalAmount}</td>
          </tr>
        </tbody>
      </table>

      <div className="flex border-x border-b border-[#9aa0a6]">
        <div className="min-w-0 flex-1 p-2">{doc.notes && <p className="text-[#555]">Notes: {doc.notes}</p>}</div>
        <div className="w-[58%] shrink-0 border-l border-[#9aa0a6] sm:w-[42%]">
          {doc.summary.map((row) => (
            <div key={row.label} className={`flex gap-2 border-b border-[#9aa0a6] px-2 py-1 ${row.bold ? "font-bold" : ""}`}>
              <span className="flex-1">{row.label}</span>
              <span>:</span>
              <span className="whitespace-nowrap text-right tabular-nums">{row.value}</span>
            </div>
          ))}
          <div className={`border-b border-[#9aa0a6] px-2 py-1 font-bold ${band}`}>{doc.wordsLabel}</div>
          <div className="border-b border-[#9aa0a6] px-2 py-1.5">{doc.amountInWords}</div>
          <div className="flex gap-2 px-2 py-1">
            <span className="flex-1">{doc.payment.label}</span>
            <span>:</span>
            <span className="whitespace-nowrap text-right tabular-nums">{doc.payment.value}</span>
          </div>
          <div className="flex gap-2 px-2 py-1">
            <span className="flex-1">Balance</span>
            <span>:</span>
            <span className="whitespace-nowrap text-right tabular-nums">{doc.payment.balance}</span>
          </div>
        </div>
      </div>

      {doc.terms && (
        <div className="mt-3 border border-[#9aa0a6]">
          <p className="border-b border-[#9aa0a6] px-2 py-1 font-bold">Terms And Conditions:</p>
          <p className="whitespace-pre-line px-2 py-1.5">{doc.terms}</p>
        </div>
      )}

      <div className={`flex ${doc.terms ? "" : "mt-2"}`}>
        <div className="flex-1" />
        <div className={`w-1/2 border-x border-b border-[#9aa0a6] ${doc.terms ? "" : "border-t"}`}>
          <p className={`border-b border-[#9aa0a6] px-2 py-1 font-bold ${band}`}>For {doc.company.name}:</p>
          <div className="flex flex-col items-center px-2 pb-2 pt-4">
            <div className="h-12 w-36 border border-[#c4c7cc]" />
            <p className="mt-1">Authorized Signatory</p>
          </div>
        </div>
      </div>
    </div>
  );
}
