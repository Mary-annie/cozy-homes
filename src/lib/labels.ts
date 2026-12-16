import type { BadgeTone } from "@/components/ui";
import type { BookingStatus, ItemCondition } from "./types";
import type { ExpenseStatus } from "./metrics";

export const bookingStatusMeta: Record<BookingStatus, { label: string; tone: BadgeTone }> = {
  pending: { label: "Pending", tone: "amber" },
  confirmed: { label: "Confirmed", tone: "blue" },
  "checked-in": { label: "Checked in", tone: "green" },
  "checked-out": { label: "Checked out", tone: "gray" },
  cancelled: { label: "Cancelled", tone: "red" },
};

export const expenseStatusMeta: Record<ExpenseStatus, { label: string; tone: BadgeTone }> = {
  paid: { label: "Paid", tone: "green" },
  overdue: { label: "Overdue", tone: "red" },
  "due-soon": { label: "Due soon", tone: "amber" },
  upcoming: { label: "Upcoming", tone: "gray" },
};

export const conditionMeta: Record<ItemCondition, { label: string; tone: BadgeTone }> = {
  good: { label: "Good", tone: "green" },
  fair: { label: "Fair", tone: "amber" },
  replace: { label: "Replace", tone: "red" },
};

export const PROPERTY_COLORS = [
  "#0d9488",
  "#c2410c",
  "#7c3aed",
  "#2563eb",
  "#be185d",
  "#a16207",
  "#4d7c0f",
  "#475569",
];

export function downloadFile(name: string, content: string, type = "text/csv") {
  const blob = new Blob([content], { type });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function toCsv(rows: (string | number | undefined)[][]): string {
  return rows
    .map((r) =>
      r
        .map((c) => {
          const s = c === undefined ? "" : String(c);
          return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
        })
        .join(","),
    )
    .join("\n");
}
