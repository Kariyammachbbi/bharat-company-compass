import { editDistance } from "./distance";
import {
  LEGAL_WORDS,
  bracketAwareName,
  canonicalName,
  splitName,
  type Token,
} from "./normalize";
import type { Company, Filters, Range, SearchOutcome, SearchResult, Tier } from "./types";

/* ------------------------------------------------------------------ index */

interface Candidate {
  text: string;
  start: number;
  end: number;
  /** Two neighbouring words glued together, e.g. "lotusfield" + "electricals". */
  joined: boolean;
  /** Indexes of the name words this candidate covers. */
  words: number[];
}

interface FieldIndex {
  wordCount: number;
  candidates: Candidate[];
}

export interface IndexedCompany {
  company: Company;
  name: FieldIndex;
  oldName: FieldIndex;
  isPrivate: boolean;
  lastSix: string;
  /** Other companies whose current name is the same, brackets included. */
  sameNameCount: number;
  /** Other companies whose current name differs only by brackets, e.g. "(India)" and "India". */
  almostSameNameCount: number;
  /** Other companies currently using this company's old name. */
  oldNameUsedByCount: number;
}

export interface SearchIndex {
  entries: IndexedCompany[];
  /** Same entries, A to Z. */
  alphabetical: IndexedCompany[];
  byNumber: Map<string, IndexedCompany>;
  states: string[];
  statuses: string[];
}

function indexField(text: string): FieldIndex {
  const core: Token[] = splitName(text).core;
  const candidates: Candidate[] = core.map((t, i) => ({ ...t, joined: false, words: [i] }));
  for (let i = 0; i + 1 < core.length; i++) {
    const a = core[i];
    const b = core[i + 1];
    if (!a || !b) continue;
    candidates.push({
      text: a.text + b.text,
      start: a.start,
      end: b.end,
      joined: true,
      words: [i, i + 1],
    });
  }
  return { wordCount: core.length, candidates };
}

export function isPrivateCompany(company: Company): boolean {
  const code = company.companyNumber.slice(12, 15).toUpperCase();
  if (code === "PTC") return true;
  if (code === "PLC") return false;
  return splitName(company.name).legal.includes("private");
}

export function buildIndex(companies: Company[]): SearchIndex {
  const nameCounts = new Map<string, number>();
  for (const c of companies) {
    const key = canonicalName(c.name);
    nameCounts.set(key, (nameCounts.get(key) ?? 0) + 1);
  }
  const strictCounts = new Map<string, number>();
  for (const c of companies) {
    const key = bracketAwareName(c.name);
    strictCounts.set(key, (strictCounts.get(key) ?? 0) + 1);
  }

  const entries: IndexedCompany[] = companies.map((company) => {
    const nameKey = canonicalName(company.name);
    const oldKey = company.oldName ? canonicalName(company.oldName) : "";
    const sameIgnoringBrackets = (nameCounts.get(nameKey) ?? 1) - 1;
    const sameName = (strictCounts.get(bracketAwareName(company.name)) ?? 1) - 1;
    const usedBy = oldKey ? (nameCounts.get(oldKey) ?? 0) - (oldKey === nameKey ? 1 : 0) : 0;
    return {
      company,
      name: indexField(company.name),
      oldName: indexField(company.oldName),
      isPrivate: isPrivateCompany(company),
      lastSix: company.companyNumber.slice(-6),
      sameNameCount: sameName,
      almostSameNameCount: sameIgnoringBrackets - sameName,
      oldNameUsedByCount: usedBy,
    };
  });

  const alphabetical = [...entries].sort(byNameThenNumber);
  const byNumber = new Map(entries.map((e) => [e.company.companyNumber.toUpperCase(), e]));
  const unique = (values: string[]) =>
    [...new Set(values.filter(Boolean))].sort((a, b) => a.localeCompare(b));

  return {
    entries,
    alphabetical,
    byNumber,
    states: unique(companies.map((c) => c.state)),
    statuses: unique(companies.map((c) => c.status)),
  };
}

function byNameThenNumber(a: IndexedCompany, b: IndexedCompany): number {
  return (
    a.company.name.localeCompare(b.company.name) ||
    a.company.companyNumber.localeCompare(b.company.companyNumber)
  );
}

/* ----------------------------------------------------------- name search */

/** How many typos a word of this length may contain. Short words must be right. */
export function allowedEdits(length: number): number {
  if (length < 4) return 0;
  if (length < 8) return 1;
  return 2;
}

/** 0 = whole word, 1 = start of a word, 2 = close spelling. */
type Quality = 0 | 1 | 2;

interface WordMatch {
  quality: Quality;
  edits: number;
  range: Range;
  words: number[];
}

function matchWord(q: string, candidates: Candidate[]): WordMatch | null {
  let best: WordMatch | null = null;
  const consider = (m: WordMatch) => {
    if (!best || m.quality < best.quality || (m.quality === best.quality && m.edits < best.edits)) {
      best = m;
    }
  };
  const max = allowedEdits(q.length);

  for (const c of candidates) {
    if (c.text === q) {
      consider({ quality: 0, edits: 0, range: [c.start, c.end], words: c.words });
      continue;
    }
    if (!c.joined && c.text.startsWith(q)) {
      consider({ quality: 1, edits: 0, range: [c.start, c.start + q.length], words: c.words });
      continue;
    }
    if (max === 0) continue;
    const d = editDistance(q, c.text, max);
    if (d <= max) {
      consider({ quality: 2, edits: d, range: [c.start, c.end], words: c.words });
      continue;
    }
    // A typo in a word that is still being typed: "helthc" -> "healthc(are)".
    if (!c.joined && q.length >= 5) {
      for (let len = q.length - 1; len <= q.length + 1; len++) {
        if (len >= c.text.length) break;
        if (editDistance(q, c.text.slice(0, len), 1) <= 1) {
          consider({ quality: 2, edits: 2, range: [c.start, c.end], words: c.words });
          break;
        }
      }
    }
  }
  return best;
}

interface FieldMatch {
  tier: Tier;
  edits: number;
  /** Share of the name's words that the query accounts for. */
  coverage: number;
  ranges: Range[];
}

const TIER_RANK: Record<Tier, number> = { exact: 0, partial: 1, close: 2 };

function betterField(a: FieldMatch, b: FieldMatch | null): boolean {
  if (!b) return true;
  if (a.tier !== b.tier) return TIER_RANK[a.tier] < TIER_RANK[b.tier];
  if (a.edits !== b.edits) return a.edits < b.edits;
  return a.coverage > b.coverage;
}

/** The query as typed, plus versions with two neighbouring words glued together. */
function queryVariants(words: string[]): string[][] {
  const variants = [words];
  for (let i = 0; i + 1 < words.length; i++) {
    variants.push([
      ...words.slice(0, i),
      (words[i] ?? "") + (words[i + 1] ?? ""),
      ...words.slice(i + 2),
    ]);
  }
  return variants;
}

function matchField(variants: string[][], field: FieldIndex): FieldMatch | null {
  if (field.wordCount === 0) return null;
  let best: FieldMatch | null = null;

  for (const words of variants) {
    let quality: Quality = 0;
    let edits = 0;
    const covered = new Set<number>();
    const ranges: Range[] = [];
    let ok = true;
    for (const word of words) {
      const m = matchWord(word, field.candidates);
      if (!m) {
        ok = false;
        break;
      }
      if (m.quality > quality) quality = m.quality;
      edits += m.edits;
      m.words.forEach((w) => covered.add(w));
      ranges.push(m.range);
    }
    if (!ok) continue;

    const coverage = covered.size / field.wordCount;
    const tier: Tier =
      quality === 2 ? "close" : quality === 0 && coverage === 1 ? "exact" : "partial";
    const candidate: FieldMatch = { tier, edits, coverage, ranges: mergeRanges(ranges) };
    if (betterField(candidate, best)) best = candidate;
  }
  return best;
}

export function mergeRanges(ranges: Range[]): Range[] {
  const sorted = [...ranges].sort((a, b) => a[0] - b[0]);
  const out: [number, number][] = [];
  for (const [start, end] of sorted) {
    const last = out[out.length - 1];
    if (last && start <= last[1]) last[1] = Math.max(last[1], end);
    else out.push([start, end]);
  }
  return out;
}

const MAX_QUERY_WORDS = 12;

interface Scored {
  result: SearchResult;
  entry: IndexedCompany;
  edits: number;
  coverage: number;
  formAgrees: boolean;
}

function searchNames(index: SearchIndex, words: string[], wantsPrivate: boolean): Scored[] {
  const variants = queryVariants(words);
  const scored: Scored[] = [];

  for (const entry of index.entries) {
    const current = matchField(variants, entry.name);
    const former = matchField(variants, entry.oldName);
    // The current name wins unless the old name is a clearly better match.
    const useOld =
      former !== null &&
      (current === null || TIER_RANK[former.tier] < TIER_RANK[current.tier]);
    const chosen = useOld ? former : current;
    if (!chosen) continue;

    scored.push({
      entry,
      edits: chosen.edits,
      coverage: chosen.coverage,
      formAgrees: !wantsPrivate || entry.isPrivate,
      result: {
        company: entry.company,
        tier: chosen.tier,
        via: useOld ? "old_name" : "name",
        nameRanges: current && !useOld ? current.ranges : [],
        oldNameRanges: former && (useOld || former.tier === chosen.tier) ? former.ranges : [],
        numberRanges: [],
      },
    });
  }

  return scored.sort(
    (a, b) =>
      TIER_RANK[a.result.tier] - TIER_RANK[b.result.tier] ||
      Number(a.result.via === "old_name") - Number(b.result.via === "old_name") ||
      a.edits - b.edits ||
      b.coverage - a.coverage ||
      Number(b.formAgrees) - Number(a.formAgrees) ||
      byNameThenNumber(a.entry, b.entry),
  );
}

/* --------------------------------------------------------- number search */

const NUMBER_LENGTH = 21;
const SHORT_LENGTH = 6;

/** Text with a digit and nothing but letters and digits is treated as a company number. */
export function asCompanyNumber(query: string): string | null {
  const compact = query.toUpperCase().replace(/[\s\-_./]/g, "");
  if (!/^[A-Z0-9]+$/.test(compact) || !/\d/.test(compact)) return null;
  return compact;
}

function numberResult(entry: IndexedCompany, exact: boolean, ranges: Range[]): SearchResult {
  return {
    company: entry.company,
    tier: exact ? "exact" : "close",
    via: "number",
    nameRanges: [],
    oldNameRanges: [],
    numberRanges: ranges,
  };
}

function searchNumbers(
  index: SearchIndex,
  compact: string,
): { results: SearchResult[]; exact: boolean } {
  const digitsOnly = /^\d+$/.test(compact);
  const full = (e: IndexedCompany) => e.company.companyNumber.toUpperCase();
  const tail: Range = [NUMBER_LENGTH - SHORT_LENGTH, NUMBER_LENGTH];

  // 1. Exact: the full number, or exactly its last six digits.
  if (compact.length === NUMBER_LENGTH) {
    const hit = index.byNumber.get(compact);
    if (hit) return { exact: true, results: [numberResult(hit, true, [[0, NUMBER_LENGTH]])] };
  }
  if (digitsOnly && compact.length === SHORT_LENGTH) {
    const hits = index.entries.filter((e) => e.lastSix === compact);
    if (hits.length > 0) {
      return { exact: true, results: hits.map((e) => numberResult(e, true, [tail])) };
    }
  }

  // 2. Close, never exact: one slip in the last six digits, a couple of slips in
  //    the full number, or a long piece of a full number.
  const close: { entry: IndexedCompany; distance: number; ranges: Range[] }[] = [];
  for (const entry of index.entries) {
    if (digitsOnly) {
      if (Math.abs(compact.length - SHORT_LENGTH) > 1) continue;
      const d = editDistance(compact, entry.lastSix, 1);
      if (d <= 1) close.push({ entry, distance: d, ranges: [] });
      continue;
    }
    if (compact.length < 7) continue;
    const number = full(entry);
    const at = number.indexOf(compact);
    if (at !== -1) {
      close.push({ entry, distance: 0, ranges: [[at, at + compact.length]] });
    } else if (Math.abs(compact.length - NUMBER_LENGTH) <= 2) {
      const d = editDistance(compact, number, 2);
      if (d <= 2) close.push({ entry, distance: d, ranges: [] });
    }
  }
  close.sort((a, b) => a.distance - b.distance || byNameThenNumber(a.entry, b.entry));
  return { exact: false, results: close.map((c) => numberResult(c.entry, false, c.ranges)) };
}

/* ------------------------------------------------------------ public API */

function passes(company: Company, filters: Filters): boolean {
  if (filters.state && company.state !== filters.state) return false;
  if (filters.status && company.status !== filters.status) return false;
  return true;
}

export function search(index: SearchIndex, rawQuery: string, filters: Filters = {}): SearchOutcome {
  const query = rawQuery.trim();
  const finish = (
    mode: SearchOutcome["mode"],
    all: SearchResult[],
    numberIsExact = false,
  ): SearchOutcome => ({
    mode,
    results: all.filter((r) => passes(r.company, filters)),
    totalBeforeFilters: all.length,
    numberIsExact,
  });

  if (query === "") {
    return finish(
      "browse",
      index.alphabetical.map((e) => ({
        company: e.company,
        tier: "exact" as const,
        via: "name" as const,
        nameRanges: [],
        oldNameRanges: [],
        numberRanges: [],
      })),
    );
  }

  const compact = asCompanyNumber(query);
  if (compact !== null) {
    const { results, exact } = searchNumbers(index, compact);
    return finish("number", results, exact);
  }

  const { core, legal } = splitName(query);
  if (core.length === 0) return finish(legal.length > 0 ? "generic" : "name", []);

  const words = core.slice(0, MAX_QUERY_WORDS).map((t) => t.text);
  const wantsPrivate = legal.includes("private");
  let scored = searchNames(index, words, wantsPrivate);

  // "udayan healthcare pri" – the last word is "Private" or "Limited" half typed.
  const last = words[words.length - 1] ?? "";
  if (
    scored.length === 0 &&
    words.length > 1 &&
    LEGAL_WORDS.some((w) => w.startsWith(last))
  ) {
    scored = searchNames(index, words.slice(0, -1), wantsPrivate);
  }
  return finish(
    "name",
    scored.map((s) => s.result),
  );
}

export function getEntry(index: SearchIndex, companyNumber: string): IndexedCompany | undefined {
  return index.byNumber.get(companyNumber.toUpperCase());
}
