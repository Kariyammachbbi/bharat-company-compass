import { createFileRoute } from "@tanstack/react-router";
import { RefreshCw, Search, X } from "lucide-react";
import { useDeferredValue, useEffect, useMemo, useRef, useState } from "react";

import { CompanyCard } from "@/components/company-search/CompanyCard";
import { Button } from "@/components/ui/button";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { useCompanies } from "@/hooks/use-companies";
import { knownFilter, linkText } from "@/search/link";
import { getEntry, search, type SearchIndex } from "@/search/search";

const DESCRIPTION =
  "Search a prototype register of made-up Indian companies by current name, old name or company number.";

interface PageSearch {
  q?: string | undefined;
  state?: string | undefined;
  status?: string | undefined;
}

const MAX_QUERY = 200;
const PAGE_SIZE = 20;
const ALL = "__all__";

const EXAMPLES = [
  { query: "udyan helthcare", hint: "spelling mistake" },
  { query: "lotus field", hint: "split word" },
  { query: "Everline Foods Pvt Ltd", hint: "old name" },
  { query: "100685", hint: "last six digits" },
];

export const Route = createFileRoute("/")({
  validateSearch: (search: Record<string, unknown>): PageSearch => {
    // Every key is always returned. A key left out would fall back to the raw
    // value from the address, which may not be text.
    return {
      q: linkText(search["q"], MAX_QUERY),
      state: linkText(search["state"], MAX_QUERY),
      status: linkText(search["status"], MAX_QUERY),
    };
  },
  head: () => ({
    meta: [
      { title: "Company Search: find a company by name or number" },
      { name: "description", content: DESCRIPTION },
      { property: "og:title", content: "Company Search: find a company by name or number" },
      { property: "og:description", content: DESCRIPTION },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: Index,
});

function Index() {
  const initial = Route.useSearch();
  const navigate = Route.useNavigate();
  const { index, isLoading, isError, retry, isRetrying } = useCompanies();

  const [query, setQuery] = useState(initial.q ?? "");
  const [state, setState] = useState(initial.state ?? "");
  const [status, setStatus] = useState(initial.status ?? "");
  const [visible, setVisible] = useState(PAGE_SIZE);
  const inputRef = useRef<HTMLInputElement>(null);
  const deferredQuery = useDeferredValue(query);

  // Keep the address shareable: the search and filters live in the URL.
  useEffect(() => {
    const next: PageSearch = {};
    const q = query.trim();
    if (q) next.q = q;
    if (state) next.state = state;
    if (status) next.status = status;
    void navigate({ to: ".", search: next, replace: true, resetScroll: false });
  }, [query, state, status, navigate]);

  useEffect(() => setVisible(PAGE_SIZE), [deferredQuery, state, status]);

  // A filter from a link that the company list does not have is ignored.
  useEffect(() => {
    if (!index) return;
    setState((value) => knownFilter(value, index.states));
    setStatus((value) => knownFilter(value, index.statuses));
  }, [index]);

  const hasFilters = state !== "" || status !== "";
  const clearFilters = () => {
    setState("");
    setStatus("");
  };
  const runExample = (value: string) => {
    setQuery(value);
    inputRef.current?.focus();
  };

  return (
    <div className="flex min-h-screen flex-col">
      <a
        href="#results"
        className="sr-only focus:not-sr-only focus:absolute focus:left-3 focus:top-3 focus:z-10 focus:rounded-md focus:bg-primary focus:px-3 focus:py-2 focus:text-primary-foreground"
      >
        Skip to results
      </a>

      <header className="border-b bg-card">
        <div className="mx-auto w-full max-w-3xl px-4 py-6 sm:px-6 sm:py-8">
          <h1 className="text-2xl font-semibold tracking-tight sm:text-3xl">Company Search</h1>
          <p className="mt-1 text-sm text-muted-foreground sm:text-base">
            Find a company by its name, an old name or its company number.
          </p>

          <form role="search" className="mt-5" onSubmit={(e) => e.preventDefault()}>
            <label htmlFor="company-search" className="text-sm font-medium">
              Company name, old name or company number
            </label>
            <div className="relative mt-1.5">
              <Search
                className="pointer-events-none absolute left-3 top-1/2 size-5 -translate-y-1/2 text-muted-foreground"
                aria-hidden
              />
              <input
                ref={inputRef}
                id="company-search"
                type="search"
                inputMode="search"
                enterKeyHint="search"
                autoComplete="off"
                autoCorrect="off"
                autoCapitalize="off"
                spellCheck={false}
                maxLength={MAX_QUERY}
                value={query}
                onChange={(e) => setQuery(e.target.value.slice(0, MAX_QUERY))}
                placeholder="e.g. Udayan Healthcare or 100685"
                className="h-12 w-full min-w-0 rounded-md border border-input bg-background pl-10 pr-11 text-base outline-hidden placeholder:text-muted-foreground focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/30 [&::-webkit-search-cancel-button]:hidden"
              />
              {query !== "" && (
                <button
                  type="button"
                  aria-label="Clear search"
                  onClick={() => {
                    setQuery("");
                    inputRef.current?.focus();
                  }}
                  className="absolute right-1.5 top-1/2 flex size-9 -translate-y-1/2 items-center justify-center rounded-md text-muted-foreground outline-hidden hover:bg-muted hover:text-foreground focus-visible:ring-3 focus-visible:ring-ring/40"
                >
                  <X className="size-5" aria-hidden />
                </button>
              )}
            </div>
          </form>

          <div className="mt-4 grid grid-cols-2 items-end gap-3 sm:grid-cols-[1fr_1fr_auto]">
            <FilterSelect
              id="filter-state"
              label="State"
              allLabel="All states"
              value={state}
              options={index?.states ?? []}
              onChange={setState}
            />
            <FilterSelect
              id="filter-status"
              label="Status"
              allLabel="All statuses"
              value={status}
              options={index?.statuses ?? []}
              onChange={setStatus}
            />
            {hasFilters && (
              <Button
                type="button"
                variant="outline"
                className="col-span-2 h-10 sm:col-span-1"
                onClick={clearFilters}
              >
                <X aria-hidden />
                Remove filters
              </Button>
            )}
          </div>
        </div>
      </header>

      <main id="results" tabIndex={-1} className="mx-auto w-full max-w-3xl flex-1 px-4 py-6 outline-hidden sm:px-6">
        {isError ? (
          <div role="alert" className="rounded-lg border bg-card p-6 text-center">
            <h2 className="text-lg font-semibold">The company list didn't load</h2>
            <p className="mt-1 text-sm text-muted-foreground">
              Check your internet connection, then try again.
            </p>
            <Button className="mt-4" onClick={() => void retry()} disabled={isRetrying}>
              <RefreshCw className={isRetrying ? "animate-spin" : ""} aria-hidden />
              {isRetrying ? "Trying again…" : "Try again"}
            </Button>
          </div>
        ) : isLoading || !index ? (
          <div role="status" aria-live="polite">
            <p className="text-sm text-muted-foreground">Loading companies…</p>
            <div className="mt-4 space-y-3" aria-hidden>
              {[0, 1, 2].map((i) => (
                <div key={i} className="h-40 animate-pulse rounded-lg border bg-muted" />
              ))}
            </div>
          </div>
        ) : (
          <Results
            index={index}
            query={deferredQuery}
            state={state}
            status={status}
            visible={visible}
            onShowMore={() => setVisible((v) => v + PAGE_SIZE)}
            onClearFilters={clearFilters}
            onClearSearch={() => runExample("")}
            onExample={runExample}
          />
        )}
      </main>

      <footer className="border-t">
        <p className="mx-auto w-full max-w-3xl px-4 py-5 text-sm text-muted-foreground sm:px-6">
          This is a prototype. Every company shown here is made up; do not rely on it for real
          decisions.
        </p>
      </footer>
    </div>
  );
}

function FilterSelect(props: {
  id: string;
  label: string;
  allLabel: string;
  value: string;
  options: string[];
  onChange: (value: string) => void;
}) {
  // Keep a filter from the address visible even if the file has no such value.
  const options =
    props.value && !props.options.includes(props.value)
      ? [...props.options, props.value]
      : props.options;
  return (
    <div className="min-w-0">
      <label htmlFor={props.id} className="text-sm font-medium">
        {props.label}
      </label>
      <Select
        value={props.value || ALL}
        onValueChange={(v) => props.onChange(v === ALL ? "" : v)}
      >
        <SelectTrigger id={props.id} className="mt-1.5 h-10 w-full min-w-0 border-input bg-background">
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          <SelectItem value={ALL}>{props.allLabel}</SelectItem>
          {options.map((option) => (
            <SelectItem key={option} value={option}>
              {option}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    </div>
  );
}

function Results(props: {
  index: SearchIndex;
  query: string;
  state: string;
  status: string;
  visible: number;
  onShowMore: () => void;
  onClearFilters: () => void;
  onClearSearch: () => void;
  onExample: (query: string) => void;
}) {
  const { index, query, state, status, visible } = props;
  const outcome = useMemo(
    () => search(index, query, { state, status }),
    [index, query, state, status],
  );
  const { results, mode } = outcome;
  const hidden = outcome.totalBeforeFilters - results.length;
  const shown = results.slice(0, visible);
  const browsing = mode === "browse";
  const typed = query.trim();
  const shortQuery = typed.length > 60 ? `${typed.slice(0, 60)}…` : typed;
  const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;

  const removeFilters = (
    <Button type="button" variant="outline" size="sm" onClick={props.onClearFilters}>
      Remove filters
    </Button>
  );

  return (
    <>
      {browsing && (
        <section aria-labelledby="examples-heading" className="mb-6">
          <h2 id="examples-heading" className="text-sm font-medium">
            Try an example
          </h2>
          <ul className="mt-2 flex flex-wrap gap-2">
            {EXAMPLES.map((example) => (
              <li key={example.query} className="min-w-0">
                <button
                  type="button"
                  onClick={() => props.onExample(example.query)}
                  className="max-w-full rounded-full border border-input bg-card px-3 py-1.5 text-left text-sm outline-hidden hover:border-primary hover:bg-accent focus-visible:ring-3 focus-visible:ring-ring/40"
                >
                  <span className="font-medium text-primary">{example.query}</span>
                  <span className="text-muted-foreground"> · {example.hint}</span>
                </button>
              </li>
            ))}
          </ul>
        </section>
      )}

      <div className="mb-3 min-w-0">
        <h2 className="text-lg font-semibold wrap-anywhere" aria-live="polite" aria-atomic="true">
          {browsing
            ? results.length === 0
              ? "No companies with these filters"
              : `All companies, A to Z (${results.length})`
            : results.length === 0
              ? `No matches for “${shortQuery}”`
              : `${plural(results.length, "match", "matches")} for “${shortQuery}”`}
        </h2>
        {!browsing && results.length > 1 && (
          <p className="mt-0.5 text-sm text-muted-foreground">
            {mode === "number"
              ? "Closest numbers first."
              : "Exact names first, then partial matches, then close spellings."}
          </p>
        )}
      </div>

      {mode === "number" && !outcome.numberIsExact && results.length > 0 && (
        <p role="status" className="mb-4 rounded-lg border-2 border-foreground bg-card p-4 text-sm">
          <strong className="font-semibold">No company has exactly this number.</strong>{" "}
          {plural(results.length, "number below is", "numbers below are")} close but not an exact
          match. Check every character before using {results.length === 1 ? "it" : "one"}.
        </p>
      )}

      {results.length > 0 && hidden > 0 && (
        <div className="mb-4 flex flex-wrap items-center gap-x-3 gap-y-2 rounded-lg bg-muted p-3 text-sm">
          <p className="min-w-0">
            {plural(hidden, "more match is", "more matches are")} hidden by your filters.
          </p>
          {removeFilters}
        </div>
      )}

      {results.length === 0 && (
        <div className="rounded-lg border bg-card p-5 sm:p-6">
          {hidden > 0 ? (
            <>
              <p className="font-medium">
                {browsing
                  ? `${plural(hidden, "company is", "companies are")} hidden by your filters.`
                  : `${plural(hidden, "match is", "matches are")} hidden by your filters.`}
              </p>
              <div className="mt-3">{removeFilters}</div>
            </>
          ) : (
            <>
              <p className="font-medium">
                {mode === "generic"
                  ? "“Private Limited” on its own fits almost every company. Add a word from the company's name."
                  : "Nothing in this list matches. Things to try:"}
              </p>
              {mode !== "generic" && (
                <ul className="mt-2 list-disc space-y-1 pl-5 text-sm text-muted-foreground">
                  <li>Check the spelling, or type just one distinctive word from the name.</li>
                  <li>Search for an older name the company may have used.</li>
                  <li>
                    Enter the full 21-character company number, or only its last six digits.
                  </li>
                </ul>
              )}
              <Button type="button" variant="outline" className="mt-4" onClick={props.onClearSearch}>
                Clear search and see all companies
              </Button>
            </>
          )}
        </div>
      )}

      {shown.length > 0 && (
        <ol className="space-y-3">
          {shown.map((result) => {
            const entry = getEntry(index, result.company.companyNumber);
            if (!entry) return null;
            return (
              <CompanyCard
                key={result.company.companyNumber}
                result={result}
                entry={entry}
                showMatchNote={!browsing}
              />
            );
          })}
        </ol>
      )}

      {results.length > 0 && (
        <div className="mt-5 flex flex-col items-center gap-2">
          <p className="text-sm text-muted-foreground" aria-live="polite">
            Showing {shown.length} of {results.length}
          </p>
          {results.length > shown.length && (
            <Button type="button" onClick={props.onShowMore}>
              Show more
            </Button>
          )}
        </div>
      )}
    </>
  );
}
