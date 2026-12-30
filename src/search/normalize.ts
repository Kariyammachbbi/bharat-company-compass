export interface Token {
  text: string;
  start: number;
  end: number;
}

/** Legal-form words. "Pvt Ltd" and "Private Limited" are treated as the same thing. */
const LEGAL: Record<string, string> = {
  pvt: "private",
  private: "private",
  ltd: "limited",
  limited: "limited",
};

export const LEGAL_WORDS = Object.keys(LEGAL);

/** Lower-cased runs of letters and digits, with their position in the original text. */
export function tokenize(text: string): Token[] {
  const out: Token[] = [];
  const re = /[a-z0-9]+/g;
  const lower = text.toLowerCase();
  let m: RegExpExecArray | null;
  while ((m = re.exec(lower)) !== null) {
    out.push({ text: m[0], start: m.index, end: m.index + m[0].length });
  }
  return out;
}

export interface SplitName {
  /** The words that identify the company, without Private / Limited. */
  core: Token[];
  /** Canonical legal words found: "private" and/or "limited". */
  legal: string[];
}

export function splitName(text: string): SplitName {
  const core: Token[] = [];
  const legal: string[] = [];
  for (const token of tokenize(text)) {
    const canonical = LEGAL[token.text];
    if (canonical) legal.push(canonical);
    else core.push(token);
  }
  return { core, legal };
}

/** Whole name in one comparable form: "Abc Foods Pvt. Ltd" -> "abc foods private limited". */
export function canonicalName(text: string): string {
  return tokenize(text)
    .map((t) => LEGAL[t.text] ?? t.text)
    .join(" ");
}

/**
 * Like canonicalName, but words written inside brackets stay marked, so
 * "Abc (India) Limited" and "Abc India Limited" give different keys.
 */
export function bracketAwareName(text: string): string {
  const lower = text.toLowerCase();
  let depth = 0;
  let at = 0;
  return tokenize(text)
    .map((t) => {
      for (; at < t.start; at++) {
        const ch = lower[at];
        if (ch === "(" || ch === "[" || ch === "{") depth++;
        else if ((ch === ")" || ch === "]" || ch === "}") && depth > 0) depth--;
      }
      const word = LEGAL[t.text] ?? t.text;
      return depth > 0 ? `(${word})` : word;
    })
    .join(" ");
}
