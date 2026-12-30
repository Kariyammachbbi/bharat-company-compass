export interface Company {
  companyNumber: string;
  name: string;
  /** Empty string when the company never changed its name. */
  oldName: string;
  state: string;
  /** ISO date exactly as in the CSV (YYYY-MM-DD). */
  incorporated: string;
  status: string;
  /** null when the CSV value is missing or not a number. */
  paidUpCapitalInr: number | null;
}

/** Character range [start, end) inside the original text. */
export type Range = readonly [number, number];

export type Tier = "exact" | "partial" | "close";

export interface SearchResult {
  company: Company;
  tier: Tier;
  /** Which field produced the match. */
  via: "name" | "old_name" | "number";
  nameRanges: Range[];
  oldNameRanges: Range[];
  numberRanges: Range[];
}

export interface Filters {
  state?: string | undefined;
  status?: string | undefined;
}

export type SearchMode =
  /** Empty query: every company, A to Z. */
  | "browse"
  | "name"
  | "number"
  /** Only words like "Private Limited" were typed. */
  | "generic";

export interface SearchOutcome {
  mode: SearchMode;
  results: SearchResult[];
  /** Matches before the state and status filters were applied. */
  totalBeforeFilters: number;
  /** In number mode: false when no company has exactly this number. */
  numberIsExact: boolean;
}
