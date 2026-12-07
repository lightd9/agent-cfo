import Link from "next/link";
import GeometricBackground from "../ui/geometric-background";
import LandingMascot from "./landing-mascot";
import LegacySectionRedirect from "./legacy-section-redirect";
import ProductMenu from "./product-menu";
import styles from "./landing.module.css";

function Arrow({ className = "" }: { className?: string }) {
  return (
    <svg
      className={className}
      width="18"
      height="18"
      viewBox="0 0 24 24"
      fill="none"
      aria-hidden="true"
    >
      <path
        d="M5 12h14m-5-5 5 5-5 5"
        stroke="currentColor"
        strokeWidth="1.5"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

function Mark() {
  return (
    <svg
      width="27"
      height="27"
      viewBox="0 0 32 32"
      fill="none"
      aria-hidden="true"
    >
      <path
        d="M25 8.5a10.5 10.5 0 1 0 0 15"
        stroke="currentColor"
        strokeWidth="3.8"
        strokeLinecap="round"
      />
      <path
        d="M16 16h12m-6-6 6 6-6 6"
        stroke="currentColor"
        strokeWidth="3.8"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

function PolicyIcon({ kind }: { kind: "reserve" | "debt" | "stock" }) {
  return (
    <svg
      width="26"
      height="26"
      viewBox="0 0 28 28"
      fill="none"
      aria-hidden="true"
    >
      {kind === "reserve" ? (
        <>
          <path
            d="m14 3 9 4v7c0 5-9 11-9 11S5 19 5 14V7l9-4Z"
            stroke="currentColor"
            strokeWidth="1.5"
          />
          <path
            d="m10 14 3 3 5-6"
            stroke="currentColor"
            strokeWidth="1.5"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </>
      ) : kind === "debt" ? (
        <>
          <path
            d="M5 6h18M5 14h18M5 22h18"
            stroke="currentColor"
            strokeWidth="1.5"
          />
          <path
            d="m17 10-4 4 4 4M13 14h10"
            stroke="currentColor"
            strokeWidth="1.5"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </>
      ) : (
        <>
          <path
            d="M5 23V12h5v11M12 23V7h5v16M19 23V3h5v20"
            stroke="currentColor"
            strokeWidth="1.5"
            strokeLinejoin="round"
          />
        </>
      )}
    </svg>
  );
}

export default function LandingPage() {
  return (
    <div className={styles.landing}>
      <LegacySectionRedirect />
      <link
        rel="preload"
        href="/fonts/instrument-serif-latin.woff2"
        as="font"
        type="font/woff2"
        crossOrigin="anonymous"
      />
      <link
        rel="preload"
        href="/fonts/instrument-serif-italic-latin.woff2"
        as="font"
        type="font/woff2"
        crossOrigin="anonymous"
      />
      <a className={styles.skipLink} href="#landing-content">
        Skip to content
      </a>
      <header className={styles.header}>
        <div className={styles.headerInner}>
          <Link href="/" className={styles.brand} aria-label="Agent CFO home">
            <Mark />
            <span>Agent CFO</span>
          </Link>
          <nav className={styles.navigation} aria-label="Product navigation">
            <ProductMenu />
            <a href="#how-it-works">How it works</a>
            <Link href="/brief">Research brief</Link>
          </nav>
          <Link className={styles.headerButton} href="/overview">
            Open workspace
          </Link>
        </div>
      </header>
      <main id="landing-content">
        <section className={styles.hero} aria-labelledby="landing-title">
          <GeometricBackground className={styles.geometry} />
          <div className={styles.heroInner}>
            <div className={styles.heroCopy}>
              <h1 id="landing-title">
                An <em>agent</em> needs more
                <br className={styles.desktopBreak} /> than capital. It needs a
                CFO.
              </h1>
              <p className={styles.heroDescription}>
                Turn paid research into policy reserves,
                <br className={styles.desktopBreak} /> debt repayment and a
                test-stock treasury.
              </p>
              <div className={styles.heroActions}>
                <Link className={styles.primaryButton} href="/overview">
                  <span>Explore the treasury</span>
                  <span className={styles.buttonArrow}>
                    <Arrow />
                  </span>
                </Link>
                <a className={styles.secondaryButton} href="#how-it-works">
                  How it works
                </a>
              </div>
              <div className={styles.policyProof}>
                <p>Earn first. Allocate with intention.</p>
                <div className={styles.policyMarks}>
                  <div>
                    <PolicyIcon kind="reserve" />
                    <span>
                      <strong>50% reserve</strong>
                      <small>Policy earmark</small>
                    </span>
                  </div>
                  <div>
                    <PolicyIcon kind="debt" />
                    <span>
                      <strong>30% debt</strong>
                      <small>Repayment allocation</small>
                    </span>
                  </div>
                  <div>
                    <PolicyIcon kind="stock" />
                    <span>
                      <strong>20% stock</strong>
                      <small>Test-stock allocation</small>
                    </span>
                  </div>
                </div>
              </div>
            </div>
            <div className={styles.heroArtwork}>
              <LandingMascot />
            </div>
          </div>
        </section>
        <div className={styles.environmentLine}>
          <span className={styles.testDot} />
          <span>
            An experiment in Earn-to-Own. Base Sepolia test assets. Mainnet data
            is read-only.
          </span>
          <Link href="/mandate">
            View the mandate <Arrow />
          </Link>
        </div>
        <section
          className={styles.howSection}
          id="how-it-works"
          aria-labelledby="how-title"
        >
          <div className={styles.sectionIntro}>
            <span className={styles.eyebrow}>A SIMPLE MANDATE</span>
            <h2 id="how-title">
              Work earns.
              <br />
              <em>Policy decides.</em>
            </h2>
            <p>
              One verified brief payment. Three clear allocations. Every
              execution stays visible in the treasury.
            </p>
            <Link className={styles.textLink} href="/earnings">
              Follow the allocation <Arrow />
            </Link>
          </div>
          <div className={styles.steps}>
            <article>
              <span className={styles.stepNumber}>01</span>
              <div>
                <h3>Sell a useful brief.</h3>
                <p>
                  A $5 test-USDC x402 payment unlocks a template-based
                  educational research brief, with a receipt and payment
                  recovery.
                </p>
                <Link href="/brief">
                  Preview the brief <Arrow />
                </Link>
              </div>
            </article>
            <article>
              <span className={styles.stepNumber}>02</span>
              <div>
                <h3>Keep the mandate.</h3>
                <p>
                  Revenue creates a 50% policy reserve earmark, 30% debt
                  allocation and 20% test-stock allocation. Amounts stay pending
                  until eligible.
                </p>
                <Link href="/mandate">
                  Read the policy <Arrow />
                </Link>
              </div>
            </article>
            <article>
              <span className={styles.stepNumber}>03</span>
              <div>
                <h3>Review, then execute.</h3>
                <p>
                  See cash boundaries, borrowing limits and estimated outcomes
                  before an operator authorizes a treasury action.
                </p>
                <Link href="/overview">
                  Open the workspace <Arrow />
                </Link>
              </div>
            </article>
          </div>
        </section>
      </main>
      <footer className={styles.footer}>
        <Link href="/" className={styles.brand}>
          <Mark />
          <span>Agent CFO</span>
        </Link>
        <p>
          Test assets only. No issuer affiliation, real securities purchases or
          guaranteed reserve protection.
        </p>
        <Link className={styles.footerLink} href="/brief">
          Get the research brief <Arrow />
        </Link>
        <p className={styles.imageCredit}>
          Image:{" "}
          <a
            href="https://commons.wikimedia.org/wiki/File:Armillary_sphere-BHM_2094c-P6141298-white.jpg"
            target="_blank"
            rel="noreferrer"
          >
            Armillary sphere · Rama / Wikimedia Commons
          </a>{" "}
          ·{" "}
          <a
            href="https://creativecommons.org/licenses/by-sa/3.0/fr/deed.en"
            target="_blank"
            rel="noreferrer"
          >
            CC BY-SA 3.0 FR
          </a>
        </p>
      </footer>
    </div>
  );
}

