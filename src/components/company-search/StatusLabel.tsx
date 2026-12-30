import { cn } from "@/lib/utils";

// One accent colour only: "Active" uses it, the other statuses differ by fill and border.
const STYLES: Record<string, string> = {
  Active: "bg-accent text-accent-foreground border-primary/40",
  "Strike Off": "bg-foreground text-background border-foreground",
  "Under Liquidation": "bg-card text-foreground border-foreground border-dashed",
  Amalgamated: "bg-muted text-foreground border-input",
};

export function StatusLabel({ status }: { status: string }) {
  return (
    <span
      className={cn(
        "inline-flex shrink-0 items-center rounded-full border px-2.5 py-0.5 text-xs font-medium whitespace-nowrap",
        STYLES[status] ?? "bg-muted text-foreground border-input",
      )}
    >
      <span className="sr-only">Status: </span>
      {status || "Unknown"}
    </span>
  );
}
