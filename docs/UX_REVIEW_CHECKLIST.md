# UX review — implementation and evidence

All 19 original requirements remain in scope. This document distinguishes implemented behavior from verification limits.

| # | Implementation | Evidence / limits |
|---|---|---|
| 1 | Compact Treasury overview; wallet cash and policy reserve lead the metric band; freshness and attention above holdings; explicit cash boundaries | Desktop/mobile browser inspected; synchronized current simulation inspected |
| 2 | Operator workspace separate from `/brief`, `/brief/read`, `/brief/receipt`; buyer and recipient shown before signing | Production routes built; wallet account-change regression passes; live signing not claimed |
| 3 | Wallet cash, reserve earmark, pending overlap, cash above reserve explained; holdings table separates hub collateral/wallet stock | Shared financial estimates tested; unavailable wallet is not zero |
| 4 | Policy reserve, test collateral, Credit risk, review allocation labels; explicit cashflow periods | Source copy reviewed |
| 5 | Review gate with source/destination, amount, debt/LTV, preserved reserve, separate allocation outcomes | Quote checks live desk NAV/inventory; estimates rechecked at execution; confirmation has submission lock |
| 6 | Percentage/capacity presets; capacity uses policy debt cap, LTV, observed liquidity, freeze/stale gates; repayment wallet-minus-reserve max | Capacity tests pass; local EVM rehearsal passes |
| 7 | Local reasons for locked, busy, wrong mode, frozen/stale, excessive input, no pending and recipient mismatch | Failure and simulation UI inspected; unresolved journal blocks actions |
| 8 | Connecting initially; unavailable/loading labels; known zero after sync; last-known stale snapshot timestamp and refresh | Browser exposed and fixed false activity/reserve zeros |
| 9 | Persisted request history and per-action confirmed outcomes, backend pending journal with unknown/submitted state, validated explorer links | API recovery/idempotency integration passes; no invented intermediate stages; approvals are adapter-managed and not separately journaled |
| 10 | Current LTV, ceiling/capacity primary; threshold scale text; HF/hub maximum secondary; live de-risk separate from scenarios | Desktop credit section inspected; simulation caption corrected |
| 11 | Five dedicated Next App Router workspace pages; matching aria-current; mobile navigation/operator access; legacy hash redirects | Direct document loads, refresh, Back/Forward, preserved form/filter state and desktop/mobile layout inspected |
| 12 | White/neutral surfaces, one blue action color, semantic warning/error text, plain figures | Consolidated stylesheet; screenshots inspected |
| 13 | Metric band, holdings table, focused credit/review panels, deployment disclosure | Desktop/mobile layout inspected |
| 14 | 16px base, 14px explanations, 13px metadata, tabular numbers | Styles and screenshots inspected |
| 15 | Consistent labeled SVG navigation icons; decorative glyphs removed | One shared NavIcon component; remaining arrows are text direction/link cues |
| 16 | Concrete sample, methodology, price/network, buyer/recipient, recovery, actual signed expiry, refresh unsigned terms, reading/receipt routes | Wallet tests pass; expired unresolved authorization retains recovery to prevent duplicate payment |
| 17 | Execution filter, search, dates, load-more, expanded details/shared-transaction related links; explicit cashflow periods | Source and browser controls inspected; payment-to-allocation linkage only shown where recorded, never inferred |
| 18 | Visible focus, 44px controls, pressed tabs, text risk/status, reduced motion, review focus, error announcements | Desktop/mobile inspected; keyboard Tab/Enter verified for credit tabs; review focus is tied to review identity, not the countdown; errors move focus and announce |
| 19 | Replaced successive style overrides with single semantic token/component stylesheet | No misleading --green token; responsive rules centralized |

## Validation

- Agent TypeScript build passed after stock quote typing fixes.
- Isolated Next production build passed with operator, buyer, reading and receipt routes; final audit build passed.
- 22 agent regressions passed, including capacity, allocation boundaries, stock integer quotes, wallet account changes and exact review confirmation.
- API integration passed: authentication, durable payment recovery, idempotency, ambiguous submission lockout.
- Local EVM rehearsal passed: signed mock facilitator transfer, mined receipts, repay, stock acquisition, reserve, restart/idempotency. Quote assertions also passed against the deployed local desk.
- Browser inspected desktop buyer/operator and 390×844 buyer/operator; current isolated simulation synchronized and navigation checked.

## Honest verification limits

No live Circle/x402 settlement is claimed. Current default API is an incompatible legacy process and is rejected by the UI; isolated current simulation uses disposable temp storage and separate ports. Deployment/environment/real ledgers remain outside this UX task's edits. No browser wallet was used to sign a live payment. Wallet signing/account-switch behavior is regression-tested, and the complete settlement/recovery path is covered by the isolated local EVM rehearsal. Reading and receipt recovery routes were inspected in-browser. This does not substitute for live settlement proof.

Keyboard verification: Tab from Borrow and Enter selected Repay, updated pressed state and input label, and retained focus on the selected control. Latest source cleanup removes trailing whitespace and unavailable projected LTV fallback.

Failure-path audit: blocked non-finite credit inputs; backend borrowing now enforces displayed capacity after refreshing liquidity; browser storage failures cannot leave the submission lock stuck; paid delivery retains original payment recovery until delivery persistence succeeds. Agent and web TypeScript checks passed after these fixes. Latest full production audit build passed.

## Additional financial regression coverage

Stock quote integer arithmetic is now extracted and tested for USDC/NAV/multiplier scaling, fractional truncation, zero amounts and invalid denominators. The standard `npm run test:agent` includes all UX financial tests. Allocation quotes expire in the review after 60 seconds; expired quotes require reopening review. De-risk review blocks predictable insufficient-wallet/reserve rejection and shows the maximum repayment. No unsupported transaction stages are synthesized.

Transaction interaction audit: opening another treasury action always opens its own review. Confirmation uses a separately flagged path and verifies action, label and body match the current review; a regression test covers mismatched action/amount and absent review. This fixes a discovered cross-action bypass. Latest pre-fix activity/cashflow TypeScript checks passed.

Final interaction audit: stale allocation quote responses are ignored after cancel/replacement; allocation quotes expire after 60 seconds. Partial confirmed server results survive an error in the durable transaction panel. The review heading focuses once on opening, preventing countdown updates from stealing keyboard focus. Buyer connection failures offer retry, and checkout errors focus their announced message. The stylesheet is formatted as one semantic component system.

## Reference design and routed workspace validation

The screenshot guides the white rail, pale lavender background, violet action color, mint notices and balanced analytical/action columns. Agent CFO content, backend and test-asset boundaries remain authoritative. Decorative side stripes were removed from all selected navigation items and quote panels; visible keyboard focus remains.

Workspace pages now have dedicated `/overview`, `/earnings`, `/credit`, `/activity` and `/mandate` routes under a shared persistent layout. Buyer checkout, reading and receipt routes remain separate. The architecture and authorization boundaries are documented in `WORKSPACE_ARCHITECTURE.md`. No routing dependency was introduced.

Final audit corrected three interaction defects: allocation review now uses the single position and normalized execution estimate returned by the quote endpoint; confirmation rechecks mode, capacity, freeze/freshness, wallet/reserve constraints, recipient and quote validity; activity date filters use the same browser-local calendar as displayed timestamps. Quote balance changes require a fresh review. The server continues to recheck actual balances at execution; a preview is an estimate, not reserved liquidity.

Validation: 22 financial/payment/review/date regressions plus the legacy-route mapping test pass. API authentication, payment persistence/recovery/idempotency and ambiguous-submission lockout pass. The local EVM rehearsal passes coherent quote and empty-stock-desk partial-outcome assertions with reserve preservation. Desktop at 1440px and mobile at 390px were inspected; buyer and operator pages have no page-level horizontal overflow, navigation retains the active route and decorative side stripes are absent. These isolated checks do not establish live Circle/x402 settlement.

Final completion checks: the final Next production build passed with all eight product routes. Direct HTTP loads for all five workspace and three buyer routes, route-specific content/navigation and the product 404 passed against the isolated production server on port 3051. The final browser pass confirmed cash/reserve-first metrics, no navigation or quote accent stripe, correct active-route state and repayment input retained through route navigation and browser Back. Scoped Git whitespace validation passed.

## Latest landing reference and mascot request

The public root is now a dedicated white editorial landing page with Agent CFO branding, oversized serif/italic typography, restrained geometric lines, blue pill CTA, real 50/30/20 policy marks, and a responsive illustration. No reference company branding, invented customer totals or sponsor logos were copied. The surrounding painting/floating frame was omitted. Treasury overview remains available at /overview; all buyer and operator financial flows stay separated. The decorative navigation/quote side stripes remain removed.

Validation on 6 December 2026: the final .next-landing-final production build passed. Direct HTTP loads for the landing, five workspace routes and three buyer routes, expected content/navigation and product 404 passed on isolated port 3053. The legacy-route unit test passed. Desktop 1440px, tablet 900px and mobile 375px/390px rendering was inspected; no page-level horizontal overflow was observed. Browser checks covered the workspace CTA, buyer entry, browser Back, marketing anchor and legacy /#credit redirect. The interim 66KB WebP and self-hosted regular/italic fonts return successful responses. Scoped Git whitespace validation passed.

The requested original mascot and transparent typing video are NOT delivered. The built-in image service rejects generation with HTTP 403 (disabled for this group); the user approved the API fallback, but OPENAI_API_KEY is not configured. No video-generation tool or usable alpha video encoder is currently installed. HeroArtwork supports a static poster and future real video, reduced motion, Pause/Play, visibility unloading and playback-error fallback; TypeScript validation passed, but video decoding/alpha/loop quality cannot be validated without a real asset. The existing sphere remains visible rather than presenting a still image as a video. See MASCOT_ASSET_PLAN.md and public/images/ASSET_CREDITS.md. No deployment/environment configuration, real ledger or live settlement proof changed during the landing work.

## Clean workspace follow-up — 6 December 2026

Per the latest browser comment, the workspace now carries the landing visual language: white surfaces, ink text and serif page titles, neutral gray cards/notices/status pills, restrained blue actions and the same faint geometric circles/diagonals. Mint/lavender fills, the lavender body glow, purple toast and colored allocation categories were removed. Warning/error text and risk indicators retain explicit semantics. The background is a shared aria-hidden, noninteractive SVG behind opaque panels.

Verified all five workspace pages in the browser, desktop 1440px, the annotated 539px viewport and mobile 390px; the freeze notice computes to white, headings to dark ink, no body gradient remains and no horizontal page overflow was observed. Credit Repay selection and amount survived route navigation; active navigation and local disabled reasons remain visible. Production build .next-workspace-clean, TypeScript, route mapping and all nine direct product route/404 checks passed on isolated port 3054. Text palette contrast against white: ink 16.18:1, muted 5.88:1, action 5.85:1, success 7.40:1, warning 6.84:1, error 6.57:1. No financial logic, credentials, deployment state or payment journals changed in this follow-up.

## Workspace depth and section hierarchy — 6 December 2026

The latest shopper-dashboard image informs section composition, card elevation and the sidebar environment banner only. All five operator pages now use a gray geometric canvas, a floating white rail, individual metric cards, white content sections with clear heading/divider/body hierarchy, stronger blue pill actions and neutral disabled controls. The rail brand was removed. Selected navigation has a filled active state without decorative edge stripes. The environment banner adapts the reference blue-to-navy treatment while describing the actual connection and execution mode.

Overview groups decisions and cash boundaries; Earnings separates the brief product, policy splits and pending execution; Credit groups capacity, review and live risk controls while retaining separate hypothetical scenarios; Activity separates reporting totals, filters and results; Mandate presents policy and deployment details as structured sections. Financial calculations, API calls, reserve constraints, operator authentication, buyer recovery and transaction journals are unchanged by this visual follow-up.

Validation: isolated Next production build, web TypeScript, all nine direct product routes plus the product 404, legacy route mapping and scoped whitespace checks pass. All five operator pages were visually inspected at desktop and 390px mobile widths; the 1024px layout was also checked. No page-level horizontal overflow was observed. Credit form state survived route changes, scenario controls remained separate from live actions, activity search/execution filters worked, active navigation matched the route, and the mobile navigation fit one row. Small status labels were restored to 12px after the final accessibility audit. White text on the lightest blue action gradient is 4.78:1; the main action color is 5.85:1.

Screenshots are saved in the chat output folder under workspace-review: overview-desktop.jpg, overview-mobile.jpg, earnings-mobile.jpg, credit-mobile.jpg, activity-mobile.jpg and mandate-mobile.jpg. These show current simulation/unavailable data honestly; no real settlement is asserted.

## Compact shell review comments — 6 December 2026

1. Environment card reduced to a compact icon/title row with smaller type, spacing and CTA. Browser-measured height is 156px in simulation mode.
2. Action backgrounds use solid blue; Refresh computes to rgb(0, 97, 205) with no background image.
3. Removed the local action API setup note; configured operator authentication inputs and handlers remain.
4. Wallet presented in a bordered pill with a circular avatar and actual address/connection state.
5. Footer now says Back with a decorative exit SVG; its destination remains the landing page and it performs no invented logout.
6. Shared top bar contains the workspace identifier, mode/sync label, update time and refresh, with freeze/stale notices in a separate contained warning surface inside the same bar. Page headings remain below it.

Browser checks covered actual 1241px desktop and 390px mobile widths, plus a narrower 336px boundary. No horizontal page overflow was observed; a narrow-screen metric word-wrap issue was fixed. Refresh advanced the timestamp, environment navigation opened Mandate, Back returned to the landing page, and the treasury CTA returned to Overview. Screenshots: workspace-review/toolbar-desktop.jpg and toolbar-mobile.jpg in the chat output folder. The isolated .next-workspace-toolbar production build passed. Financial data, execution logic and persistent recovery were not changed by this refinement.

## Desktop account menu and compact metrics — 7 December 2026

Latest scope is desktop only. The rail sits flush at x=0/y=0 and fills the viewport height. Metrics use one rounded white band with internal dividers, smaller labels, strong values and actual explanations/gauge; no unsupported change percentages or decorative trend data were introduced. The centered environment card retains a restrained blue gradient and measured 120px height. Refresh is a solid-blue 30px control; the top bar measures 44px and sits flush at the screen top. The red weekend NAV label sits inside the same toolbar; the large weekend card and isolated FROZEN badge are removed. Its genuine borrowing/repayment/NAV-time details open on hover, keyboard focus or tap, with Escape/outside dismissal. A hover bridge keeps the detail panel reachable. Other stale/error/testnet notices retain their conditions.

The account row follows the avatar/name/secondary-text/chevrons reference. Its animated nonmodal popup contains Connect wallet and Back. It portals above the sidebar to avoid clipping, repositions on resize/scroll/content changes, focuses the first action on opening, dismisses on Escape/outside/Tab-out/route navigation, and restores the trigger on Escape. Connect requests browser accounts only and validates the selected nonzero EVM address. Current-provider listeners are rebound on Connect; provider identity and version checks prevent stale account reads/results overwriting account-change/disconnect events. Browser account connection does not change the backend execution wallet or operator authorization. Existing configured operator authentication remains.

Validation: Next production build .next-desktop-account and TypeScript passed. Three isolated provider tests cover selected-account validation, requesting accounts only, missing provider, rejection, pending requests and disconnect failures. Desktop browser at 1440x900 verified menu rendering/positioning, focus on Connect, Tab to Back, Tab-out dismissal, Escape focus restoration, Back navigation, tooltip hover across its gap, click/pin/Escape, and actual refresh. No horizontal overflow was observed. Screenshots: workspace-review/desktop-account-overview.jpg and desktop-account-popup.jpg. Automatic approval review rejected exercising Connect against a real personal wallet because it could request account access; no wallet access or live signing was attempted afterwards. Provider tests do not establish a live wallet connection or settlement. Mobile work is deferred at the user's request.


## Dimensional icons, aligned rail and reference environment card — 7 December 2026

Latest scope remains desktop only. The four summary metrics now use original shaded SVG wallet, reserve coins, repayment ledger and LTV icons. Gradients, layered edges, highlights and ground shadows provide depth at 28px; unique IDs prevent SVG gradient collisions. They are decorative beside visible labels and remain hidden from assistive technology. No new dependency or financial calculation was introduced.

A blank sidebar top strip shares the toolbar's 44px height token and bottom divider. The rail remains flush with the viewport edges; the decorative selected-navigation stripe was removed, retaining the active background, animation, accessible current route and visible keyboard focus. The environment card adapts the latest blue-to-navy promo reference with a white icon badge, title, supporting copy, dotted texture and blue pill link. Its text still reflects Connecting, Simulation or Base Sepolia honestly. Simulation card measurements are 191px wide and 146px high.

The section explanation audit found reporting limits relevant to review items 3 and 17. Cashflow now labels repayment as recent returned activity, rather than lifetime history; the API returns at most 50 events. The stored operating-cost counter has no date in the position response and can roll over only on a later spend, so the interface no longer claims it is verified UTC-today cost. Activity labels both its revenue and repayment sums as recent returned activity, states the actual entry count and 50-event cap, and explains that totals precede the search/date filters. All underlying values and server execution remain intact. Portfolio still separates deposited collateral valuation, wallet stock quantity and wallet cash; cash boundaries remain overlapping policy earmarks rather than additive assets.

Validation: final isolated .next-desktop-icons-final production build and TypeScript passed. Direct HTTP tests passed for the landing, all five workspace routes, all three buyer routes and the product 404. The legacy-route test and three wallet-provider regressions passed. Browser rendering was inspected across all five desktop workspace pages; 1440x900 and 1241x776 checks found no horizontal page overflow and confirmed both top strips at 44px. Account popup visibility, Escape dismissal/focus restoration, NAV detail hover and environment navigation passed; no Connect action or live signature was requested. Browser page-error collection was empty. The in-app control service timed out, so actual rendering was checked using an isolated installed Chrome through the bundled Playwright runtime. Final overview and Activity screenshots were refreshed after the last changes; screenshots and metric/environment crops are in the chat output's workspace-review directory. No live settlement proof is asserted, and no deployment configuration, environment credentials or real ledger was edited.
