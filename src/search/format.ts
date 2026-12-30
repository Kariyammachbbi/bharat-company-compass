const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

/** "2023-07-22" -> "22 Jul 2023". Anything else is shown as it is in the file. */
export function formatDate(iso: string): string {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso);
  if (!m) return iso || "Not available";
  const month = MONTHS[Number(m[2]) - 1];
  if (!month) return iso;
  return `${Number(m[3])} ${month} ${m[1]}`;
}

function trim(value: number): string {
  return value.toFixed(2).replace(/\.?0+$/, "");
}

/** Rupees in the Indian units: 14200000 -> "₹1.42 crore", 800000 -> "₹8 lakh". */
export function formatCapital(inr: number | null): string {
  if (inr === null) return "Not available";
  if (inr >= 1e7) return `₹${trim(inr / 1e7)} crore`;
  if (inr >= 1e5) return `₹${trim(inr / 1e5)} lakh`;
  return `₹${inr.toLocaleString("en-IN")}`;
}
