"use client";

import { Download, Printer } from "lucide-react";
import { useMemo, useState } from "react";
import { BarList, GroupedBarChart, Legend, RateLine, SERIES } from "@/components/charts";
import { Card, Field, Input, PageHeader, PropertyDot, Select, StatCard, Table, Td, Th, Button } from "@/components/ui";
import { addDays, addMonths, diffDays, monthLabel, prettyDate, startOfMonth, today } from "@/lib/dates";
import { downloadFile, toCsv } from "@/lib/labels";
import { expensesInRange, grossInRange, monthlySeries, periodStats } from "@/lib/metrics";
import { useStore } from "@/lib/store";
import { portalPage } from "@/components/portal-page";

type Preset = "this-month" | "last-month" | "3m" | "ytd" | "12m" | "custom";

function presetRange(p: Preset, t: string): [string, string] {
  const m = startOfMonth(t);
  switch (p) {
    case "this-month":
      return [m, addMonths(m, 1)];
    case "last-month":
      return [addMonths(m, -1), m];
    case "3m":
      return [addMonths(m, -2), addMonths(m, 1)];
    case "ytd":
      return [`${t.slice(0, 4)}-01-01`, addMonths(m, 1)];
    case "12m":
    default:
      return [addMonths(m, -11), addMonths(m, 1)];
  }
}

function ReportsPage() {
  const { scoped, scopedProperties, money, data } = useStore();
  const t = today();
  const [preset, setPreset] = useState<Preset>("ytd");
  const [custom, setCustom] = useState<[string, string]>([startOfMonth(t), t]);

  // custom "to" is inclusive in the UI → exclusive internally
  const [start, end] = preset === "custom" ? [custom[0], addDays(custom[1], 1)] : presetRange(preset, t);
  const validRange = diffDays(start, end) > 0;

  const bookings = scoped("bookings");
  const expenses = scoped("expenses");
  const stats = useMemo(
    () => (validRange ? periodStats(scopedProperties, bookings, expenses, start, end) : null),
    [scopedProperties, bookings, expenses, start, end, validRange],
  );

  const monthsInRange = Math.max(1, Math.round(diffDays(startOfMonth(start), startOfMonth(addDays(end, -1))) / 30.4) + 1);
  const chartMonths = Math.min(24, Math.max(6, monthsInRange));
  const series = useMemo(
    () => monthlySeries(scopedProperties, bookings, expenses, chartMonths, addDays(end, -1)),
    [scopedProperties, bookings, expenses, chartMonths, end],
  );

  const perProperty = scopedProperties.map((p) => ({
    p,
    s: periodStats([p], bookings, expenses, start, end),
  }));

  const byChannel = useMemo(() => {
    const m = new Map<string, number>();
    for (const b of bookings) m.set(b.channel, (m.get(b.channel) ?? 0) + grossInRange(b, start, end));
    return [...m.entries()].map(([label, value]) => ({ label, value }));
  }, [bookings, start, end]);

  const byCategory = useMemo(() => {
    const m = new Map<string, number>();
    for (const e of expensesInRange(expenses, start, end)) m.set(e.category, (m.get(e.category) ?? 0) + e.amount);
    return [...m.entries()].map(([label, value]) => ({ label, value }));
  }, [expenses, start, end]);

  const exportPnl = () => {
    const rows: (string | number)[][] = [
      [`${data.settings.businessName} – Profit & loss`, `${prettyDate(start)} to ${prettyDate(addDays(end, -1))}`, `Currency: ${data.settings.currency}`],
      [],
      ["Property", "Gross bookings", "Platform fees", "Net revenue", "Expenses", "Net profit", "Booked nights", "Occupancy %", "ADR", "RevPAR"],
      ...perProperty.map(({ p, s }) => [
        p.name,
        Math.round(s.gross),
        Math.round(s.platformFees),
        Math.round(s.revenue),
        Math.round(s.expenses),
        Math.round(s.profit),
        s.bookedNights,
        Math.round(s.occupancy * 1000) / 10,
        Math.round(s.adr),
        Math.round(s.revpar),
      ]),
    ];
    if (stats)
      rows.push([
        "TOTAL",
        Math.round(stats.gross),
        Math.round(stats.platformFees),
        Math.round(stats.revenue),
        Math.round(stats.expenses),
        Math.round(stats.profit),
        stats.bookedNights,
        Math.round(stats.occupancy * 1000) / 10,
        Math.round(stats.adr),
        Math.round(stats.revpar),
      ]);
    rows.push([], ["Month", "Net revenue", "Expenses", "Net profit", "Occupancy %"]);
    for (const m of series)
      rows.push([m.key, Math.round(m.revenue), Math.round(m.expenses), Math.round(m.profit), Math.round(m.occupancy * 1000) / 10]);
    downloadFile(`pnl-${start}-to-${addDays(end, -1)}.csv`, toCsv(rows));
  };

  return (
    <>
      <PageHeader
        title="Revenue & Reports"
        subtitle={validRange ? `${prettyDate(start)} – ${prettyDate(addDays(end, -1))}` : "Pick a valid date range"}
        actions={
          <>
            <Button variant="secondary" onClick={() => window.print()}>
              <Printer className="size-4" /> Print
            </Button>
            <Button onClick={exportPnl} disabled={!validRange}>
              <Download className="size-4" /> Export P&amp;L
            </Button>
          </>
        }
      />

      <div className="no-print mb-6 flex flex-wrap items-end gap-3">
        <Field label="Period">
          {(id) => (
            <Select id={id} value={preset} onChange={(e) => setPreset(e.target.value as Preset)} className="w-48">
              <option value="this-month">This month</option>
              <option value="last-month">Last month</option>
              <option value="3m">Last 3 months</option>
              <option value="ytd">Year to date</option>
              <option value="12m">Last 12 months</option>
              <option value="custom">Custom range…</option>
            </Select>
          )}
        </Field>
        {preset === "custom" && (
          <>
            <Field label="From">
              {(id) => <Input id={id} type="date" value={custom[0]} onChange={(e) => e.target.value && setCustom([e.target.value, custom[1]])} />}
            </Field>
            <Field label="To (inclusive)">
              {(id) => <Input id={id} type="date" value={custom[1]} onChange={(e) => e.target.value && setCustom([custom[0], e.target.value])} />}
            </Field>
          </>
        )}
      </div>

      {stats && (
        <>
          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
            <StatCard label="Net revenue" value={money(stats.revenue)} hint={`Gross ${money(stats.gross, { compact: true })} − fees ${money(stats.platformFees, { compact: true })}`} tone="good" />
            <StatCard label="Expenses" value={money(stats.expenses)} hint="Bills & services due in period" tone="brand" />
            <StatCard
              label="Net profit"
              value={money(stats.profit)}
              hint={stats.revenue ? `${Math.round((stats.profit / stats.revenue) * 100)}% margin` : undefined}
              tone={stats.profit >= 0 ? "good" : "bad"}
            />
            <StatCard
              label="Occupancy"
              value={`${Math.round(stats.occupancy * 100)}%`}
              hint={`ADR ${money(stats.adr, { compact: true })} · RevPAR ${money(stats.revpar, { compact: true })}`}
            />
          </div>

          <div className="mt-6 grid gap-6 xl:grid-cols-3">
            <Card
              className="xl:col-span-2"
              title={`Monthly revenue vs expenses · ${monthLabel(series[0].start)} – ${monthLabel(series[series.length - 1].start)}`}
              action={<Legend items={[{ label: "Net revenue", color: SERIES.revenue }, { label: "Expenses", color: SERIES.expenses }]} />}
            >
              <GroupedBarChart
                labels={series.map((s) => monthLabel(s.start))}
                series={[
                  { name: "Net revenue", color: SERIES.revenue, values: series.map((s) => s.revenue) },
                  { name: "Expenses", color: SERIES.expenses, values: series.map((s) => s.expenses) },
                ]}
                format={(n) => money(n)}
                formatAxis={(n) => money(n, { compact: true })}
              />
            </Card>
            <Card title="Occupancy by month">
              <RateLine labels={series.map((s) => monthLabel(s.start))} values={series.map((s) => s.occupancy)} width={360} height={260} />
            </Card>
          </div>

          <Card className="mt-6" title="Profit & loss by property" padded={false}>
            <Table>
              <thead>
                <tr>
                  <Th>Property</Th>
                  <Th className="text-right">Nights</Th>
                  <Th className="text-right">Occupancy</Th>
                  <Th className="text-right">ADR</Th>
                  <Th className="text-right">Net revenue</Th>
                  <Th className="text-right">Expenses</Th>
                  <Th className="text-right">Profit</Th>
                </tr>
              </thead>
              <tbody className="tnum">
                {perProperty.map(({ p, s }) => (
                  <tr key={p.id}>
                    <Td>
                      <span className="inline-flex items-center gap-2 font-medium whitespace-nowrap">
                        <PropertyDot color={p.color} /> {p.name}
                      </span>
                    </Td>
                    <Td className="text-right">{s.bookedNights}</Td>
                    <Td className="text-right">{Math.round(s.occupancy * 100)}%</Td>
                    <Td className="text-right">{money(s.adr)}</Td>
                    <Td className="text-right">{money(s.revenue)}</Td>
                    <Td className="text-right text-stone-500">−{money(s.expenses)}</Td>
                    <Td className={`text-right font-semibold ${s.profit >= 0 ? "text-brand-700" : "text-red-600"}`}>{money(s.profit)}</Td>
                  </tr>
                ))}
                {perProperty.length > 1 && (
                  <tr className="bg-stone-50 font-semibold">
                    <Td>Total</Td>
                    <Td className="text-right">{stats.bookedNights}</Td>
                    <Td className="text-right">{Math.round(stats.occupancy * 100)}%</Td>
                    <Td className="text-right">{money(stats.adr)}</Td>
                    <Td className="text-right">{money(stats.revenue)}</Td>
                    <Td className="text-right">−{money(stats.expenses)}</Td>
                    <Td className={`text-right ${stats.profit >= 0 ? "text-brand-700" : "text-red-600"}`}>{money(stats.profit)}</Td>
                  </tr>
                )}
              </tbody>
            </Table>
          </Card>

          <div className="mt-6 grid gap-6 lg:grid-cols-3">
            <Card title="Net revenue by property">
              <BarList
                items={perProperty.map(({ p, s }) => ({ label: p.name, value: s.revenue, dot: p.color }))}
                format={(n) => money(n, { compact: true })}
              />
            </Card>
            <Card title="Gross bookings by channel">
              <BarList items={byChannel} format={(n) => money(n, { compact: true })} />
            </Card>
            <Card title="Expenses by category">
              <BarList items={byCategory} format={(n) => money(n, { compact: true })} color={SERIES.expenses} />
            </Card>
          </div>

          <p className="mt-6 text-xs text-stone-500">
            Revenue is counted per night stayed inside the period (a stay crossing month-end is split across both months), net of platform
            commission; cancelled bookings are excluded. Expenses are counted by due date. Occupancy = booked nights ÷ nights available across
            active properties. ADR = gross ÷ booked nights. RevPAR = net revenue ÷ available nights.
          </p>
        </>
      )}
    </>
  );
}

export default portalPage(ReportsPage);
