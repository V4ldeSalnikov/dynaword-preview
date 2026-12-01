export const format = (n: number | undefined) =>
  new Intl.NumberFormat("en-GB").format(n || 0);
export const compact = (n: number | undefined) =>
  n === undefined
    ? "—"
    : new Intl.NumberFormat("en-US", {
        notation: "compact",
        maximumFractionDigits: 2,
      }).format(n);
export const percent = (n: number, total: number) =>
  total ? `${((100 * n) / total).toFixed(1)}%` : "0%";
export const label = (s: string) =>
  s === "__missing__"
    ? "Not annotated"
    : s === "contains_pii"
      ? "PII flagged"
      : s === "no_pii"
        ? "No PII flagged"
        : s.replaceAll("_", " ").replace(/^./, (c) => c.toUpperCase());
export const COLORS: Record<string, string> = {
  Other: "#bd3945",
  Legal: "#87536c",
  News: "#588f88",
  Books: "#c49a57",
  Conversation: "#a58780",
  "Social Media": "#cc8094",
  Web: "#849b64",
  Encyclopedic: "#a9593f",
  Speeches: "#a68cba",
  Medical: "#d49472",
  Readaloud: "#a8a35d",
  Dialect: "#92948f",
};
