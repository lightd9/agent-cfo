import MetricsBand from "../../../components/workspace/metrics-band";
import HoldingsPanel from "../../../components/workspace/holdings-panel";
import CashBoundaries from "../../../components/workspace/cash-boundaries";
import AttentionPanel from "../../../components/workspace/attention-panel";
import CashflowPanel from "../../../components/workspace/cashflow-panel";
export default function OverviewPage() {
  return (
    <>
      <MetricsBand />
      <div className="overview-summary">
        <AttentionPanel />
        <CashBoundaries />
      </div>
      <div className="overview-layout">
        <HoldingsPanel />
        <CashflowPanel />
      </div>
    </>
  );
}
