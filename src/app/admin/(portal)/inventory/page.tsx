"use client";

import { Download, Minus, Package, Plus, Search, ShoppingCart, TriangleAlert } from "lucide-react";
import { useState } from "react";
import { InventoryForm } from "@/components/forms";
import {
  Badge,
  Button,
  Card,
  EmptyState,
  IconButton,
  Input,
  PageHeader,
  PropertyDot,
  Select,
  StatCard,
  Table,
  Td,
  Th,
} from "@/components/ui";
import { prettyDate, today } from "@/lib/dates";
import { conditionMeta, downloadFile, toCsv } from "@/lib/labels";
import { lowStock, restockQty, sum } from "@/lib/metrics";
import { useStore } from "@/lib/store";
import { INVENTORY_CATEGORIES, type InventoryItem } from "@/lib/types";
import { portalPage } from "@/components/portal-page";

function InventoryPage() {
  const { scoped, propertyById, money, upsert, data } = useStore();
  const [q, setQ] = useState("");
  const [cat, setCat] = useState("all");
  const [onlyLow, setOnlyLow] = useState(false);
  const [editing, setEditing] = useState<Partial<InventoryItem> | null | undefined>(undefined);

  const items = scoped("inventory");
  const lows = lowStock(items);
  const lowIds = new Set(lows.map((i) => i.id));

  const rows = items
    .filter((i) => (cat === "all" || i.category === cat) && (!onlyLow || lowIds.has(i.id)))
    .filter((i) => !q || i.name.toLowerCase().includes(q.toLowerCase()))
    .sort((a, b) => a.category.localeCompare(b.category) || a.name.localeCompare(b.name));

  const restockCost = sum(lows.map((i) => restockQty(i) * i.unitCost));

  const adjust = (i: InventoryItem, d: number) =>
    upsert("inventory", { ...i, quantity: Math.max(0, i.quantity + d), lastChecked: today() });

  const shoppingList = () => {
    const csv = toCsv([
      ["Property", "Item", "Category", "In stock", "Minimum", "Suggested buy", "Unit", "Unit cost", "Est. cost", "Note"],
      ...lows.map((i) => {
        const buy = restockQty(i);
        return [
          propertyById(i.propertyId)?.name,
          i.name,
          i.category,
          i.quantity,
          i.minQuantity,
          buy,
          i.unit,
          i.unitCost,
          buy * i.unitCost,
          i.condition === "replace" ? "Replace – worn/damaged" : "Low stock",
        ];
      }),
    ]);
    downloadFile(`shopping-list-${today()}.csv`, csv);
  };

  return (
    <>
      <PageHeader
        title="Inventory"
        subtitle="Linen, supplies, appliances and furniture at each property"
        actions={
          <>
            <Button variant="secondary" onClick={shoppingList} disabled={!lows.length}>
              <ShoppingCart className="size-4" /> Shopping list
            </Button>
            <Button onClick={() => setEditing(null)} disabled={!data.properties.length}>
              <Plus className="size-4" /> Add item
            </Button>
          </>
        }
      />

      <div className="mb-6 grid gap-4 sm:grid-cols-3">
        <StatCard label="Items tracked" value={items.length} icon={<Package className="size-4" />} />
        <StatCard
          label="Need attention"
          value={lows.length}
          hint="Below minimum or marked for replacement"
          icon={<TriangleAlert className="size-4" />}
          tone={lows.length ? "bad" : "good"}
        />
        <StatCard
          label="Inventory value"
          value={money(sum(items.map((i) => i.quantity * i.unitCost)), { compact: true })}
          hint={`Est. restock cost ${money(restockCost, { compact: true })}`}
          tone="brand"
        />
      </div>

      <div className="mb-4 flex flex-wrap items-center gap-2">
        <div className="relative min-w-52 flex-1 sm:max-w-xs">
          <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-stone-400" />
          <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search items…" className="pl-9" />
        </div>
        <Select value={cat} onChange={(e) => setCat(e.target.value)} className="w-auto" aria-label="Category">
          <option value="all">All categories</option>
          {INVENTORY_CATEGORIES.map((c) => (
            <option key={c}>{c}</option>
          ))}
        </Select>
        <label className="flex items-center gap-2 rounded-lg border border-stone-300 bg-white px-3 py-2 text-sm">
          <input type="checkbox" checked={onlyLow} onChange={(e) => setOnlyLow(e.target.checked)} className="accent-brand-700" />
          Needs attention only
        </label>
        <Button
          variant="ghost"
          className="ml-auto"
          onClick={() =>
            downloadFile(
              `inventory-${today()}.csv`,
              toCsv([
                ["Property", "Item", "Category", "Quantity", "Minimum", "Unit", "Unit cost", "Condition", "Last checked"],
                ...rows.map((i) => [propertyById(i.propertyId)?.name, i.name, i.category, i.quantity, i.minQuantity, i.unit, i.unitCost, i.condition, i.lastChecked]),
              ]),
            )
          }
        >
          <Download className="size-4" /> Export
        </Button>
      </div>

      <Card padded={false}>
        {rows.length ? (
          <Table>
            <thead>
              <tr>
                <Th>Item</Th>
                <Th>Property</Th>
                <Th>Category</Th>
                <Th className="text-center">Stock</Th>
                <Th>Condition</Th>
                <Th>Last checked</Th>
                <Th className="text-right">Value</Th>
              </tr>
            </thead>
            <tbody>
              {rows.map((i) => {
                const p = propertyById(i.propertyId);
                const low = i.quantity < i.minQuantity;
                return (
                  <tr key={i.id} className="cursor-pointer hover:bg-stone-50" onClick={() => setEditing(i)}>
                    <Td>
                      <p className="font-medium">{i.name}</p>
                      {i.notes && <p className="max-w-56 truncate text-xs text-stone-500">{i.notes}</p>}
                    </Td>
                    <Td>
                      <span className="inline-flex items-center gap-2 whitespace-nowrap">
                        {p && <PropertyDot color={p.color} />}
                        {p?.name}
                      </span>
                    </Td>
                    <Td className="text-stone-600">{i.category}</Td>
                    <Td>
                      <div className="flex items-center justify-center gap-1" onClick={(e) => e.stopPropagation()}>
                        <IconButton label={`Use one ${i.name}`} onClick={() => adjust(i, -1)}>
                          <Minus className="size-3.5" />
                        </IconButton>
                        <span className={`tnum min-w-16 text-center ${low ? "font-semibold text-red-600" : ""}`}>
                          {i.quantity} <span className="text-xs font-normal text-stone-500">/ {i.minQuantity} {i.unit}</span>
                        </span>
                        <IconButton label={`Add one ${i.name}`} onClick={() => adjust(i, 1)}>
                          <Plus className="size-3.5" />
                        </IconButton>
                      </div>
                    </Td>
                    <Td>
                      <Badge tone={conditionMeta[i.condition].tone}>{conditionMeta[i.condition].label}</Badge>
                    </Td>
                    <Td className="tnum whitespace-nowrap text-stone-600">{prettyDate(i.lastChecked)}</Td>
                    <Td className="tnum text-right">{money(i.quantity * i.unitCost)}</Td>
                  </tr>
                );
              })}
            </tbody>
          </Table>
        ) : (
          <EmptyState
            icon={<Package className="size-6" />}
            title={items.length ? "No items match" : "No inventory yet"}
            body="Track linen, toiletries, kitchen supplies and appliances per property."
          />
        )}
      </Card>

      {editing !== undefined && <InventoryForm initial={editing} onClose={() => setEditing(undefined)} />}
    </>
  );
}

export default portalPage(InventoryPage);
