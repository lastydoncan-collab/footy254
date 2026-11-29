// Deposit / Withdraw modals, shared between the Wallet page and the Bet
// page's quick-access buttons, so both stay in sync and there's exactly
// one copy of this logic to fix when Daraja's behaviour changes.
import { useCallback, useEffect, useRef, useState } from "react";
import { Smartphone, X } from "lucide-react";
import {
  demoTopUp,
  initiateMpesaDeposit,
  getMpesaDepositStatus,
  initiateMpesaWithdrawal,
  getMpesaRequests,
} from "../services/betting";

const TOPUP_PRESETS = [100, 250, 500, 1000];
export const MIN_WITHDRAWAL_KES = 100;
export const WITHDRAWAL_TAX_RATE = 0.05;

function DemoTopUpTab({ onDone }) {
  const [amount, setAmount] = useState("500");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");

  async function handleSubmit() {
    setError("");
    const value = Number(amount);
    if (!value || value <= 0) {
      setError("Enter an amount greater than zero.");
      return;
    }
    setSubmitting(true);
    try {
      await demoTopUp(value);
      onDone();
    } catch (err) {
      setError(err?.message || "Could not add funds right now.");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div>
      <p className="mb-4 rounded-xl border border-gold/20 bg-gold/10 p-3 text-xs text-chalk/80">
        Instant, paper-money only - no real cash moves. Use this for quick testing.
      </p>

      <div className="mb-3 flex flex-wrap gap-2">
        {TOPUP_PRESETS.map((v) => (
          <button
            key={v}
            type="button"
            onClick={() => setAmount(String(v))}
            className={`rounded-lg px-3 py-1.5 text-sm font-bold transition ${
              Number(amount) === v ? "bg-signal text-ink" : "bg-turf text-chalk/70 hover:bg-line"
            }`}
          >
            {v}
          </button>
        ))}
      </div>

      <label className="block text-xs font-semibold uppercase tracking-wide text-chalk/60">
        Amount (KES)
      </label>
      <input
        type="number"
        min="1"
        value={amount}
        onChange={(e) => setAmount(e.target.value)}
        className="mt-1 w-full rounded-xl border border-white/10 bg-ink px-3 py-2 text-chalk outline-none focus:border-signal"
      />

      {error && (
        <p className="mt-2 rounded-lg border border-red-500/30 bg-red-500/10 p-2 text-xs text-red-300">
          {error}
        </p>
      )}

      <button
        type="button"
        disabled={submitting}
        onClick={handleSubmit}
        className="mt-4 w-full rounded-xl bg-signal px-4 py-2.5 text-sm font-bold text-ink hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-50"
      >
        {submitting ? "Adding..." : `Add KES ${amount || 0}`}
      </button>
    </div>
  );
}

// Polls /betting/wallet/mpesa/status/{id} every 3s, for up to 2 minutes,
// while the user responds to the STK prompt on their phone.
function useStkPolling(checkoutRequestId, onResolved) {
  const pollRef = useRef(null);

  useEffect(() => {
    if (!checkoutRequestId) return undefined;

    let attempts = 0;
    const MAX_ATTEMPTS = 40; // ~2 minutes at 3s intervals

    pollRef.current = setInterval(async () => {
      attempts += 1;
      try {
        const result = await getMpesaDepositStatus(checkoutRequestId);
        if (result.status && result.status !== "PENDING") {
          clearInterval(pollRef.current);
          onResolved(result);
        } else if (attempts >= MAX_ATTEMPTS) {
          clearInterval(pollRef.current);
          onResolved({ status: "TIMEOUT" });
        }
      } catch {
        // transient network error - keep polling, the interval will just
        // try again in 3s; only MAX_ATTEMPTS gives up for good.
      }
    }, 3000);

    return () => clearInterval(pollRef.current);
  }, [checkoutRequestId, onResolved]);
}

function MpesaDepositTab({ onDone }) {
  const [phone, setPhone] = useState("");
  const [amount, setAmount] = useState("500");
  const [stage, setStage] = useState("form"); // form | waiting | success | failed
  const [error, setError] = useState("");
  const [checkoutRequestId, setCheckoutRequestId] = useState(null);

  const handleResolved = useCallback(
    (result) => {
      if (result.status === "SUCCESS") {
        setStage("success");
        setTimeout(onDone, 1200);
      } else if (result.status === "TIMEOUT") {
        setError("No response yet - check your phone, or try again.");
        setStage("form");
      } else {
        setError(result.result_desc || "Payment was not completed.");
        setStage("failed");
      }
    },
    [onDone]
  );

  useStkPolling(stage === "waiting" ? checkoutRequestId : null, handleResolved);

  async function handleSubmit() {
    setError("");
    const value = Number(amount);
    if (!value || value <= 0) {
      setError("Enter an amount greater than zero.");
      return;
    }
    if (!phone.trim()) {
      setError("Enter the phone number to receive the STK prompt.");
      return;
    }
    setStage("waiting");
    try {
      const res = await initiateMpesaDeposit({ phone, amount: value });
      setCheckoutRequestId(res.CheckoutRequestID || res.checkout_request_id);
    } catch (err) {
      setError(err?.message || "Could not start the M-Pesa request.");
      setStage("form");
    }
  }

  if (stage === "waiting") {
    return (
      <div className="py-6 text-center">
        <div className="mx-auto mb-4 h-12 w-12 animate-spin rounded-full border-4 border-signal/20 border-t-signal" />
        <p className="font-bold text-chalk">Check your phone</p>
        <p className="mt-1 text-sm text-chalk/60">
          A payment prompt was sent to {phone}. Enter your M-Pesa PIN to complete it.
        </p>
        <p className="mt-3 text-xs text-chalk/40">Sandbox mode - no real money is charged.</p>
      </div>
    );
  }

  if (stage === "success") {
    return (
      <div className="py-6 text-center">
        <p className="text-3xl">✅</p>
        <p className="mt-2 font-bold text-chalk">Payment received</p>
        <p className="mt-1 text-sm text-chalk/60">Your wallet balance will update in a moment.</p>
      </div>
    );
  }

  return (
    <div>
      <p className="mb-4 rounded-xl border border-gold/20 bg-gold/10 p-3 text-xs text-chalk/80">
        This sends a REAL Safaricom STK Push through Daraja's sandbox - a genuine prompt will
        reach the phone number below. It's Safaricom's own test environment, so no real money is
        charged.
      </p>

      <label className="block text-xs font-semibold uppercase tracking-wide text-chalk/60">
        M-Pesa phone number
      </label>
      <input
        type="tel"
        placeholder="07XXXXXXXX"
        value={phone}
        onChange={(e) => setPhone(e.target.value)}
        className="mt-1 w-full rounded-xl border border-white/10 bg-ink px-3 py-2 text-chalk outline-none focus:border-signal"
      />

      <label className="mt-3 block text-xs font-semibold uppercase tracking-wide text-chalk/60">
        Amount (KES)
      </label>
      <input
        type="number"
        min="1"
        value={amount}
        onChange={(e) => setAmount(e.target.value)}
        className="mt-1 w-full rounded-xl border border-white/10 bg-ink px-3 py-2 text-chalk outline-none focus:border-signal"
      />

      {error && (
        <p className="mt-2 rounded-lg border border-red-500/30 bg-red-500/10 p-2 text-xs text-red-300">
          {error}
        </p>
      )}

      <button
        type="button"
        onClick={handleSubmit}
        className="mt-4 w-full rounded-xl bg-leaf px-4 py-2.5 text-sm font-bold text-ink hover:opacity-90"
      >
        Send STK Push
      </button>
    </div>
  );
}

// Withdrawals resolve via Safaricom's async B2C callback, not the request
// response, so there's no per-id status endpoint to poll the way deposits
// have one - instead this re-fetches the full mpesa-requests list and
// watches for the one matching requestId to leave PENDING.
function useWithdrawalPolling(requestId, onResolved) {
  const pollRef = useRef(null);

  useEffect(() => {
    if (!requestId) return undefined;

    let attempts = 0;
    const MAX_ATTEMPTS = 40; // ~2 minutes at 3s intervals

    pollRef.current = setInterval(async () => {
      attempts += 1;
      try {
        const requests = await getMpesaRequests();
        const match = requests.find((r) => r.id === requestId);
        if (match && match.status && match.status !== "PENDING") {
          clearInterval(pollRef.current);
          onResolved(match);
        } else if (attempts >= MAX_ATTEMPTS) {
          clearInterval(pollRef.current);
          onResolved({ status: "TIMEOUT" });
        }
      } catch {
        // transient network error - keep polling, the interval will just
        // try again in 3s; only MAX_ATTEMPTS gives up for good.
      }
    }, 3000);

    return () => clearInterval(pollRef.current);
  }, [requestId, onResolved]);
}

function WithdrawTab({ balance, onDone }) {
  const [phone, setPhone] = useState("");
  const [amount, setAmount] = useState(String(MIN_WITHDRAWAL_KES));
  const [stage, setStage] = useState("form"); // form | waiting | success | failed
  const [error, setError] = useState("");
  const [requestId, setRequestId] = useState(null);

  const handleResolved = useCallback(
    (result) => {
      if (result.status === "COMPLETED") {
        setStage("success");
        setTimeout(onDone, 1200);
      } else if (result.status === "TIMEOUT") {
        setError("Still processing - check back shortly; your balance updates automatically.");
        setStage("form");
      } else {
        setError(result.failure_reason || "The withdrawal failed; your balance was refunded.");
        setStage("failed");
      }
    },
    [onDone]
  );

  useWithdrawalPolling(stage === "waiting" ? requestId : null, handleResolved);

  const value = Number(amount) || 0;
  const netPreview = (value * (1 - WITHDRAWAL_TAX_RATE)).toFixed(2);

  async function handleSubmit() {
    setError("");
    if (!value || value < MIN_WITHDRAWAL_KES) {
      setError(`Minimum withdrawal is KES ${MIN_WITHDRAWAL_KES}.`);
      return;
    }
    if (!phone.trim()) {
      setError("Enter the M-Pesa number to receive the payout.");
      return;
    }
    if (balance != null && value > Number(balance)) {
      setError("That's more than your available balance.");
      return;
    }
    setStage("waiting");
    try {
      const res = await initiateMpesaWithdrawal({ phone, amount: value });
      setRequestId(res.id);
    } catch (err) {
      setError(err?.message || "Could not start the withdrawal.");
      setStage("form");
    }
  }

  if (stage === "waiting") {
    return (
      <div className="py-6 text-center">
        <div className="mx-auto mb-4 h-12 w-12 animate-spin rounded-full border-4 border-signal/20 border-t-signal" />
        <p className="font-bold text-chalk">Sending your payout</p>
        <p className="mt-1 text-sm text-chalk/60">
          KES {netPreview} is on its way to {phone}. This can take a moment to confirm.
        </p>
        <p className="mt-3 text-xs text-chalk/40">Sandbox mode - no real money moves.</p>
      </div>
    );
  }

  if (stage === "success") {
    return (
      <div className="py-6 text-center">
        <p className="mt-2 font-bold text-chalk">Withdrawal sent</p>
        <p className="mt-1 text-sm text-chalk/60">Your wallet balance will update in a moment.</p>
      </div>
    );
  }

  return (
    <div>
      <p className="mb-4 rounded-xl border border-gold/20 bg-gold/10 p-3 text-xs text-chalk/80">
        Sends a real Safaricom B2C payout through Daraja's sandbox - minimum KES{" "}
        {MIN_WITHDRAWAL_KES}. A 5% withdrawal tax applies, deducted from the amount you enter
        (not added on top). The full amount is held from your wallet the moment you submit this,
        and refunded automatically if the payout doesn't go through.
      </p>

      <label className="block text-xs font-semibold uppercase tracking-wide text-chalk/60">
        M-Pesa phone number
      </label>
      <input
        type="tel"
        placeholder="07XXXXXXXX"
        value={phone}
        onChange={(e) => setPhone(e.target.value)}
        className="mt-1 w-full rounded-xl border border-white/10 bg-ink px-3 py-2 text-chalk outline-none focus:border-signal"
      />

      <label className="mt-3 block text-xs font-semibold uppercase tracking-wide text-chalk/60">
        Amount (KES)
      </label>
      <input
        type="number"
        min={MIN_WITHDRAWAL_KES}
        value={amount}
        onChange={(e) => setAmount(e.target.value)}
        className="mt-1 w-full rounded-xl border border-white/10 bg-ink px-3 py-2 text-chalk outline-none focus:border-signal"
      />

      {value > 0 && (
        <p className="mt-2 text-xs text-chalk/50">
          You'll receive <span className="font-bold text-chalk/80">KES {netPreview}</span> after
          the 5% tax ({(value * WITHDRAWAL_TAX_RATE).toFixed(2)}).
        </p>
      )}

      {error && (
        <p className="mt-2 rounded-lg border border-red-500/30 bg-red-500/10 p-2 text-xs text-red-300">
          {error}
        </p>
      )}

      <button
        type="button"
        onClick={handleSubmit}
        className="mt-4 w-full rounded-xl bg-signal px-4 py-2.5 text-sm font-bold text-ink hover:opacity-90"
      >
        Withdraw KES {amount || 0}
      </button>
    </div>
  );
}

export function WithdrawModal({ balance, onClose, onDone }) {
  return (
    <div className="fixed inset-0 z-[80] flex items-center justify-center p-4">
      <button
        type="button"
        aria-label="Close"
        onClick={onClose}
        className="absolute inset-0 bg-black/60 backdrop-blur-sm"
      />
      <div className="relative z-10 w-full max-w-sm rounded-2xl border border-white/10 bg-pitch p-5">
        <div className="mb-3 flex items-center justify-between">
          <h2 className="text-lg font-black text-chalk">Withdraw</h2>
          <button
            type="button"
            onClick={onClose}
            className="rounded-full p-1.5 text-chalk/60 hover:bg-white/10 hover:text-chalk"
          >
            <X size={18} />
          </button>
        </div>

        <WithdrawTab balance={balance} onDone={onDone} />
      </div>
    </div>
  );
}

export function AddFundsModal({ onClose, onDone }) {
  const [tab, setTab] = useState("mpesa");

  return (
    <div className="fixed inset-0 z-[80] flex items-center justify-center p-4">
      <button
        type="button"
        aria-label="Close"
        onClick={onClose}
        className="absolute inset-0 bg-black/60 backdrop-blur-sm"
      />
      <div className="relative z-10 w-full max-w-sm rounded-2xl border border-white/10 bg-pitch p-5">
        <div className="mb-3 flex items-center justify-between">
          <h2 className="text-lg font-black text-chalk">Deposit</h2>
          <button
            type="button"
            onClick={onClose}
            className="rounded-full p-1.5 text-chalk/60 hover:bg-white/10 hover:text-chalk"
          >
            <X size={18} />
          </button>
        </div>

        <div className="mb-4 flex gap-1 rounded-xl bg-ink/60 p-1">
          <button
            type="button"
            onClick={() => setTab("mpesa")}
            className={`flex flex-1 items-center justify-center gap-1.5 rounded-lg py-2 text-xs font-bold transition ${
              tab === "mpesa" ? "bg-leaf text-ink" : "text-chalk/60"
            }`}
          >
            <Smartphone size={14} />
            M-Pesa (sandbox)
          </button>
          <button
            type="button"
            onClick={() => setTab("demo")}
            className={`flex-1 rounded-lg py-2 text-xs font-bold transition ${
              tab === "demo" ? "bg-signal text-ink" : "text-chalk/60"
            }`}
          >
            Demo top-up
          </button>
        </div>

        {tab === "mpesa" ? (
          <MpesaDepositTab onDone={onDone} />
        ) : (
          <DemoTopUpTab onDone={onDone} />
        )}
      </div>
    </div>
  );
}
