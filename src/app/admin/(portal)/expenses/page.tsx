"use client";

import { Check, ChevronLeft, ChevronRight, Download, Plus, Receipt } from "lucide-react";
import { useState } from "react";
import { BarList, SERIES } from "@/components/charts";
import { ExpenseForm } from "@/components/forms";
import {
  Badge,
  Button,
  Card,
  EmptyState,
  IconButton,
  PageHeader,
  PropertyDot,
  Segmented,
  StatCard,
  Table,
  Td,
  Th,
} from "@/components/ui";
import { addMonths, monthLabel, prettyDate, startOfMonth, today } from "@/lib/dates";
import { downloadFile, expenseStatusMeta, toCsv } from "@/lib/labels";
import { expenseStatus, expensesInRange, sum } from "@/lib/metrics";
import { newId, useStore } from "@/lib/store";
import type { Expense } from "@/lib/types";
import { portalPage } from "@/components/portal-page";

const step: Record<Expense["recurrence"], number> = { none: 0, monthly: 1, quarterly: 3, yearly: 12 };

function ExpensesPage() {
  const { scoped, propertyById, money, upsert, data } = useStore();
  const t = today();
  const [month, setMonth] = useState(startOfMonth(t));
  const [kind, setKind] = useState<"all" | "bill" | "service">("all");
  const [state, setState] = useState<"all" | "unpaid" | "paid">("all");
  const [editing, setEditing] = useState<Partial<Expense> | null | undefined>(undefined);

  const all = scoped("expenses");
  const overdueAll = all.filter((e) => expenseStatus(e, t) === "overdue");

  const inMonth = expensesInRange(all, month, addMonths(month, 1));
  const rows = inMonth
    .filter((e) => kind === "all" || e.kind === kind)
    .filter((e) => state === "all" || (state === "paid" ? !!e.paidDate : !e.paidDate))
    .sort((a, b) => a.dueDate.localeCompare(b.dueDate));

  // Earlier unpaid items always show at the top so nothing slips
  const carried = month === startOfMonth(t) ? overdueAll.filter((e) => e.dueDate < month) : [];

  const catTotals = new Map<string, number>();
  for (const e of inMonth) catTotals.set(e.category, (catTotals.get(e.category) ?? 0) + e.amount);
  const byCategory = [...catTotals.entries()].map(([label, value]) => ({ label, value }));

  const markPaid = (e: Expense) => {
    upsert("expenses", { ...e, paidDate: t });
    const months = step[e.recurrence];
    if (months) {
      const nextDue = addMonths(e.dueDate, months).slice(0, 8) + e.dueDate.slice(8);
      const exists = data.expenses.some(
        (x) => x.propertyId === e.propertyId && x.category === e.category && x.provider === e.provider && x.dueDate.slice(0, 7) === nextDue.slice(0, 7),
      );
      if (!exists) upsert("expenses", { ...e, id: newId("e"), dueDate: nextDue, paidDate: undefined });
    }
  };

  const renderRow = (e: Expense) => {
    const p = propertyById(e.propertyId);
    const st = expenseStatusMeta[expenseStatus(e, t)];
    return (
      <tr key={e.id} className="cursor-pointer hover:bg-stone-50" onClick={() => setEditing(e)}>
        <Td>
          <p className="font-medium">{e.category}</p>
          <p className="max-w-64 truncate text-xs text-stone-500">
            {e.provider}
            {e.description ? ` · ${e.description}` : ""}
          </p>
        </Td>
        <Td>
          <span className="inline-flex items-center gap-2 whitespace-nowrap">
            {p && <PropertyDot color={p.color} />}
            {p?.name}
          </span>
        </Td>
        <Td>
          <Badge tone={e.kind === "bill" ? "violet" : "blue"}>{e.kind === "bill" ? "Bill" : "Service"}</Badge>
          {e.recurrence !== "none" && <span className="ml-1.5 text-xs text-stone-500 capitalize">{e.recurrence}</span>}
        </Td>
        <Td className="tnum whitespace-nowrap">{prettyDate(e.dueDate)}</Td>
        <Td>
          <Badge tone={st.tone}>{st.label}</Badge>
          {e.paidDate && <p className="mt-0.5 text-xs text-stone-500">{prettyDate(e.paidDate)}</p>}
        </Td>
        <Td className="tnum text-right font-medium">{money(e.amount)}</Td>
        <Td className="text-right">
          {!e.paidDate && (
            <Button
              size="sm"
              variant="secondary"
              onClick={(ev) => {
                ev.stopPropagation();
                markPaid(e);
              }}
            >
              <Check className="size-3.5" /> Mark paid
            </Button>
          )}
        </Td>
      </tr>
    );
  };

  return (
    <>
      <PageHeader
        title="Bills & Services"
        subtitle="Utilities, cleaning, repairs and other running costs"
        actions={
          <>
            <Button
              variant="secondary"
              onClick={() =>
                downloadFile(
                  `expenses-${month.slice(0, 7)}.csv`,
                  toCsv([
                    ["Property", "Type", "Category", "Provider", "Description", "Reference", "Amount", "Due", "Paid", "Repeats"],
                    ...inMonth.map((e) => [propertyById(e.propertyId)?.name, e.kind, e.category, e.provider, e.description, e.reference, e.amount, e.dueDate, e.paidDate, e.recurrence]),
                  ]),
                )
              }
            >
              <Download className="size-4" /> Export
            </Button>
            <Button onClick={() => setEditing({ kind: "service", category: "Cleaning", dueDate: t })} variant="secondary" disabled={!data.properties.length}>
              <Plus className="size-4" /> Service
            </Button>
            <Button onClick={() => setEditing({ kind: "bill", dueDate: t })} disabled={!data.properties.length}>
              <Plus className="size-4" /> Bill
            </Button>
          </>
        }
      />

      <div className="mb-6 grid gap-4 sm:grid-cols-3">
        <StatCard label={`Total · ${monthLabel(month, "long")}`} value={money(sum(inMonth.map((e) => e.amount)))} icon={<Receipt className="size-4" />} tone="brand" />
        <StatCard
          label="Still to pay this month"
          value={money(sum(inMonth.filter((e) => !e.paidDate).map((e) => e.amount)))}
          hint={`${inMonth.filter((e) => !e.paidDate).length} unpaid items`}
        />
        <StatCard
          label="Overdue (all time)"
          value={money(sum(overdueAll.map((e) => e.amount)))}
          hint={`${overdueAll.length} item${overdueAll.length === 1 ? "" : "s"}`}
          tone={overdueAll.length ? "bad" : "good"}
        />
      </div>

      <div className="grid gap-6 xl:grid-cols-[minmax(0,1fr)_300px]">
        <Card padded={false}>
          <div className="flex flex-wrap items-center gap-2 border-b border-stone-100 px-4 py-3">
            <IconButton label="Previous month" onClick={() => setMonth(addMonths(month, -1))}>
              <ChevronLeft className="size-4" />
            </IconButton>
            <span className="min-w-32 text-center font-medium">{monthLabel(month, "long")}</span>
            <IconButton label="Next month" onClick={() => setMonth(addMonths(month, 1))}>
              <ChevronRight className="size-4" />
            </IconButton>
            <div className="ml-auto flex flex-wrap gap-2">
              <Segmented
                value={kind}
                onChange={setKind}
                options={[
                  { value: "all", label: "All" },
                  { value: "bill", label: "Bills" },
                  { value: "service", label: "Services" },
                ]}
              />
              <Segmented
                value={state}
                onChange={setState}
                options={[
                  { value: "all", label: "Any" },
                  { value: "unpaid", label: "Unpaid" },
                  { value: "paid", label: "Paid" },
                ]}
              />
            </div>
          </div>
          {rows.length || carried.length ? (
            <Table>
              <thead>
                <tr>
                  <Th>Item</Th>
                  <Th>Property</Th>
                  <Th>Type</Th>
                  <Th>Due</Th>
                  <Th>Status</Th>
                  <Th className="text-right">Amount</Th>
                  <Th />
                </tr>
              </thead>
              <tbody>
                {carried.length > 0 && (
                  <tr>
                    <td colSpan={7} className="bg-red-50 px-4 py-1.5 text-xs font-medium text-red-700">
                      Overdue from earlier months
                    </td>
                  </tr>
                )}
                {carried.map(renderRow)}
                {carried.length > 0 && rows.length > 0 && (
                  <tr>
                    <td colSpan={7} className="bg-stone-50 px-4 py-1.5 text-xs font-medium text-stone-500">
                      {monthLabel(month, "long")}
                    </td>
                  </tr>
                )}
                {rows.map(renderRow)}
              </tbody>
            </Table>
          ) : (
            <EmptyState icon={<Receipt className="size-6" />} title="Nothing recorded for this month" body="Add bills (electricity, water, internet…) and services (cleaning, laundry, repairs…)." />
          )}
        </Card>

        <Card title={`Where the money went · ${monthLabel(month)}`}>
          <BarList items={byCategory} format={(n) => money(n, { compact: true })} color={SERIES.expenses} />
        </Card>
      </div>

      {editing !== undefined && <ExpenseForm initial={editing} onClose={() => setEditing(undefined)} />}
    </>
  );
}

export default portalPage(ExpensesPage);
