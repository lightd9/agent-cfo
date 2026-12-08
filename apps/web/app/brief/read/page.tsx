import BriefLibrary from "../../../components/brief-library";
import GeometricBackground from "../../../components/ui/geometric-background";
import ResearchNavigation from "../../../components/research-navigation";
import styles from "../research.module.css";

export default function ReadingPage() {
  return (
    <main className={styles.page}>
      <GeometricBackground className={styles.geometry} />
      <ResearchNavigation active="read" />
      <header className={styles.pageIntro}>
        <p className={styles.eyebrow}>PURCHASED RESEARCH</p>
        <h1>Research reader</h1>
        <p>Start with the summary and key figures. Your payment receipt is one click away.</p>
      </header>
      <BriefLibrary />
    </main>
  );
}
