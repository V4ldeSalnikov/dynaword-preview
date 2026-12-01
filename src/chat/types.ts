export type Answer = {
  title: string; text: string; notes: string[]; rows: {label: string; value: number | null}[];
  unit: string; format: "chart" | "text"; sources: {label: string; url: string}[];
  generated?: boolean;
};

export const number = (n: number) => n.toLocaleString('en-GB', {maximumFractionDigits: 2});
