import { Info, TriangleAlert } from "lucide-react";

import { formatCapital, formatDate } from "@/search/format";
import type { IndexedCompany } from "@/search/search";
import type { SearchResult } from "@/search/types";

import { CopyButton } from "./CopyButton";
import { Highlight } from "./Highlight";
import { StatusLabel } from "./StatusLabel";

function matchNote(result: SearchResult): string | null {
  if (result.via === "number") {
    return result.tier === "exact" ? null : "Close number, not an exact match";
  }
  const where = result.via === "old_name" ? "old name" : "name";
  if (result.tier === "exact") return result.via === "old_name" ? "Matched on old name" : null;
  if (result.tier === "partial") {
    return result.via === "old_name" ? "Matched part of the old name" : null;
  }
  return `Close spelling of the ${where}`;
}

function Fact({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="min-w-0">
      <dt className="text-xs text-muted-foreground">{label}</dt>
      <dd className="mt-0.5 text-sm font-medium wrap-anywhere">{children}</dd>
    </div>
  );
}

export function CompanyCard({
  result,
  entry,
  showMatchNote,
}: {
  result: SearchResult;
  entry: IndexedCompany;
  showMatchNote: boolean;
}) {
  const { company } = result;
  const note = showMatchNote ? matchNote(result) : null;
  const others = entry.sameNameCount;
  const almost = entry.almostSameNameCount;

  return (
    <li>
      <article className="rounded-lg border bg-card p-4 sm:p-5">
        <div className="grid grid-cols-[minmax(0,1fr)_auto] items-start gap-x-3 gap-y-2">
          <h3 className="min-w-0 text-base font-semibold leading-snug wrap-anywhere sm:text-lg">
            <Highlight text={company.name} ranges={result.nameRanges} />
          </h3>
          <StatusLabel status={company.status} />
        </div>

        {company.oldName && (
          <p className="mt-1 text-sm text-muted-foreground wrap-anywhere">
            Old name:{" "}
            <span className="text-foreground">
              <Highlight text={company.oldName} ranges={result.oldNameRanges} />
            </span>
          </p>
        )}

        {note && (
          <p className="mt-2 inline-flex items-center gap-1.5 rounded-md bg-accent px-2 py-1 text-xs font-medium text-accent-foreground">
            <Info className="size-3.5 shrink-0" aria-hidden />
            {note}
          </p>
        )}

        <div className="mt-4 rounded-md bg-muted px-3 py-2.5">
          <p className="text-xs text-muted-foreground" id={`num-${company.companyNumber}`}>
            Company number
          </p>
          <div className="mt-1 grid grid-cols-[minmax(0,1fr)_auto] items-center gap-2">
            <p className="min-w-0 font-mono text-sm font-medium break-all sm:text-[0.95rem]">
              <Highlight text={company.companyNumber} ranges={result.numberRanges} />
            </p>
            <CopyButton value={company.companyNumber} label={`company number ${company.companyNumber}`} />
          </div>
        </div>

        <dl className="mt-4 grid grid-cols-2 gap-x-4 gap-y-3 sm:grid-cols-4">
          <Fact label="State">{company.state || "Not available"}</Fact>
          <Fact label="Incorporated">{formatDate(company.incorporated)}</Fact>
          <Fact label="Type">{entry.isPrivate ? "Private" : "Public"}</Fact>
          <Fact label="Paid-up capital">{formatCapital(company.paidUpCapitalInr)}</Fact>
        </dl>

        {(others > 0 || almost > 0 || entry.oldNameUsedByCount > 0) && (
          <ul className="mt-4 space-y-1.5 border-t pt-3 text-sm">
            {others > 0 && (
              <li className="flex gap-2">
                <TriangleAlert className="mt-0.5 size-4 shrink-0 text-primary" aria-hidden />
                <span>
                  <strong className="font-semibold">
                    {others} other {others === 1 ? "company has" : "companies have"} this same name.
                  </strong>{" "}
                  Check the company number, state and date.
                </span>
              </li>
            )}
            {almost > 0 && (
              <li className="flex gap-2">
                <TriangleAlert className="mt-0.5 size-4 shrink-0 text-primary" aria-hidden />
                <span>
                  <strong className="font-semibold">
                    {almost} other {almost === 1 ? "company has" : "companies have"} almost the
                    same name.
                  </strong>{" "}
                  Only the brackets differ. Check the company number, state and date.
                </span>
              </li>
            )}
            {entry.oldNameUsedByCount > 0 && (
              <li className="flex gap-2">
                <TriangleAlert className="mt-0.5 size-4 shrink-0 text-primary" aria-hidden />
                <span>
                  The old name is now used by{" "}
                  {entry.oldNameUsedByCount === 1
                    ? "another company"
                    : `${entry.oldNameUsedByCount} other companies`}
                  .
                </span>
              </li>
            )}
          </ul>
        )}
      </article>
    </li>
  );
}
