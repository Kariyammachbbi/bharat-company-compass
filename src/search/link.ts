/**
 * Reading the search and filters from a page link (?q=…&state=…&status=…).
 * Everything in a link is plain text, exactly as if it had been typed.
 */

/**
 * One raw value from the address. "100685" stays the text "100685" instead of
 * becoming a number. Text the app itself wrote in quotes is unwrapped again.
 */
export function linkValue(raw: string): string {
  try {
    const parsed: unknown = JSON.parse(raw);
    return typeof parsed === "string" ? parsed : raw;
  } catch {
    return raw;
  }
}

/** Every value in the address, read as text. A name given twice becomes a list. */
export function parseLinkSearch(address: string): Record<string, string | string[]> {
  const out: Record<string, string | string[]> = {};
  for (const [key, raw] of new URLSearchParams(address)) {
    const value = linkValue(raw);
    const previous = out[key];
    if (previous === undefined) out[key] = value;
    else if (Array.isArray(previous)) previous.push(value);
    else out[key] = [previous, value];
  }
  return out;
}

/** A usable piece of text from a link, or undefined for anything else (lists, objects, empty). */
export function linkText(value: unknown, maxLength: number): string | undefined {
  return typeof value === "string" && value !== "" ? value.slice(0, maxLength) : undefined;
}

/** A filter from a link counts only when the company list really has that value. */
export function knownFilter(value: string, options: readonly string[]): string {
  return options.includes(value) ? value : "";
}
