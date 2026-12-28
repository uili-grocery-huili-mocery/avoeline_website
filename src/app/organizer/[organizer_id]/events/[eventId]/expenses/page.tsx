import { notFound } from "next/navigation";
import { assertEventActor } from "@/src/features/events/server";
import { ExpensesClient } from "@/src/features/event_expenses/ui";
import {
  getEventBudgetTotal,
  getEventLedgerTotals,
  listEventExpenses,
  listEventLedgerLines,
} from "@/src/features/event_expenses/server";
import { Heading } from "@/src/shared_components/ui/Text";
import { computeLedgerTotals, freeLevelLedger } from "@/src/features/event_expenses";
import { hasEventModuleAccess } from "@/src/features/permissions/server";
import { formatCurrency } from "@/src/lib/money";
import Link from "next/link";

export const metadata = { title: "Expenses" };

export default async function EventExpensesPage({
  params,
  searchParams,
}: {
  params: Promise<{ organizer_id: string; eventId: string }>;
  searchParams: Promise<{ external_vendor_id?: string }>;
}) {
  const { organizer_id, eventId } = await params;
  const { external_vendor_id } = await searchParams;
  const event = await assertEventActor(eventId, "expenses");
  if (!event) notFound();

  const [allLines, expenses, fullTotals, budgetTotal, hasFull] = await Promise.all([
    listEventLedgerLines(eventId),
    listEventExpenses(eventId),
    getEventLedgerTotals(eventId),
    getEventBudgetTotal(eventId),
    hasEventModuleAccess(event.organizerId, eventId, "expenses_full"),
  ]);
  // Free level: manual lines only; automatic lines stay in the database (doc 30 §6.1).
  const free = hasFull ? null : freeLevelLedger(allLines);
  const lines = free ? free.lines : allLines;
  const totals = free ? computeLedgerTotals(free.lines, fullTotals.budget) : fullTotals;
  const currency = event.pricing?.currency || "PKR";

  return (
    <div className="mx-auto max-w-5xl space-y-6">
      <div>
        <p className="mb-1 text-xs font-medium text-ink-soft">Event · Expenses</p>
        <Heading level={2} size="xl">
          Expenses
        </Heading>
        <p className="mt-1 text-sm text-ink-soft">
          Event ledger — income, spend, budget, and manual entries for this event.
        </p>
      </div>
      {free && free.hiddenCount > 0 ? (
        <p className="rounded-lg border border-line bg-muted px-3 py-2 text-sm text-ink-soft">
          {free.hiddenIncome > 0
            ? `${formatCurrency(free.hiddenIncome, currency)} in ticket and sponsor income can be added automatically with full Expenses.`
            : "Ticket, sponsor and booking lines can be added automatically with full Expenses."}{" "}
          <Link
            href={`/organizer/${organizer_id}/modules`}
            className="font-medium text-primary hover:underline"
          >
            See modules
          </Link>
        </p>
      ) : null}
      <ExpensesClient
        eventId={eventId}
        organizerId={organizer_id}
        lines={lines}
        expenses={expenses}
        totals={totals}
        budgetTotal={budgetTotal}
        prefillVendorId={external_vendor_id || null}
        currency={currency}
      />
    </div>
  );
}
