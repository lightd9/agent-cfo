import BriefLibrary from "../../../components/brief-library";
import GeometricBackground from "../../../components/ui/geometric-background";
import ResearchNavigation from "../../../components/research-navigation";
import styles from "../research.module.css";

export default function ReceiptPage() {
  return (
    <main className={styles.page}>
      <GeometricBackground className={styles.geometry} />
      <ResearchNavigation active="receipt" />
      <header className={styles.pageIntro}>
        <p className={styles.eyebrow}>PAYMENT RECORDS</p>
        <h1>Payment receipt</h1>
        <p>One purchase, one settlement record. Restore your report here if you need it.</p>
      </header>
      <BriefLibrary receiptOnly />
    </main>
  );
}
