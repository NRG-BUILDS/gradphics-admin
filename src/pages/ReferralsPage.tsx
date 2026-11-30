import { useCallback, useEffect, useState, type FormEvent } from "react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { apiRequest } from "@/lib/api";

type ReferralSettings = {
  enabled: boolean;
  commissionMinor: number | null;
  currency: "NGN";
  nextPayoutAt: string | null;
  version: number;
  updatedAt?: string;
};
type ReferralAccount = {
  userId: string;
  name: string;
  email: string;
  accountStatus: string;
  status: "active" | "paused";
  bankName: string;
  accountName: string;
  accountNumberLast4: string;
  dueAmountMinor: number;
  paidAmountMinor: number;
  dueDesignCount: number;
  confirmedDesignCount: number;
  refundedAfterPayoutCount: number;
  latestPaymentAt: string | null;
};
type AccountDetails = {
  account: {
    userId: string;
    name: string;
    email: string;
    status: string;
    bankName: string;
    accountName: string;
    accountNumber: string;
    validatedAt: string;
    dueAmountMinor: number;
    dueDesignCount: number;
    dueCommissionIds: string[];
    paidAmountMinor: number;
  };
  payouts: {
    id: string;
    amountMinor: number;
    status: string;
    paidAt: string | null;
    transferReference: string | null;
    adminNote: string | null;
  }[];
};

const money = (minor: number) =>
  new Intl.NumberFormat("en-NG", {
    style: "currency",
    currency: "NGN",
    maximumFractionDigits: 2,
  }).format(minor / 100);
const dateLabel = (value: string | null) =>
  value
    ? new Date(value).toLocaleDateString(undefined, {
        day: "numeric",
        month: "short",
        year: "numeric",
      })
    : "—";

export function ReferralsPage() {
  const [settings, setSettings] = useState<ReferralSettings | null>(null);
  const [commission, setCommission] = useState("");
  const [payoutDate, setPayoutDate] = useState("");
  const [accounts, setAccounts] = useState<ReferralAccount[]>([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [searchInput, setSearchInput] = useState("");
  const [search, setSearch] = useState("");
  const [status, setStatus] = useState("all");
  const [sort, setSort] = useState("dueAmount");
  const [details, setDetails] = useState<AccountDetails | null>(null);
  const [note, setNote] = useState("");
  const [reference, setReference] = useState("");
  const [transferConfirmed, setTransferConfirmed] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  const loadSettings = useCallback(async () => {
    const result = await apiRequest<{ settings: ReferralSettings }>(
      "admin/referrals/settings",
    );
    setSettings(result.settings);
    setCommission(
      result.settings.commissionMinor
        ? String(result.settings.commissionMinor / 100)
        : "",
    );
    setPayoutDate(
      result.settings.nextPayoutAt
        ? new Date(
            new Date(result.settings.nextPayoutAt).getTime() -
              new Date(result.settings.nextPayoutAt).getTimezoneOffset() *
                60_000,
          )
            .toISOString()
            .slice(0, 16)
        : "",
    );
  }, []);

  const loadAccounts = useCallback(async () => {
    const params = new URLSearchParams({
      page: String(page),
      limit: "25",
      search,
      status,
      sort,
    });
    const result = await apiRequest<{
      accounts: ReferralAccount[];
      total: number;
    }>(`admin/referrals/accounts?${params.toString()}`);
    setAccounts(result.accounts);
    setTotal(result.total);
  }, [page, search, status, sort]);

  useEffect(() => {
    void Promise.all([loadSettings(), loadAccounts()]).catch(
      (reason: unknown) =>
        setError(
          reason instanceof Error
            ? reason.message
            : "Referral data could not be loaded.",
        ),
    );
  }, [loadSettings, loadAccounts]);

  async function saveSettings(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setError("");
    setNotice("");
    const amount = Number(commission);
    if (
      !Number.isFinite(amount) ||
      amount <= 0 ||
      !Number.isSafeInteger(amount * 100)
    ) {
      setError(
        "Enter a positive NGN commission with at most two decimal places.",
      );
      setBusy(false);
      return;
    }
    if (!payoutDate) {
      setError("Choose the next settlement date before saving.");
      setBusy(false);
      return;
    }
    try {
      const result = await apiRequest<{ settings: ReferralSettings }>(
        "admin/referrals/settings",
        {
          method: "PATCH",
          body: JSON.stringify({
            enabled: settings?.enabled ?? false,
            commissionMinor: amount * 100,
            nextPayoutAt: new Date(payoutDate).toISOString(),
          }),
        },
      );
      setSettings(result.settings);
      setNotice(
        "Referral terms saved. Existing commissions keep their original amount.",
      );
    } catch (reason) {
      setError(
        reason instanceof Error
          ? reason.message
          : "Referral settings could not be saved.",
      );
    } finally {
      setBusy(false);
    }
  }

  async function toggleEnabled() {
    if (!settings) return;
    if (!commission || !payoutDate) {
      setError(
        "Set a commission and next settlement date before enabling referrals.",
      );
      return;
    }
    const amount = Number(commission);
    if (!Number.isSafeInteger(amount * 100) || amount <= 0) {
      setError("Enter a positive NGN commission with at most two decimal places.");
      return;
    }
    setBusy(true);
    setError("");
    try {
      const result = await apiRequest<{ settings: ReferralSettings }>(
        "admin/referrals/settings",
        {
          method: "PATCH",
          body: JSON.stringify({
            enabled: !settings.enabled,
            commissionMinor: amount * 100,
            nextPayoutAt: new Date(payoutDate).toISOString(),
          }),
        },
      );
      setSettings(result.settings);
      setNotice(
        result.settings.enabled
          ? "Referral enrollment is open."
          : "New referral enrollments are paused. Existing earnings remain payable.",
      );
      await loadAccounts();
    } catch (reason) {
      setError(
        reason instanceof Error
          ? reason.message
          : "Program status could not be changed.",
      );
    } finally {
      setBusy(false);
    }
  }

  function searchAccounts(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setPage(1);
    setSearch(searchInput.trim());
  }

  async function openDetails(userId: string) {
    setBusy(true);
    setError("");
    setDetails(null);
    try {
      setDetails(
        await apiRequest<AccountDetails>(`admin/referrals/accounts/${userId}`),
      );
      setTransferConfirmed(false);
      setNote("");
      setReference("");
    } catch (reason) {
      setError(
        reason instanceof Error
          ? reason.message
          : "Payout details could not be loaded.",
      );
    } finally {
      setBusy(false);
    }
  }

  async function markPaid() {
    if (!details || !transferConfirmed) return;
    setBusy(true);
    setError("");
    setNotice("");
    try {
      const result = await apiRequest<{ payout: { amountMinor: number } }>(
        `admin/referrals/accounts/${details.account.userId}/payouts`,
        {
          method: "POST",
          body: JSON.stringify({
            transferCompleted: true,
            expectedValidatedAt: details.account.validatedAt,
            commissionIds: details.account.dueCommissionIds,
            ...(reference.trim()
              ? { transferReference: reference.trim() }
              : {}),
            ...(note.trim() ? { adminNote: note.trim() } : {}),
          }),
        },
      );
      setNotice(
        `${money(result.payout.amountMinor)} recorded as paid to ${details.account.name}.`,
      );
      setDetails(null);
      setTransferConfirmed(false);
      await loadAccounts();
    } catch (reason) {
      setError(
        reason instanceof Error
          ? reason.message
          : "The payout could not be recorded.",
      );
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="flex flex-col gap-6">
      <header className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
        <div>
          <p className="text-sm text-muted-foreground">
            Configure rewards and record manual settlements
          </p>
          <h1 className="mt-2 text-3xl font-semibold tracking-[-0.045em]">
            Referrals
          </h1>
        </div>
        <Badge variant={settings?.enabled ? "secondary" : "outline"}>
          {settings?.enabled ? "Enrollment open" : "Enrollment paused"}
        </Badge>
      </header>
      {notice ? (
        <p
          role="status"
          className="rounded-xl bg-[#e8eee7] px-4 py-3 text-sm text-[#456b50]"
        >
          {notice}
        </p>
      ) : null}
      {error ? (
        <p
          role="alert"
          className="rounded-xl bg-[#f5e5e2] px-4 py-3 text-sm text-[#963f34]"
        >
          {error}
        </p>
      ) : null}
      <Card className="gap-0 rounded-2xl shadow-none">
        <CardHeader className="px-5 pt-5 pb-4 sm:px-6">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <CardTitle className="text-base font-semibold">
              Program terms
            </CardTitle>
            <Button
              type="button"
              size="sm"
              variant={settings?.enabled ? "outline" : "default"}
              disabled={!settings || busy}
              onClick={() => void toggleEnabled()}
            >
              {settings?.enabled ? "Pause enrollment" : "Open enrollment"}
            </Button>
          </div>
          <p className="text-xs leading-relaxed text-muted-foreground">
            A flat amount is earned for each eligible design payment confirmed
            after the rate is saved. Changes apply to future payments only.
          </p>
        </CardHeader>
        <CardContent className="border-t border-border/60 px-5 pt-5 pb-5 sm:px-6">
          <form
            onSubmit={(event) => void saveSettings(event)}
            className="flex flex-col gap-5"
          >
            <div className="grid gap-4 sm:grid-cols-2">
              <label className="flex flex-col gap-2 text-xs font-medium">
                Commission per paid design (NGN)
                <Input
                  required
                  type="number"
                  min="0.01"
                  step="0.01"
                  value={commission}
                  onChange={(event) => setCommission(event.target.value)}
                  placeholder="500.00"
                />
                <span className="font-normal text-muted-foreground">
                  The saved amount is fixed onto each eligible design payment.
                </span>
              </label>
              <label className="flex flex-col gap-2 text-xs font-medium">
                Next settlement date
                <Input
                  required
                  type="datetime-local"
                  value={payoutDate}
                  onChange={(event) => setPayoutDate(event.target.value)}
                />
                <span className="font-normal text-muted-foreground">
                  Customers see that payouts are manual and made on or after
                  this date.
                </span>
              </label>
            </div>
            <div>
              <Button type="submit" size="sm" disabled={busy || !settings}>
                {busy ? "Saving…" : "Save terms"}
              </Button>
            </div>
          </form>
        </CardContent>
      </Card>
      <section className="space-y-4">
        <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
          <div>
            <h2 className="text-xl font-semibold tracking-[-0.035em]">
              Engaged referral accounts
            </h2>
            <p className="mt-1 text-sm text-muted-foreground">
            Confirmed and settled designs, with post-payout refunds flagged for review.
            </p>
          </div>
          <span className="text-sm text-muted-foreground">
            {total} accounts
          </span>
        </div>
        <Card className="gap-0 rounded-2xl shadow-none">
          <CardContent className="p-4 sm:p-5">
            <form
              className="grid gap-3 sm:grid-cols-[minmax(0,1fr)_180px_180px_auto]"
              onSubmit={searchAccounts}
            >
              <Input
                value={searchInput}
                onChange={(event) => setSearchInput(event.target.value)}
                placeholder="Search name or email"
                aria-label="Search referrers"
              />
              <select
                value={status}
                onChange={(event) => {
                  setStatus(event.target.value);
                  setPage(1);
                }}
                aria-label="Filter referral accounts"
                className="h-10 rounded-xl border border-border bg-white px-3 text-sm"
              >
                <option value="all">All accounts</option>
                <option value="due">Balance due</option>
                <option value="paid">Paid history</option>
                <option value="refundReview">Refund after payout</option>
                <option value="active">Link active</option>
                <option value="paused">Link paused</option>
              </select>
              <select
                value={sort}
                onChange={(event) => setSort(event.target.value)}
                aria-label="Sort referral accounts"
                className="h-10 rounded-xl border border-border bg-white px-3 text-sm"
              >
                <option value="dueAmount">Highest due</option>
                <option value="designs">Most designs</option>
                <option value="latestPayment">Recent payment</option>
                <option value="name">Name</option>
              </select>
              <Button type="submit" variant="outline">
                Search
              </Button>
            </form>
          </CardContent>
          <div className="overflow-x-auto border-t border-border/60">
            <table className="w-full min-w-[900px] text-left text-sm">
              <thead className="bg-[#f7f5f3] text-xs text-muted-foreground">
                <tr>
                  <th className="px-5 py-3 font-medium">Referrer</th>
                  <th className="px-4 py-3 font-medium">Referral designs</th>
                  <th className="px-4 py-3 font-medium">Due</th>
                  <th className="px-4 py-3 font-medium">Settled</th>
                  <th className="px-4 py-3 font-medium">Payout account</th>
                  <th className="px-4 py-3 font-medium">Link</th>
                  <th className="px-5 py-3" />
                </tr>
              </thead>
              <tbody className="divide-y divide-border/60">
                {accounts.map((account) => (
                  <tr key={account.userId} className="align-middle">
                    <td className="px-5 py-4">
                      <span className="block font-medium">{account.name}</span>
                      <span className="mt-1 block text-xs text-muted-foreground">
                        {account.email}
                      </span>
                    </td>
                    <td className="px-4 py-4">
                      {account.confirmedDesignCount}
                      <span className="ml-1 text-xs text-muted-foreground">
                        confirmed
                      </span>
                      {account.refundedAfterPayoutCount > 0 ? (
                        <span className="mt-1 block text-xs font-medium text-[#963f34]">
                          {account.refundedAfterPayoutCount} refund after payout
                          {account.refundedAfterPayoutCount === 1 ? "" : "s"} to
                          review
                        </span>
                      ) : null}
                    </td>
                    <td className="px-4 py-4 font-medium">
                      {money(account.dueAmountMinor)}
                      <span className="mt-1 block text-xs font-normal text-muted-foreground">
                        {account.dueDesignCount} designs
                      </span>
                    </td>
                    <td className="px-4 py-4">
                      {money(account.paidAmountMinor)}
                    </td>
                    <td className="px-4 py-4">
                      <span className="block">{account.bankName}</span>
                      <span className="text-xs text-muted-foreground">
                        ending {account.accountNumberLast4}
                      </span>
                    </td>
                    <td className="px-4 py-4">
                      <Badge
                        variant={
                          account.status === "active" ? "secondary" : "outline"
                        }
                      >
                        {account.status}
                      </Badge>
                    </td>
                    <td className="px-5 py-4 text-right">
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={() => void openDetails(account.userId)}
                      >
                        Payout details
                      </Button>
                    </td>
                  </tr>
                ))}
                {!accounts.length ? (
                  <tr>
                    <td
                      colSpan={7}
                      className="px-5 py-10 text-center text-sm text-muted-foreground"
                    >
                      No engaged referral accounts match these filters.
                    </td>
                  </tr>
                ) : null}
              </tbody>
            </table>
          </div>
          <div className="flex items-center justify-between border-t border-border/60 px-5 py-3 text-xs text-muted-foreground">
            <span>
              Page {page} of {Math.max(1, Math.ceil(total / 25))}
            </span>
            <div className="flex gap-2">
              <Button
                size="sm"
                variant="outline"
                disabled={page <= 1}
                onClick={() => setPage((value) => value - 1)}
              >
                Previous
              </Button>
              <Button
                size="sm"
                variant="outline"
                disabled={page * 25 >= total}
                onClick={() => setPage((value) => value + 1)}
              >
                Next
              </Button>
            </div>
          </div>
        </Card>
      </section>
      {details ? (
        <section className="rounded-2xl border border-border bg-white p-5 sm:p-6">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <h2 className="text-lg font-semibold">
                Payout for {details.account.name}
              </h2>
              <p className="mt-1 text-sm text-muted-foreground">
                {details.account.email}
              </p>
            </div>
            <Button variant="ghost" size="sm" onClick={() => setDetails(null)}>
              Close
            </Button>
          </div>
          <div className="mt-5 grid gap-4 rounded-xl bg-[#f7f5f3] p-4 sm:grid-cols-4">
            <div>
              <p className="text-xs text-muted-foreground">Bank</p>
              <p className="mt-1 text-sm font-medium">
                {details.account.bankName}
              </p>
            </div>
            <div>
              <p className="text-xs text-muted-foreground">Account name</p>
              <p className="mt-1 text-sm font-medium">
                {details.account.accountName}
              </p>
            </div>
            <div>
              <p className="text-xs text-muted-foreground">Account number</p>
              <p className="mt-1 font-mono text-sm font-medium">
                {details.account.accountNumber}
              </p>
            </div>
            <div>
              <p className="text-xs text-muted-foreground">Balance due</p>
              <p className="mt-1 text-sm font-semibold">
                {money(details.account.dueAmountMinor)}
              </p>
              <p className="text-xs text-muted-foreground">
                {details.account.dueDesignCount} designs
              </p>
            </div>
          </div>
          <p className="mt-4 text-sm text-muted-foreground">
            Due balances are settled in full. Complete the transfer off platform
            before recording it here.
          </p>
          <div className="mt-4 grid gap-3 sm:grid-cols-2">
            <label className="space-y-1 text-xs font-medium">
              Transfer reference (optional)
              <Input
                value={reference}
                onChange={(event) => setReference(event.target.value)}
                maxLength={160}
              />
            </label>
            <label className="space-y-1 text-xs font-medium">
              Admin note (optional)
              <Input
                value={note}
                onChange={(event) => setNote(event.target.value)}
                maxLength={500}
              />
            </label>
          </div>
          <label className="mt-4 flex items-start gap-3 text-sm">
            <input
              type="checkbox"
              checked={transferConfirmed}
              onChange={(event) => setTransferConfirmed(event.target.checked)}
              className="mt-1 size-4 accent-[#274d45]"
            />
            <span>
              I have completed the manual transfer to the bank account shown
              above.
            </span>
          </label>
          <Button
            className="mt-4"
            disabled={!transferConfirmed || busy}
            onClick={() => void markPaid()}
          >
            {busy ? "Recording…" : "Mark current due balance as paid"}
          </Button>
          {details.payouts.length ? (
            <div className="mt-6 border-t border-border pt-4">
              <h3 className="text-sm font-semibold">Payout history</h3>
              <div className="mt-2 divide-y divide-border">
                {details.payouts.map((payout) => (
                  <div
                    key={payout.id}
                    className="flex justify-between gap-4 py-3 text-sm"
                  >
                    <span>
                      {money(payout.amountMinor)}
                      {payout.transferReference ? (
                        <span className="ml-2 text-xs text-muted-foreground">
                          Ref {payout.transferReference}
                        </span>
                      ) : null}
                    </span>
                    <span className="text-xs text-muted-foreground">
                      {payout.status} · {dateLabel(payout.paidAt)}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          ) : null}
        </section>
      ) : null}
    </div>
  );
}
