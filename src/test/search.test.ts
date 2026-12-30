import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

import { parseCompanies, parseCsv } from "@/search/csv";
import { formatCapital, formatDate } from "@/search/format";
import { buildIndex, search } from "@/search/search";

const csv = readFileSync(path.resolve(__dirname, "../../public/data/companies.csv"), "utf8");
const companies = parseCompanies(csv);
const index = buildIndex(companies);

const names = (q: string) => search(index, q).results.map((r) => r.company.name);

describe("loading the file", () => {
  it("loads every row unchanged", () => {
    expect(companies).toHaveLength(600);
    expect(companies[0]).toEqual({
      companyNumber: "U63241UP2023PTC100000",
      name: "Chandika Textiles Private Limited",
      oldName: "",
      state: "Uttar Pradesh",
      incorporated: "2023-07-22",
      status: "Strike Off",
      paidUpCapitalInr: 14200000,
    });
  });

  it("reads quoted fields with commas and quotes", () => {
    expect(parseCsv('a,b\r\n"x, y","say ""hi"""\n')).toEqual([
      ["a", "b"],
      ["x, y", 'say "hi"'],
    ]);
  });

  it("rejects a file without the expected columns", () => {
    expect(() => parseCompanies("foo,bar\n1,2")).toThrow(/company_number/);
  });
});

describe("empty search", () => {
  it("lists every company A to Z", () => {
    const out = search(index, "   ");
    expect(out.mode).toBe("browse");
    expect(out.results).toHaveLength(600);
    const listed = out.results.map((r) => r.company.name);
    expect(listed).toEqual([...listed].sort((a, b) => a.localeCompare(b)));
  });
});

describe("spelling mistakes", () => {
  it('finds Udayan Healthcare for "udyan helthcare" and marks it as a close spelling', () => {
    const out = search(index, "udyan helthcare");
    expect(out.results.length).toBeGreaterThan(0);
    for (const r of out.results) {
      expect(r.tier).toBe("close");
      const matched = r.via === "old_name" ? r.company.oldName : r.company.name;
      expect(matched).toMatch(/^Udayan Healthcare/);
    }
    expect(out.results[0]?.via).toBe("name");
  });

  it("forgives two swapped letters", () => {
    expect(names("kaveriya tradnig")[0]).toMatch(/^Kaveriya Trading/);
  });

  it("does not forgive mistakes in very short words", () => {
    expect(names("agy")).toEqual([]);
    expect(names("inx")).toEqual([]);
  });
});

describe("joined and split words", () => {
  it('"lotus field" finds Lotusfield companies', () => {
    const found = names("lotus field");
    expect(found.length).toBeGreaterThan(0);
    expect(found[0]).toMatch(/^Lotusfield/);
  });

  it('"lotusfieldtrading" finds Lotusfield Trading', () => {
    expect(names("lotusfieldtrading")[0]).toMatch(/^Lotusfield Trading/);
  });

  it('"blue peak infra" finds Bluepeak Infra', () => {
    expect(names("blue peak infra")[0]).toMatch(/^Bluepeak Infra/);
  });
});

describe("Pvt Ltd and Private Limited", () => {
  it("gives the same companies for every way of writing the legal form", () => {
    const base = names("Kaveriya Trading Private Limited").sort();
    expect(base.length).toBeGreaterThan(0);
    expect(names("kaveriya trading pvt ltd").sort()).toEqual(base);
    expect(names("Kaveriya Trading Pvt. Ltd.").sort()).toEqual(base);
    expect(names("kaveriya trading").sort()).toEqual(base);
  });

  it("still finds the company while the legal form is half typed", () => {
    expect(names("kaveriya trading priv")[0]).toMatch(/^Kaveriya Trading/);
  });

  it("does not search on the legal form alone", () => {
    const out = search(index, "private limited");
    expect(out.mode).toBe("generic");
    expect(out.results).toEqual([]);
  });
});

describe("ranking", () => {
  it("puts exact names first, then partial, then close spellings", () => {
    const order = { exact: 0, partial: 1, close: 2 } as const;
    for (const q of ["kaveriya trading", "udayan", "udyan helthcare", "everline foods"]) {
      const tiers = search(index, q).results.map((r) => order[r.tier]);
      expect(tiers).toEqual([...tiers].sort((a, b) => a - b));
    }
    const out = search(index, "kaveriya trading");
    expect(out.results[0]?.tier).toBe("exact");
    expect(out.results[0]?.company.name).toBe("Kaveriya Trading Private Limited");
    expect(out.results.some((r) => r.tier === "partial")).toBe(true);
  });
});

describe("old names", () => {
  it("finds a company by its old name and says so", () => {
    const out = search(index, "Everline Foods Pvt Ltd");
    const hit = out.results.find((r) => r.company.companyNumber === "U91543WB1991PTC100411");
    expect(hit?.via).toBe("old_name");
    expect(hit?.tier).toBe("exact");
    expect(hit?.oldNameRanges.length).toBeGreaterThan(0);
  });

  it("lists a company now using the name before one that used to have it", () => {
    const out = search(index, "harbourly electricals");
    const exact = out.results.filter((r) => r.tier === "exact");
    const vias = exact.map((r) => r.via);
    expect(vias).toContain("name");
    expect(vias).toContain("old_name");
    expect(vias.lastIndexOf("name")).toBeLessThan(vias.indexOf("old_name"));
  });

  it("flags an old name that another company uses today, and shared names", () => {
    const manthan = index.byNumber.get("U16488TG1997PTC100685");
    expect(manthan?.oldNameUsedByCount).toBeGreaterThan(0);
    expect(manthan?.sameNameCount).toBe(4);
  });
});

describe("names that differ only by brackets", () => {
  const withBrackets = (name: string) => companies.filter((c) => c.name === name);

  it('still searches "(India)" and "India" as the same', () => {
    expect(names("tarangini chemicals (india)").sort()).toEqual(
      names("tarangini chemicals india").sort(),
    );
    expect(names("tarangini chemicals india")).toContain(
      "Tarangini Chemicals (India) Private Limited",
    );
  });

  it('counts them as "almost the same name", not as the same name', () => {
    for (const entry of index.entries) {
      const name = entry.company.name;
      const twins = companies.filter(
        (c) => c !== entry.company && c.name.replace(/[()]/g, "") === name.replace(/[()]/g, ""),
      );
      const identical = twins.filter((c) => c.name === name).length;
      expect(entry.sameNameCount).toBe(identical);
      expect(entry.almostSameNameCount).toBe(twins.length - identical);
    }
    expect(withBrackets("Tarangini Chemicals (India) Private Limited")).toHaveLength(2);
    const tarangini = index.byNumber.get("U63994GJ2001PTC120139");
    expect(tarangini?.sameNameCount).toBe(1);
    expect(index.entries.some((e) => e.almostSameNameCount > 0)).toBe(true);
  });
});

describe("company numbers", () => {
  it("finds the full number, in any case and with spaces", () => {
    for (const q of ["U16488TG1997PTC100685", " u16488tg1997ptc100685 ", "U16488 TG1997 PTC 100685"]) {
      const out = search(index, q);
      expect(out.mode).toBe("number");
      expect(out.numberIsExact).toBe(true);
      expect(out.results.map((r) => r.company.companyNumber)).toEqual(["U16488TG1997PTC100685"]);
    }
  });

  it("finds the last six digits", () => {
    const out = search(index, "100685");
    expect(out.numberIsExact).toBe(true);
    expect(out.results.map((r) => r.company.companyNumber)).toEqual(["U16488TG1997PTC100685"]);
  });

  it("says a near number is not exact", () => {
    for (const q of ["100686", "U16488TG1997PTC100686", "10068"]) {
      const out = search(index, q);
      expect(out.mode).toBe("number");
      expect(out.numberIsExact).toBe(false);
      expect(out.results.map((r) => r.company.companyNumber)).toContain("U16488TG1997PTC100685");
      expect(out.results.every((r) => r.tier === "close")).toBe(true);
    }
  });

  it("returns nothing for a number that is nowhere near", () => {
    expect(search(index, "999999").results).toEqual([]);
    expect(search(index, "12").results).toEqual([]);
  });
});

describe("no match", () => {
  it.each(["zzzz", "tata", "reliance industries", "!!!", "💥💥", "x".repeat(5000)])(
    "returns nothing for %s",
    (q) => {
      expect(search(index, q).results).toEqual([]);
    },
  );
});

describe("filters", () => {
  it("narrows results and reports how many matches were hidden", () => {
    const all = search(index, "kaveriya trading");
    const filtered = search(index, "kaveriya trading", { state: "Maharashtra", status: "Strike Off" });
    expect(filtered.totalBeforeFilters).toBe(all.results.length);
    expect(filtered.results.length).toBeLessThan(all.results.length);
    for (const r of filtered.results) {
      expect(r.company.state).toBe("Maharashtra");
      expect(r.company.status).toBe("Strike Off");
    }
  });
});

describe("formatting", () => {
  it("shows capital in lakh or crore", () => {
    expect(formatCapital(14200000)).toBe("₹1.42 crore");
    expect(formatCapital(10000000)).toBe("₹1 crore");
    expect(formatCapital(800000)).toBe("₹8 lakh");
    expect(formatCapital(1550000)).toBe("₹15.5 lakh");
    expect(formatCapital(null)).toBe("Not available");
  });

  it("shows dates in words", () => {
    expect(formatDate("2023-07-22")).toBe("22 Jul 2023");
  });
});
