"use client";

import { Download, MessageSquareText, Trash2 } from "lucide-react";
import { portalPage } from "@/components/portal-page";
import { Button, Card, EmptyState, IconButton, PageHeader, PropertyDot, StatCard, Table, Td, Th } from "@/components/ui";
import { today } from "@/lib/dates";
import { downloadFile, toCsv } from "@/lib/labels";
import { useStore } from "@/lib/store";

const stars = (n: number) => "★".repeat(n) + "☆".repeat(5 - n);
const day = (iso: string) => new Date(iso).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" });

function FeedbackPage() {
  const { scoped, remove, propertyById } = useStore();
  const rows = [...scoped("feedback")].sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  const avg = rows.length ? rows.reduce((s, f) => s + f.rating, 0) / rows.length : 0;
  const low = rows.filter((f) => f.rating <= 2).length;

  const exportCsv = () =>
    downloadFile(
      `guest-feedback-${today()}.csv`,
      toCsv([
        ["Date", "Property", "Rating", "Guest", "Booking reference", "Comment"],
        ...rows.map((f) => [
          f.createdAt.slice(0, 10),
          propertyById(f.propertyId)?.name ?? "",
          f.rating,
          f.guestName,
          f.stayRef,
          f.comment,
        ]),
      ]),
    );

  return (
    <div>
      <PageHeader
        title="Guest feedback"
        subtitle="Ratings and comments sent from the QR code on your welcome cards."
        actions={
          <Button variant="secondary" onClick={exportCsv} disabled={!rows.length}>
            <Download className="size-4" /> Export CSV
          </Button>
        }
      />
      <div className="mb-6 grid gap-4 sm:grid-cols-3">
        <StatCard label="Responses" value={rows.length} />
        <StatCard label="Average rating" value={rows.length ? `${avg.toFixed(1)} of 5` : "–"} />
        <StatCard label="2 stars or less" value={low} tone={low ? "bad" : "neutral"} hint={low ? "Worth a personal reply" : undefined} />
      </div>
      <Card padded={false}>
        {rows.length === 0 ? (
          <EmptyState
            icon={<MessageSquareText className="size-5" />}
            title="No feedback yet"
            body="Print a welcome card with the feedback QR code. Guests' answers will appear here."
          />
        ) : (
          <Table>
            <thead>
              <tr>
                <Th>Date</Th>
                <Th>Home</Th>
                <Th>Rating</Th>
                <Th>Guest</Th>
                <Th>Comment</Th>
                <Th />
              </tr>
            </thead>
            <tbody>
              {rows.map((f) => {
                const p = propertyById(f.propertyId);
                return (
                  <tr key={f.id}>
                    <Td className="whitespace-nowrap">{day(f.createdAt)}</Td>
                    <Td>
                      <span className="flex items-center gap-2">
                        {p && <PropertyDot color={p.color} />}
                        {p?.name ?? "Removed home"}
                      </span>
                    </Td>
                    <Td className="whitespace-nowrap text-amber-500" aria-label={`${f.rating} of 5`}>
                      {stars(f.rating)}
                    </Td>
                    <Td>
                      {f.guestName || <span className="text-stone-400">Anonymous</span>}
                      {f.stayRef && <span className="tnum block text-xs text-stone-500">{f.stayRef}</span>}
                    </Td>
                    <Td className="max-w-md whitespace-pre-wrap">{f.comment || <span className="text-stone-400">No comment</span>}</Td>
                    <Td className="text-right">
                      <IconButton
                        label="Delete feedback"
                        onClick={() => {
                          if (window.confirm("Delete this feedback?")) remove("feedback", f.id);
                        }}
                      >
                        <Trash2 className="size-4" />
                      </IconButton>
                    </Td>
                  </tr>
                );
              })}
            </tbody>
          </Table>
        )}
      </Card>
    </div>
  );
}

export default portalPage(FeedbackPage);
