import { useCallback, useEffect, useState } from "react";
import { ArrowDownCircle, ArrowUpCircle, Minus, Plus, RefreshCw } from "lucide-react";
import { getWallet, getWalletTransactions } from "../services/betting";
import BackButton from "../components/BackButton";
import { AddFundsModal, WithdrawModal } from "../components/WalletActions";

// Maps a few raw backend `reason` values to something a user reads
// comfortably, rather than a snake_case string. Anything not listed here
// falls back to the raw reason - better than hiding real unknown values.
const REASON_LABELS = {
  demo_topup: "Demo top-up",
  mpesa_sandbox_deposit: "M-Pesa deposit (sandbox)",
  bet_void_refund: "Bet voided - stake refunded",
  DEPOSIT: "M-Pesa deposit",
  WITHDRAWAL: "M-Pesa withdrawal",
  WITHDRAWAL_REVERSAL: "Withdrawal refunded",
};

function TransactionRow({ tx }) {
  const amount = Number(tx.amount ?? 0);
  const credit = amount >= 0;
  const when = tx.created_at ? new Date(tx.created_at) : null;
  // The backend already writes a human-readable description for most
  // entries (e.g. "M-Pesa withdrawal (sandbox) — KES 95.00 to be sent,
  // KES 5.00 tax.") - prefer that over guessing a label from the raw type.
  const label =
    tx.description ||
    REASON_LABELS[tx.reason] ||
    REASON_LABELS[tx.type] ||
    tx.reason ||
    tx.type ||
    (credit ? "Credit" : "Debit");

  return (
    <div className="flex items-center justify-between gap-3 border-b border-white/5 py-3 last:border-0">
      <div className="flex min-w-0 items-center gap-3">
        {credit ? (
          <ArrowDownCircle size={20} className="shrink-0 text-leaf" />
        ) : (
          <ArrowUpCircle size={20} className="shrink-0 text-signal" />
        )}
        <div className="min-w-0">
          <p className="truncate text-sm font-semibold text-chalk">{label}</p>
          {when && (
            <p className="text-xs text-chalk/50">
              {when.toLocaleDateString([], { day: "numeric", month: "short" })}{" "}
              {when.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}
            </p>
          )}
        </div>
      </div>
      <span className={`shrink-0 font-black tabular-nums ${credit ? "text-leaf" : "text-signal"}`}>
        {credit ? "+" : ""}
        {amount.toFixed(2)}
      </span>
    </div>
  );
}

export default function Wallet() {
  const [wallet, setWallet] = useState(null);
  const [transactions, setTransactions] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [showAddFunds, setShowAddFunds] = useState(false);
  const [showWithdraw, setShowWithdraw] = useState(false);

  const load = useCallback(async () => {
    try {
      setLoading(true);
      setError("");
      const [w, tx] = await Promise.all([getWallet(), getWalletTransactions()]);
      setWallet(w);
      setTransactions(tx);
    } catch (err) {
      console.error(err);
      setError(
        err?.status === 401
          ? "Sign in to see your wallet."
          : "We couldn't load your wallet right now."
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  return (
    <div className="space-y-5">
      <BackButton />
      <div className="flex items-start justify-between gap-3">
        <div>
          <h1 className="text-3xl font-black">Wallet</h1>
          <p className="mt-1 text-slate-400">
            Deposit via M-Pesa to fund your bets, or withdraw your balance back out - both run
            through Safaricom's Daraja sandbox.
          </p>
        </div>
        <div className="flex shrink-0 flex-wrap gap-2">
          <button
            onClick={() => setShowAddFunds(true)}
            className="flex items-center gap-2 rounded-xl bg-signal px-4 py-2 text-sm font-bold text-ink hover:opacity-90"
          >
            <Plus size={16} />
            Deposit
          </button>
          <button
            onClick={() => setShowWithdraw(true)}
            className="flex items-center gap-2 rounded-xl border border-white/10 bg-pitch px-4 py-2 text-sm font-bold text-chalk hover:border-signal/40"
          >
            <Minus size={16} />
            Withdraw
          </button>
          <button
            onClick={load}
            disabled={loading}
            className="flex items-center gap-2 rounded-xl bg-turf px-4 py-2 text-sm font-semibold hover:bg-line disabled:opacity-50"
          >
            <RefreshCw size={16} className={loading ? "animate-spin" : ""} />
          </button>
        </div>
      </div>

      {showAddFunds && (
        <AddFundsModal
          onClose={() => setShowAddFunds(false)}
          onDone={async () => {
            await load();
            setShowAddFunds(false);
          }}
        />
      )}

      {showWithdraw && (
        <WithdrawModal
          balance={wallet?.balance}
          onClose={() => setShowWithdraw(false)}
          onDone={async () => {
            await load();
            setShowWithdraw(false);
          }}
        />
      )}

      {loading && (
        <div className="rounded-2xl border border-white/10 bg-pitch p-6 text-center text-slate-300">
          Loading wallet...
        </div>
      )}

      {error && (
        <div className="rounded-2xl border border-red-500/30 bg-red-500/10 p-5 text-red-300">
          {error}
        </div>
      )}

      {!loading && !error && wallet && (
        <>
          <div className="rounded-2xl border border-white/10 bg-pitch p-6">
            <p className="text-xs font-semibold uppercase tracking-wide text-chalk/60">
              Available balance
            </p>
            <p className="mt-1 text-4xl font-black text-signal">
              KES {Number(wallet.balance ?? 0).toFixed(2)}
            </p>
            <p className="mt-3 text-xs text-chalk/50">
              Deposits and withdrawals both run through Safaricom's Daraja sandbox - real STK
              push and B2C payout requests, just against Safaricom's test environment rather
              than production, so no real money moves yet. "Demo top-up" under Deposit adds
              paper balance only, for quick testing without M-Pesa at all.
            </p>
          </div>

          <div className="rounded-2xl border border-white/10 bg-pitch p-5">
            <h2 className="mb-2 text-sm font-black uppercase tracking-wide text-chalk/70">
              Recent activity
            </h2>
            {transactions.length === 0 ? (
              <p className="py-6 text-center text-sm text-chalk/50">No transactions yet.</p>
            ) : (
              <div>
                {transactions.map((tx) => (
                  <TransactionRow key={tx.id ?? `${tx.created_at}-${tx.amount}`} tx={tx} />
                ))}
              </div>
            )}
          </div>
        </>
      )}
    </div>
  );
}
