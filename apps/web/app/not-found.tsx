import Link from "next/link";
export default function NotFound() {
  return (
    <main className="content-wrap">
      <span className="eyebrow">AGENT CFO / 404</span>
      <h1>Page not found</h1>
      <p>This address does not match an Agent CFO page.</p>
      <div className="page-actions">
        <Link className="button button-primary" href="/overview">
          Open treasury overview
        </Link>
        <Link className="button" href="/brief">
          Brief checkout & recovery
        </Link>
      </div>
    </main>
  );
}
