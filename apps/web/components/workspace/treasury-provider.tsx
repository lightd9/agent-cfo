"use client";

import {
  createContext,
  useContext,
  useCallback,
  useEffect,
  useRef,
  useState,
} from "react";
import {
  matchesReviewedRequest,
  reviewExecutionReason,
  sameAllocationPosition,
  reviewedExecutionBody,
  mandateExecutionReason,
} from "../../lib/transaction-review";
import { call, ServiceError, type ConfirmedAction } from "../../lib/treasury-service";
import { useLedger } from "./use-ledger";
import { allocationEstimate } from "../../../../packages/cfo/src/allocation-preview";
import { deriskRepayment, isDeriskReview } from "../../../../packages/cfo/src/derisk";

export const EXPLORER = "https://sepolia.basescan.org";

type Position = {
  pendingExecution?: {
    kind: string;
    amountUsdc: number;
    txHash: string | null;
    createdAt: string;
  } | null;
  borrowCapacityUsdc?: number;
  maxAgentLtvBps?: number;
  maxBorrowUsdc?: number;
  reserveFloorUsdc?: number;
  borrowingFeedStale?: boolean;
  hubLiquidityUsdc?: number | null;
  eligibleCashUsdc?: number | null;
  collateralUsdc: number;
  debtUsdc: number;
  cashUsdc: number;
  walletUsdc?: number | null;
  tNvdacWalletRaw?: string | null;
  tNvdacWalletUi?: number | null;
  tNvdacWalletValueUsdc?: number | null;
  tNvdacUiMultiplier?: number | null;
  reserveUsdc: number;
  protectedPendingPaymentUsdc?: number;
  protectedCashUsdc?: number;
  lastConfirmedSale?: {
    ts: number;
    amountUsdc: number;
    txHash?: string;
    execution: "testnet" | "simulation";
    artifactId?: string;
    artifactHash?: string;
  } | null;
  pendingDebtRepaymentUsdc?: number;
  pendingStockUsdc?: number;
  spentTodayUsdc: number;
  revenueTotalUsdc: number;
  ltvBps: number;
  ltvPct: number;
  healthFactor: number | null;
  borrowApyPct: number;
  interestPerDayUsdc: number;
  dataSource?: "onchain" | "simulation" | "unavailable";
  nav?: {
    navPriceUsd?: number;
    updatedAt?: string;
    multiplier?: number;
  } | null;
  weekendFreeze?: boolean;
  weekendBorrowPaused?: boolean;
  weekendDeriskWindow?: boolean;
  vaultBorrowPaused?: boolean;
  mirroredFeedUpdatedAt?: number | null;
  mirroredFeedStale?: boolean;
  valuationSource?: string | null;
};
type Health = {
  apiVersion?: number;
  agentWallet?: string | null;
  treasuryAddress?: string | null;
  operatorWallet?: string | null;
  ownerWallet?: string | null;
  mandateEnforced?: boolean;
  mandateError?: string | null;
  executionReady?: boolean;
  vaultBorrowPaused?: boolean;
  maxAgentLtvBps?: number;
  maxBorrowUsdc?: number;
  reserveFloorUsdc?: number;
  mode: string;
  chainId: number;
  testUsdc: string;
  tNvdac: string | null;
  testLendingHub: string | null;
  mirroredNavFeed: string | null;
  testStockDesk?: string | null;
  testnetConfigured: boolean;
  stockDeskConfigured?: boolean;
  payToMatchesAgent?: boolean;
  mutationAuthenticationConfigured?: boolean;
  accountingHealthy?: boolean;
  autonomy?: {
    enabled: boolean;
    running?: boolean;
    lastObservedAt?: string | null;
    lastAction?: string | null;
    lastError?: string | null;
  };
};
type StressRow = {
  ltvUnbounded?: boolean;
  dropPct: number;
  ltvPct?: number;
  ltvBps?: number;
  healthFactor?: number | null;
};

export const usd = (value: number | null | undefined) =>
  value == null || !Number.isFinite(value)
    ? "Unavailable"
    : `$${value.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
export const shortAddr = (value: string) =>
  `${value.slice(0, 6)}…${value.slice(-4)}`;
export const shortTx = (value: string) =>
  `${value.slice(0, 10)}…${value.slice(-6)}`;
export const fmtTime = (value: string) =>
  new Date(value).toLocaleString("en-GB", {
    day: "2-digit",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
  });
function useTreasuryState() {
  const submitting = useRef(false);
  const reviewSequence = useRef(0);
  const reviewHeading = useRef<HTMLHeadingElement>(null);
  const errorBanner = useRef<HTMLDivElement>(null);
  const [pos, setPos] = useState<Position | null>(null);
  const activity = useLedger();
  const { refreshLedger } = activity;
  const [health, setHealth] = useState<Health | null>(null);
  const [stress, setStress] = useState<StressRow[]>([]);
  const [status, setStatus] = useState("");
  const [statusError, setStatusError] = useState(false);
  const [connectionError, setConnectionError] = useState("");
  const [review, setReview] = useState<{
    label: string;
    path: string;
    body?: unknown;
    position?: Position;
  } | null>(null);
  const [stockQuote, setStockQuote] = useState<{
    quotedAt: string;
    quoteId: string;
    expiresAt: string;
    position: Position;
    estimate: ReturnType<typeof allocationEstimate>;
    stock: { eligible: boolean; reason: string; stockRaw: string };
    stockAmountUsdc: number;
  } | null>(null);
  const [operationHistory, setOperationHistory] = useState<string[]>([]);
  const [operation, setOperation] = useState("");
  const [confirmedActions, setConfirmedActions] = useState<ConfirmedAction[]>(
    [],
  );
  const [busy, setBusy] = useState("");
  const [amount, setAmount] = useState(0);
  const [repayAmount, setRepayAmount] = useState(0);
  const [actionTab, setActionTab] = useState<"borrow" | "repay">("borrow");
  const [reviewClock, setReviewClock] = useState(Date.now());
  useEffect(() => {
    setReviewClock(Date.now());
    if (!review || !stockQuote) return;
    const timer = setInterval(() => setReviewClock(Date.now()), 1000);
    return () => clearInterval(timer);
  }, [review, stockQuote]);
  const [reviewError, setReviewError] = useState("");
  const [stressView, setStressView] = useState<"current" | "illustrative">(
    "current",
  );
  const [operatorToken, setOperatorToken] = useState("");
  const [lastSynced, setLastSynced] = useState<Date | null>(null);
  useEffect(() => {
    if (review) reviewHeading.current?.focus();
  }, [review]);
  useEffect(() => {
    if (statusError && status) errorBanner.current?.focus();
  }, [statusError, status]);

  const refresh = useCallback(async () => {
    try {
      const [healthResult, positionResult, ledgerResult, riskResult] =
        await Promise.allSettled([
          call("/health"),
          call("/position"),
          refreshLedger(),
          call("/risk"),
        ]);
      if (healthResult.status === "fulfilled") setHealth(healthResult.value);
      if (
        healthResult.status === "fulfilled" &&
        healthResult.value.apiVersion !== 2
      )
        throw new Error(
          "Connected agent service is out of date. Restart the API from this worktree before enabling payments or treasury actions.",
        );
      if (positionResult.status === "rejected") throw positionResult.reason;
      if (riskResult.status === "rejected") throw riskResult.reason;
      if (healthResult.status === "rejected") throw healthResult.reason;
      if (ledgerResult.status === "rejected") throw ledgerResult.reason;
      const [h, p, r] = [
        healthResult.value,
        positionResult.value,
        riskResult.value,
      ];
      if (h.mode === "testnet" && p.dataSource !== "onchain")
        throw new Error(
          "Testnet position is not verified by the current chain adapter. Treasury actions are paused.",
        );
      setHealth(h);
      setPos(p);
      setStress(Array.isArray(r.stress) ? r.stress : []);
      setConnectionError("");
      setLastSynced(new Date());
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      setConnectionError(message);
    }
  }, [refreshLedger]);

  useEffect(() => {
    try {
      setOperation(localStorage.getItem("agent-cfo:last-operation") ?? "");
    } catch {
      setOperation(
        "Browser storage unavailable; server journal and activity remain authoritative.",
      );
    }
    try {
      setOperationHistory(
        JSON.parse(localStorage.getItem("agent-cfo:operation-history") ?? "[]"),
      );
    } catch {}
    try {
      const saved = JSON.parse(
        localStorage.getItem("agent-cfo:confirmed-actions") ?? "[]",
      );
      if (Array.isArray(saved))
        setConfirmedActions(
          saved.filter(
            (item) =>
              typeof item.kind === "string" &&
              (item.amountUsdc === undefined ||
                Number.isFinite(item.amountUsdc)) &&
              /^0x[0-9a-fA-F]{64}$/.test(item.txHash),
          ),
        );
    } catch {}
    void refresh();
    const timer = setInterval(() => void refresh(), 15000);
    return () => clearInterval(timer);
  }, [refresh]);

  async function act(
    label: string,
    path: string,
    body?: unknown,
    confirmed = false,
  ) {
    if (!confirmed) {
      const sequence = ++reviewSequence.current;
      setReviewError("");
      setStockQuote(null);
      const derisk = path === "/friday-derisk" && pos ? deriskRepayment({ ...pos, maxAgentLtvBps: Math.min(4000, pos.maxAgentLtvBps ?? health?.maxAgentLtvBps ?? 4000) }) : null;
      setReview({ label, path, body: derisk ? { targetLtvBps: derisk.targetLtvBps, maxRepaymentUsdc: derisk.maxRepaymentUsdc } : body,
        ...(derisk && pos ? { position: { ...pos } } : {}) });
      if (path === "/treasury/allocate") {
        try {
          const quote = await call("/treasury/quote");
          if (
            !quote.position ||
            quote.position.walletUsdc == null ||
            !quote.estimate ||
            typeof quote.quoteId !== "string" || !quote.quoteId ||
            !Number.isFinite(new Date(quote.expiresAt).getTime()) ||
            !Number.isFinite(new Date(quote.quotedAt).getTime())
          ) {
            throw new Error("Allocation quote snapshot unavailable.");
          }
          if (sequence === reviewSequence.current) {
            setPos((current) => ({ ...current, ...quote.position }));
            setStockQuote(quote);
          }
        } catch {
          if (sequence === reviewSequence.current)
            setReviewError(
              "Allocation quote unavailable. Cancel and refresh the review to retry.",
            );
        }
      }
      return;
    }
    if (
      !matchesReviewedRequest(review, { label, path, body }) ||
      submitting.current
    )
      return;
    const confirmationReason = reviewExecutionReason(review, {
      ...reviewContext,
      allocationQuoteExpired:
        !!stockQuote &&
        Date.now() >= new Date(stockQuote.expiresAt).getTime(),
    });
    if (confirmationReason) {
      setReviewError(confirmationReason);
      return;
    }
    submitting.current = true;
    setReview(null);
    setConfirmedActions([]);
    setOperation(
      `${label}: request in progress. Confirmation has not yet been reported.`,
    );
    const preparing = `${new Date().toISOString()} · ${label}: request started; outcome awaits service reconciliation.`;
    try {
      localStorage.setItem("agent-cfo:last-operation", preparing);
      localStorage.removeItem("agent-cfo:confirmed-actions");
    } catch {
      submitting.current = false;
      setOperation(
        "Browser storage unavailable. Enable storage before submitting a treasury request. No request was sent.",
      );
      return;
    }
    setBusy(label);
    setStatus(`${label}…`);
    setStatusError(false);
    try {
      const requestBody = reviewedExecutionBody({ label, path, body }, stockQuote);
      const result = await call(path, requestBody, operatorToken);
      const confirmed: ConfirmedAction[] = (
        result.executions ??
        (result.txHash ? [{ kind: label, txHash: result.txHash }] : [])
      ).filter((item: ConfirmedAction) =>
        /^0x[0-9a-fA-F]{64}$/.test(item.txHash),
      );
      setConfirmedActions(confirmed);
      try {
        localStorage.setItem(
          "agent-cfo:confirmed-actions",
          JSON.stringify(confirmed),
        );
      } catch {
        /* Confirmed ledger remains available from the service. */
      }
      if (result.txHash)
        setStatus(`${label} confirmed · ${shortTx(result.txHash)}`);
      else if (result.executions?.length)
        setStatus(
          `${label} complete · ${result.executions.length} onchain action(s)`,
        );
      else setStatus(result.message ?? `${label} complete`);
      if (result.scenario)
        setStatus(
          `${result.action} Health factor after scenario: ${result.scenario.healthFactor?.toFixed(2) ?? "—"}.`,
        );
      setOperation(
        `${label}: service returned successfully. ${result.stockPendingReason ?? ""} Confirmed actions appear in the audit trail below.`,
      );
      localStorage.setItem(
        "agent-cfo:last-operation",
        `${label}: service returned successfully. ${result.stockPendingReason ?? ""} Reconcile confirmed actions in the audit trail.`,
      );
      await refresh();
    } catch (error) {
      if (error instanceof ServiceError && error.executions.length) {
        setConfirmedActions(error.executions);
        try {
          localStorage.setItem(
            "agent-cfo:confirmed-actions",
            JSON.stringify(error.executions),
          );
        } catch {}
      }
      const failure = `${label}: ${error instanceof Error ? error.message : String(error)}. Check activity before retrying; a request failure does not prove no transaction occurred.`;
      setOperation(failure);
      try {
        localStorage.setItem("agent-cfo:last-operation", failure);
      } catch {}
      setStatus(failure);
      setStatusError(true);
      await refresh();
    } finally {
      try {
        const record = `${new Date().toISOString()} · ${localStorage.getItem("agent-cfo:last-operation") ?? label}`;
        const history = [record, ...operationHistory].slice(0, 50);
        setOperationHistory(history);
        localStorage.setItem(
          "agent-cfo:operation-history",
          JSON.stringify(history),
        );
      } catch {
        /* Server journal remains authoritative when browser storage fails. */
      }
      submitting.current = false;
      setBusy("");
    }
  }

  async function reconcileTreasury() {
    if (!pos?.pendingExecution || submitting.current || busy || !health || health.apiVersion !== 2) return;
    if (health.mutationAuthenticationConfigured && !operatorToken) {
      setStatus('Enter the operator access token before reconciling the original transaction.'); setStatusError(true); return;
    }
    submitting.current = true; setBusy('Reconcile original transaction'); setStatusError(false);
    setStatus('Checking the original signed transaction and its receipt…');
    try {
      const result = await call('/treasury/reconcile', {}, operatorToken);
      const message = result.message ?? 'Original transaction reconciliation completed. Inspect the refreshed activity and position.';
      setOperation(message); setStatus(message);
      try { localStorage.setItem('agent-cfo:last-operation', message); } catch { /* The service journal remains authoritative. */ }
    } catch (cause) {
      setStatus(cause instanceof Error ? cause.message : 'The original transaction remains unresolved. Retry reconciliation when the service is available.');
      setStatusError(true);
    } finally { await refresh(); submitting.current = false; setBusy(''); }
  }

  const ltv =
    pos && pos.collateralUsdc <= 0 && pos.debtUsdc > 0
      ? Infinity
      : (pos?.ltvPct ?? 0);
  const projectedDebt = (pos?.debtUsdc ?? 0) + amount;
  const projectedLtv =
    pos && pos.collateralUsdc > 0
      ? (projectedDebt / pos.collateralUsdc) * 100
      : projectedDebt > 0
        ? Infinity
        : 0;
  const maxLtvPct = Math.min(4000, pos?.maxAgentLtvBps ?? health?.maxAgentLtvBps ?? 4000) / 100;
  const maxBorrowUsdc = Math.min(500, pos?.maxBorrowUsdc ?? health?.maxBorrowUsdc ?? 500);
  const reserveFloorUsdc = Math.max(20, pos?.reserveFloorUsdc ?? health?.reserveFloorUsdc ?? 20);
  const overLimit = projectedLtv > maxLtvPct || projectedDebt > maxBorrowUsdc;
  const reserveTarget = reserveFloorUsdc;
  const reserveCoverage = Math.min(
    100,
    ((pos?.reserveUsdc ?? 0) / reserveTarget) * 100,
  );
  const navTime = pos?.mirroredFeedUpdatedAt
    ? new Date(pos.mirroredFeedUpdatedAt * 1000)
    : pos?.nav?.updatedAt
      ? new Date(pos.nav.updatedAt)
      : null;
  const navAgeHours = navTime
    ? Math.max(0, (Date.now() - navTime.getTime()) / 3_600_000)
    : null;
  const navStale = navAgeHours !== null && navAgeHours > 80;
  const snapshotStale = !!connectionError && !!pos;
  const totalEarned = pos?.revenueTotalUsdc ?? null;
  const totalRepaid = activity.ledgerTotals?.repaidUsdc ?? null;
  const isTestnet = health?.mode === "testnet";
  const mandateError = mandateExecutionReason(health);
  const vaultBorrowPaused = !!(health?.vaultBorrowPaused || pos?.vaultBorrowPaused);
  const actionsLocked = Boolean(
    mandateError ||
    pos?.pendingExecution ||
    !pos ||
    connectionError ||
    health?.apiVersion !== 2 ||
    (isTestnet && pos?.dataSource !== "onchain") ||
    (isTestnet && health?.mutationAuthenticationConfigured && !operatorToken),
  );
  const repayMaximum =
    pos?.walletUsdc == null
      ? 0
      : Math.max(0, Math.min(pos.debtUsdc, pos.walletUsdc - pos.reserveUsdc));
  const actionReason = pos?.pendingExecution
    ? "An unresolved transaction must be reconciled before new actions. Refresh data and inspect the transaction record."
    : mandateError
      ? mandateError
    : busy
      ? "Another treasury request is in progress."
      : connectionError
        ? "Synchronization failed. Refresh data before executing."
        : !health
          ? "Connecting to the service."
          : !isTestnet
            ? "Treasury execution requires Base Sepolia testnet mode."
            : actionsLocked
              ? "Enter your operator access token and connect a verified position to enable actions."
              : "";
  const pendingDebt = pos?.pendingDebtRepaymentUsdc ?? 0;
  const pendingStock = pos?.pendingStockUsdc ?? 0;
  const reviewPosition =
    review?.path === "/treasury/allocate"
      ? (stockQuote?.position ?? null)
      : (review?.position ?? pos);
  const allocation = stockQuote?.estimate ?? null;
  const reviewAmount = Number(
    (review?.body as { amountUsdc?: number })?.amountUsdc ?? 0,
  );
  const reviewRepayment =
    review?.path === "/treasury/allocate"
      ? (allocation?.repayment ?? 0)
      : review?.path === "/friday-derisk"
        ? (isDeriskReview(review.body) ? review.body.maxRepaymentUsdc : 0)
        : review?.path === "/repay"
          ? Math.min(reviewAmount, repayMaximum)
          : 0;
  const stockQuoteExpired =
    !!stockQuote &&
    Math.max(reviewClock, Date.now()) >= new Date(stockQuote.expiresAt).getTime();
  const deRiskUnderfunded =
    review?.path === "/friday-derisk" && !!pos && deriskRepayment(pos).repaymentUsdc > repayMaximum;
  const reviewDebtAfter = reviewPosition
    ? Math.max(
        0,
        reviewPosition.debtUsdc +
          (review?.path === "/borrow" ? reviewAmount : -(review?.path === "/friday-derisk" ? deriskRepayment(reviewPosition).repaymentUsdc : reviewRepayment)),
      )
    : null;
  const reviewStockRaw = (review?.body as { stockRaw?: string })?.stockRaw;
  const reviewStockValue = review?.path === "/treasury/supply" && reviewStockRaw && reviewPosition?.tNvdacWalletRaw && reviewPosition.tNvdacWalletValueUsdc != null
    ? Number(reviewStockRaw) / Number(reviewPosition.tNvdacWalletRaw) * reviewPosition.tNvdacWalletValueUsdc
    : null;
  const reviewCollateralAfter = reviewPosition
    ? reviewPosition.collateralUsdc + (review?.path === "/treasury/supply" ? reviewStockValue ?? 0 : 0)
    : null;
  const allocationQuoteChanged =
    !!stockQuote && !!pos && !sameAllocationPosition(stockQuote.position, pos);
  const reviewContext = {
    actionReason,
    isTestnet,
    position: pos ? { ...pos, vaultBorrowPaused, maxAgentLtvBps: maxLtvPct * 100, maxBorrowUsdc, reserveFloorUsdc } : null,
    payToMatchesAgent: health?.payToMatchesAgent,
    allocationQuoteReady: !!stockQuote,
    allocationQuoteExpired: stockQuoteExpired,
    allocationQuoteChanged,
  };
  const reviewBlockedReason = reviewExecutionReason(review, reviewContext);
  return {
    pos,
    ...activity,
    health,
    stress,
    status,
    statusError,
    connectionError,
    review,
    stockQuote,
    operationHistory,
    operation,
    confirmedActions,
    busy,
    amount,
    repayAmount,
    actionTab,
    reviewClock,
    reviewError,
    stressView,
    operatorToken,
    lastSynced,
    refresh,
    act,
    reconcileTreasury,
    ltv,
    projectedDebt,
    projectedLtv,
    overLimit,
    maxLtvPct,
    maxBorrowUsdc,
    reserveFloorUsdc,
    reserveTarget,
    reserveCoverage,
    navTime,
    navStale,
    snapshotStale,
    totalEarned,
    totalRepaid,
    isTestnet,
    actionsLocked,
    vaultBorrowPaused,
    repayMaximum,
    actionReason,
    pendingDebt,
    pendingStock,
    allocation,
    reviewAmount,
    reviewRepayment,
    stockQuoteExpired,
    deRiskUnderfunded,
    reviewDebtAfter,
    reviewStockRaw,
    reviewStockValue,
    reviewCollateralAfter,
    reviewPosition,
    reviewBlockedReason,
    reviewHeading,
    errorBanner,
    reviewSequence,
    setReview,
    setStatus,
    setStressView,
    setOperatorToken,
    setAmount,
    setRepayAmount,
    setActionTab,
  };
}

const TreasuryContext = createContext<ReturnType<
  typeof useTreasuryState
> | null>(null);
export function TreasuryProvider({ children }: { children: React.ReactNode }) {
  const treasury = useTreasuryState();
  return (
    <TreasuryContext.Provider value={treasury}>
      {children}
    </TreasuryContext.Provider>
  );
}
export function useTreasury() {
  const context = useContext(TreasuryContext);
  if (!context)
    throw new Error("Treasury components require the workspace provider.");
  return context;
}
