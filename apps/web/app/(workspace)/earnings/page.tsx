import EarningsPanel from "../../../components/workspace/earnings-panel";
import CashflowPanel from "../../../components/workspace/cashflow-panel";
export default function Page() {
  return (
    <div className="page-grid">
      <EarningsPanel />
      <CashflowPanel />
    </div>
  );
}
