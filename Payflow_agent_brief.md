# PayFlow Private: final sprint brief for the coding agent

Read this whole file before you start. Work through Parts A to G in order. Run the quality gates after each part and make one clear commit per part.

## 0. Details supplied by the human (use these exactly)

| Name | Value |
| --- | --- |
| NEW_CONTRACT_ADDRESS | `<<0xa74f431270ca7472192b92d0581bb36a95af717c>>` |
| NEW_DEPLOY_BLOCK | `<<151290272>>` |
| ADMIN_ADDRESS | `0x2a9dda16f68c4e67a4a889b662be682c2e784454` |
| CONTACT_EMAIL | `<<idrisu166@gmail.com>>` |
| GITHUB_URL | `https://github.com/Abbagigo13/Payflow` |

Remove every reference to the old contract addresses `0x0b0792…` and `0xdfe4295e…` from code, docs and tests (grep for them at the end).

## 1. Hard rules (never break these)

1. **Secrets:** never ask for, read, print, store or commit private keys, seed phrases or API keys. Do not open or edit `.env` or `.env.local`. You cannot use a wallet and must not send blockchain transactions.
2. **Contracts are frozen:** do NOT edit anything in `contracts/` and do NOT deploy. The deployed contract is final for this submission. If you believe a contract change is unavoidable, stop and explain why in your report. Adding tests under `test/` is allowed.
3. **Tests:** never delete or weaken an existing test. Every gate in section 5 must pass before each commit.
4. **Honesty:** no fake data or fake integrations in live mode, no claims of audits or certifications, and no documentation statement you have not verified against the code or tests. This is a BNB testnet prototype and the copy must say so.
5. **Git:** small commits with clear messages, never force-push. Push to `main` at the end of each part.

## 2. Project facts (verified)

**What it is:** confidential payroll on BNB Smart Chain testnet (chain id 97). An administrator creates a payroll run, adds recipients with encrypted amounts (Zama FHEVM), funds the run with a confidential token, and each recipient claims and can decrypt their own payment.

**Token:** the confidential token is **cUSDCMock** at `0xbD875FBC6048461f703691793049Da082CeF9e78` (6 decimals). Its plain underlying token is USDCMock at `0xF468c93b4F9c5Fc72698d0674B7C5c61ceD124DC`. The name "cUSDT" is wrong and must not appear anywhere.

**Contract lifecycle** (`contracts/PrivatePayroll.sol`). Status numbers: Draft 0, Approved 1, Funded 2, Completed 3, Cancelled 4, Expired 5.
1. `createPayrollRun()`, `addPayment(runId, recipient, encryptedAmount, proof)` while Draft, then `approvePayrollRun(runId)` locks recipients and amounts.
2. `fundPayrollRun(runId, ref)` moves tokens in but the run **stays Approved**. The administrator decrypts the encrypted flag from `getFundedFlag(runId)`. If it is false, they top up and call it again; repeated calls never double-charge.
3. `openClaims(runId)` (administrator, only after funding was submitted) sets the status to Funded and starts a 90-day claim window.
4. `claim(runId)` by a recipient. After the deadline, `reclaimUnclaimed(runId)` returns what was not claimed and the status becomes Expired.
5. `cancelPayrollRun(runId)` works only in Draft or Approved and refunds anything held.
6. Public reads: `getPayrollRun`, `getRecipients`, `getEncryptedPayment`, `getEncryptedTotal`, `getFundedFlag`, `getEncryptedUnclaimed`, `isFundingSubmitted`, `getClaimDeadline`, `hasClaimed`.
7. Events: PayrollRunCreated, PaymentAdded, PayrollRunApproved, FundingSubmitted, PayrollRunFunded, PaymentClaimed, PayrollRunCompleted, PayrollRunCancelled, PayrollRunExpired.

**Who can decrypt what** (this must be described exactly, nothing narrower or wider):

| Data | Can decrypt |
| --- | --- |
| A recipient's payment amount | the payroll contract, that recipient, the administrator |
| Run total, funded flag, unclaimed amount | the payroll contract, the administrator |
| Token balances | the holder (and the token contract) |
| Public on-chain: recipient addresses, run status and counts, claimed true/false, timestamps, event logs, and the encrypted handles themselves (a handle is a reference, it reveals nothing) | everyone |

Transfers between addresses are visible on-chain; only the amounts are hidden.

**Trust assumptions to state openly:** a single administrator wallet controls a run; the contract cannot itself check that funding succeeded (it is encrypted), so the administrator must decrypt the funded flag before `openClaims` (the app enforces this, the contract trusts the administrator); the token approval is time-boxed to 1 hour and revoked after funding; the claim window is a 90-day constant; workspace roles and treasury approvals live in an off-chain database and are not enforced on-chain; no independent audit.

**Stack:** Vite, React, TypeScript, viem, `@fhevm/sdk` 0.14.x, Hardhat 3 (contracts and tests), Vitest, Playwright. An optional Express plus Postgres workspace backend lives in `server/`.

**Routing:** there is no router library. `src/App.tsx` ends with `window.location.pathname` checks (`/app`, `/docs`, `/workspace`, otherwise the landing page). New pages need a route there and a rewrite in `vercel.json`.

**Key files:** `src/App.tsx` (dashboard), `src/LandingPage.tsx`, `src/DocsPage.tsx`, `src/WorkspacePage.tsx`, `src/WalletConnectModal.tsx`, `src/styles.css`, `src/lib/privatePayroll.ts` (ABI and transactions), `src/lib/gas.ts`, `src/lib/fhevmClient.ts`, `src/lib/testTokens.ts`, `src/lib/display.ts`, `src/lib/chain.ts`, `src/lib/wallet.ts`, `e2e/smoke.spec.ts`, `playwright.config.ts`.

## 3. Work packages

### Part A: brand, legal pages, footer

**A1. Favicon.**
- Create `public/favicon.svg` that reproduces the brand mark used by `BrandMark` in `src/LandingPage.tsx` (read the `.lp-brand-mark` CSS for the exact colours, radius and inner shape).
- In `index.html` add `<link rel="icon" type="image/svg+xml" href="/favicon.svg" />` and a matching `apple-touch-icon` if you can generate one with a script (optional).
- Add Open Graph and Twitter meta tags (title, description, url). Only add `og:image` if you can render a real 1200×630 PNG; otherwise skip it.

**A2. Privacy Policy (`/privacy`) and Terms of Service (`/terms`).**
- New component file (for example `src/LegalPages.tsx`) using the landing page's design system. Add the routes in `src/App.tsx` and the rewrites in `vercel.json`.
- Every page shows "Last updated" (today's date) and a banner: "Testnet prototype. Not legal, financial or tax advice. Have counsel review before any mainnet use."
- **Privacy content must match real data flows. Read the code and `server/db/schema.sql` first.** Cover: wallet addresses and on-chain data are public; encrypted amounts are stored on-chain, never in plaintext by this project; the main app stores nothing in browser storage, while `/workspace` stores a session token and the selected organisation in `localStorage`; the optional backend tables (sessions, organizations, members with optional email, notification preferences and delivery status, compliance reports, treasury policies and approvals) and that they never hold payroll amounts; third parties that see requests and IP addresses (BNB testnet RPC providers, Ethereum Sepolia RPC used to verify Zama's FHE key, Zama relayer and key service, the user's wallet provider, the hosting provider, optional email/webhook providers); retention; user rights; children; contact (CONTACT_EMAIL); changes.
- **Terms content:** the service is software, non-custodial, on a testnet; users must verify addresses and keep the administrator key safe; recipients must claim within the claim window and unclaimed funds can be reclaimed by the administrator afterwards; risks (smart-contract bugs, testnet resets, no audit); acceptable use; disclaimers and limitation of liability; open-source MIT license (check `LICENSE`); third-party technology (Zama, BNB Chain) is used without endorsement; governing law left as a clearly marked placeholder for the human; changes; contact.

**A3. Shared footer with copyright.**
- One `SiteFooter` component used on the landing page, docs, workspace, verify and legal pages. Replace the two separate footers currently in `LandingPage.tsx` and `WorkspacePage.tsx`. Add a slim version at the bottom of the dashboard (`/app`) content area.
- Text: `© {current year} PayFlow Private. Released under the MIT License.`
- Links: Privacy Policy, Terms of Service, Documentation, Verify, GitHub (GITHUB_URL).
- Line: "Built with Zama FHEVM on BNB Smart Chain testnet. Not affiliated with or endorsed by Zama or BNB Chain."

**A4. Labels and strings.**
- The activity feed and run timeline show the `FundingSubmitted` event as a generic "Payroll activity". Label it "Funding submitted" and make sure every contract event has a label.
- Replace any remaining "cUSDT" with "cUSDCMock" (UI, README, docs, tests).

### Part B: documentation accuracy

**B1.** Fix the access wording everywhere (`README.md`, `architecture.md`, `security.md`, `integration.md`, `docs/`, `DocsPage.tsx`, `LandingPage.tsx`, UI strings in `App.tsx`). Remove any phrase that says amounts are visible only to the recipient or connected wallet, and use the table in section 2. Example of an acceptable sentence: "Payment amounts are encrypted on-chain. Only the payroll contract, the recipient and the administrator are authorized to decrypt a payment."

**B2.** Put the "who can decrypt what" table in the README, the docs page and the landing page security section.

**B3.** Document the two-step funding flow (submit funding, verify the flag, top up if needed, open claims), the cancel refund, the 90-day window and reclaim. Update any diagrams or timeline text that still describe a single funding step.

**B4.** Update the deployment record with NEW_CONTRACT_ADDRESS and NEW_DEPLOY_BLOCK. Document every environment variable with a comment in `.env.example` (RPC URLs 1 to 3, `VITE_SEPOLIA_RPC_URL` and why Sepolia is used for FHE key verification (see the comment in `src/lib/fhevmClient.ts`), payroll address, deploy block, API URL).

**B5.** Add a "Known limitations and trust assumptions" section (use the list in section 2).

**B6.** Add a "Test it in 5 minutes" section for judges: connect the administrator wallet, click **Get test tokens**, create a run, add a payment, approve, fund, open claims; then connect the recipient wallet, claim and reveal. Leave the BNB testnet faucet link as a clearly marked placeholder.

**B7.** Rewrite the README problem-first, concisely: Problem, Solution, Live demo link (placeholder), How it works, What is private and what is public, Architecture, Run locally, Tests, Known limitations, Roadmap, License.

**B8.** Create `docs/demo-script.md` (a 3-minute video script with timestamps built around one real payroll run, the verification page and the unauthorized-reveal demo) and `docs/submission-checklist.md` (codebase, live app, X thread, video; mark unknown URLs as TODO).

### Part C: public verification page (`/verify`)

Read-only, no wallet required, uses the existing public client with fallback RPCs. Route it in `App.tsx` and `vercel.json`, and link it from the landing navigation, footer, docs and the run modal ("Verify publicly").

**C1. Run lookup** (`/verify?run=0`): status, recipient count, claimed count, created time, claim deadline (when claims are open), whether funding was submitted, and BscScan links for the contract and token.

**C2. Event timeline:** all events for the run using the existing windowed log scanner, with block, time and a BscScan transaction link per event. Show a banner: "No amounts are shown because none are public."

**C3. Encrypted handles table:** recipient address, claimed true/false, and the encrypted payment handle (shortened, copyable).

**C4. Access checker:** the user enters any address and the page asks Zama's ACL contract whether it may decrypt each handle (every payment handle, the run total, the funded flag, the unclaimed amount). Show a clear "can decrypt" or "cannot decrypt" result with preset buttons: administrator, each recipient, the payroll contract, a random address.
- Function: `persistAllowed(bytes32 handle, address account) view returns (bool)` on the Zama ACL contract (the same ABI is in `node_modules/@fhevm/host-contracts-cleartext/src/contracts/ACL.sol`).
- ACL address: read it from the SDK chain definition (`bscTestnet.fhevm.contracts.acl.address` in `@fhevm/sdk/chains`). Do not copy it by hand.
- Expected: for payment handles, the contract, the recipient and the administrator are true and everyone else is false.
- Add unit tests for the pure result-mapping logic.

**C5. Unauthorized reveal demo:** a button "Try to reveal this payment with my connected wallet", using the same user-decrypt flow as the recipient reveal. An unauthorized wallet must get a clear, friendly message ("This wallet is not authorized to decrypt this payment"). An authorized wallet sees the amount. Map the SDK's error types, never crash, and show the access-checker result next to it.

**C6. Evidence generator:** `scripts/collect-evidence.ts` (run with `tsx`, add an npm script `evidence`). Read-only. For a given run id it writes `docs/evidence.md` with contract and token addresses, run status, every event with transaction hash, block and BscScan link, each recipient's encrypted handle, and the ACL check results for the administrator, each recipient, the contract and a random address. No secrets. Unit-test the formatting function.

### Part D: contract tests (tests only, `test/PrivatePayroll.ts`)

Keep all 21 existing tests. Add:
1. A non-participant address cannot decrypt a payment, the run total, the funded flag or the unclaimed amount. A recipient cannot decrypt another recipient's payment.
2. Authorized parties can: the recipient and the administrator decrypt the payment; the administrator decrypts the total and flag.
3. Duplicate recipient reverts; zero-address recipient reverts; adding a payment after approval reverts; approving an empty run reverts.
4. Every administrator-only function reverts for a non-administrator (loop over them).
5. Claim before `openClaims` reverts; double claim reverts; claim after the deadline reverts; cancel after `openClaims` reverts; reclaim before the deadline reverts.

Run `npm run contracts:typecheck` and `npm run contracts:test`. If something cannot be tested with the available helpers, say so in the report.

### Part E: CSV export

1. A pure function `buildRunCsv()` with proper escaping, and protection against spreadsheet formula injection (prefix cells starting with `=`, `+`, `-` or `@` with `'`). Columns: `run_id,status,recipient_address,claimed,payment_handle`. Public data only, no amounts.
2. An "Export CSV" button in the run modal and on `/verify`. File name `payflow-run-<id>-<date>.csv`.
3. Optional, administrator only: "Export with amounts (decrypted locally)". Show a warning that the file contains salaries, decrypt in the browser, never upload.
4. Unit tests for escaping and injection protection.

### Part F: responsive design (mobile and tablet)

Consolidate the 19 existing `@media` rules (currently 1050, 950, 860, 820, 600, 560 and 390 px) into three breakpoints: **tablet ≤ 1024px**, **mobile ≤ 640px**, **small phones ≤ 380px**. Desktop must look exactly as it does now.

**Global:** no horizontal page scroll at 360px; touch targets at least 44×44px; input font size at least 16px; respect safe-area insets and `prefers-reduced-motion`; fluid images and SVGs.

**Per surface:**
- **Landing:** navigation becomes a hamburger drawer at ≤ 1024px; headline uses `clamp()`; sections stack; footer columns stack.
- **Docs:** the left contents list becomes a collapsible "On this page" menu at ≤ 1024px; code blocks and diagrams scroll inside their own container.
- **App shell:** the sidebar becomes an off-canvas drawer opened from a top-bar hamburger at ≤ 1024px; the network pill, role switch and wallet chip wrap or condense (role switch moves into the drawer on mobile); metric cards go 4 columns, then 2 (tablet), then 1 (mobile); the runs table becomes stacked cards on mobile.
- **Run modal and wallet modal:** full-screen sheet on mobile (100dvh, scrollable body, sticky footer with the primary action); toasts sit above the safe area and never exceed the viewport width.
- **/verify, legal pages, workspace:** forms stack, tables scroll inside their own container or become cards, readable line length.

**Tests:** add `e2e/responsive.spec.ts`. Viewports 360×800, 390×844, 768×1024, 1024×768, 1440×900. Routes `/`, `/docs`, `/app`, `/verify`, `/privacy`, `/terms`, `/workspace`. Assert no horizontal overflow (`document.documentElement.scrollWidth <= window.innerWidth`), the hamburger is visible at ≤ 1024px, and the footer shows the © text. Follow how `e2e/smoke.spec.ts` runs the app (demo mode, no live chain needed). Save screenshots to `test-results/responsive/` and do not commit them.

### Part G: hosting and submission readiness

1. `vercel.json`: keep the existing rewrites and add `/privacy`, `/terms` and `/verify` (and their subpaths).
2. Hide the Workspace link in production when `VITE_API_URL` is not set, so visitors never reach a broken page. Mark Workspace as an "optional module" in the docs. Keep all of its code.
3. Create `docs/hosting.md`: Vercel steps, the environment variable table, and a post-deploy checklist (open `/`, `/docs`, `/verify`, `/app`; connect a wallet; get test tokens). Note as a human step that the Alchemy key must be restricted to the deployed domain.
4. Run `npm audit`, fix what can be fixed without breaking changes, and list what remains.
5. Final sweep with grep: no "cUSDT", no old addresses, no phrase saying amounts are visible only to the recipient, no leftover "TODO" in user-facing text except the marked placeholders.

## 4. Things only the human can do (do not attempt)

Live wallet actions (claim, reveal, the unauthorized-wallet test), taking screenshots, recording the video, publishing the X thread, deploying to Vercel, restricting the Alchemy key, choosing governing law, and submitting on HackQuest.

## 5. Quality gates (must pass before every commit)

```
npm run check
npm test
npm run build
npm run server:typecheck
npm run contracts:typecheck
npm run contracts:test
npm run test:e2e
```

If `test:e2e` cannot run in your environment (missing browsers), say so and still make sure the spec compiles with `npx tsc --noEmit`.

## 6. Final report (reply with exactly this)

1. A list of every file created or changed, per part (A to G).
2. The result of every gate command in section 5.
3. The result of the final grep sweep (G5).
4. Anything you could not verify, any placeholder you left, and any decision the human must make.
5. Do not claim that live wallet flows work; say they must be tested on BNB testnet.