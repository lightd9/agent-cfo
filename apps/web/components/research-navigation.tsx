import Link from "next/link";
import BrandMark from "./brand-mark";
import styles from "../app/brief/research.module.css";

type ResearchPage = "checkout" | "read" | "receipt";

const links: Array<{ href: string; label: string; page: ResearchPage | null }> = [
  { href: "/brief", label: "Buy a research brief", page: "checkout" },
  { href: "/brief/read", label: "Read a purchased brief", page: "read" },
  { href: "/brief/receipt", label: "Receipt & recovery", page: "receipt" },
  { href: "/overview", label: "Operator workspace ↗", page: null },
];

export default function ResearchNavigation({ active }: { active: ResearchPage }) {
  return (
    <nav className={styles.navigation} aria-label="Agent CFO navigation">
      <Link href="/" className={styles.brand} aria-label="Agent CFO home">
        <BrandMark size={32} />
        <span>Agent CFO</span>
      </Link>
      <div className={styles.navigationLinks}>
        {links.map(({ href, label, page }) => (
          <Link
            key={href}
            href={href}
            className={page === active ? styles.activeNavigationLink : undefined}
            aria-current={page === active ? "page" : undefined}
          >
            {label}
          </Link>
        ))}
      </div>
    </nav>
  );
}
