# PayFlow Private

**Confidential payroll and contractor payments for onchain teams and DAOs.**

PayFlow Private lets an administrator create a payroll run, attach encrypted payment amounts to recipient wallets, fund the run, and let each recipient claim and reveal only their own payment. Public observers can verify that the workflow happened without seeing anyone's salary.

Built for **BNB Smart Chain testnet** with **Zama FHEVM** encrypted types and an **ERC-7984 confidential token** settlement path.

---

## Why we built this

Public blockchains are excellent at proving that a payment happened. They are terrible at keeping compensation private.

When a DAO or onchain team pays contributors in a normal token, every salary, contractor rate, and payment cadence becomes permanently visible onchain. Anyone can inspect an address's payment history, estimate a contributor's rate, and follow future payments. That is a real privacy and negotiating problem for contributors, and a operational risk for teams.

PayFlow Private separates two things that public transfers currently combine:

- **Public settlement metadata** — run IDs, statuses, recipient counts, timestamps, funding references, and claim state.
- **Private financial values** — the actual payment amounts, stored and transferred as encrypted FHE handles.

The result is a payroll workflow that stays verifiable and accountable without publishing compensation.

## Who it is for

- **Onchain teams and DAOs** paying contributors, contractors, and core team members.
- **Treasury administrators** who need a clear payroll lifecycle and claim tracking without exposing amounts.
- **Contributors and contractors** who want to verify and claim their own payment without revealing their rate to the public.
- **Hackathon judges and reviewers** evaluating a real end-to-end confidential finance use case on Zama + BNB Chain.

## The problem

Traditional onchain payroll exposes compensation by default:

1. A transfer publishes the recipient, token, and exact amount.
2. Payment history reveals contributor rates and relationships.
3. Teams cannot run private compensation onchain without leaking sensitive financial data.
4. Offchain payroll fixes privacy but loses verifiable settlement and self-custodial claims.

## Our solution

PayFlow Private keeps the workflow familiar while moving the sensitive values into encrypted state:

1. **Create a payroll run** — the administrator creates a draft run onchain.
2. **Add encrypted payments** — each recipient gets an encrypted `euint64` amount. The contract grants access only to the recipient, the administrator, and the contract itself.
3. **Approve the run** — once recipients are added, the draft becomes immutable and approved.
4. **Fund the run** — the administrator authorizes the payroll contract as a confidential-token operator. The contract pulls the encrypted run total from the administrator using `confidentialTransferFrom`.
5. **Claim** — a recipient calls `claim`; the contract marks the payment claimed first, then transfers the encrypted payment to the recipient using `confidentialTransfer`.
6. **Reveal** — an authorized wallet requests a Zama user decryption permit and decrypts only the payment it is allowed to see.
7. **Verify publicly** — events and activity feed expose run lifecycle and claim state, never plaintext amounts.

If the same payment is claimed twice, the contract rejects the second attempt.

## What works today

### Frontend

- Marketing landing page with product story, workflow, architecture, documentation, getting started, and FAQ sections.
- Administrator dashboard with:
  - Wallet connection and BNB testnet detection/switching.
  - Live onchain run loading and public event activity feed.
  - Create payroll run, add encrypted payment, approve, fund, and cancel actions.
  - Encrypted run detail modal with recipient list and authorized amount reveal.
  - Demo fallback when no injected wallet or contract address is configured.
- Recipient dashboard with:
  - Wallet-scoped payment list loaded from the contract.
  - Claim payment transaction flow.
  - Authorized Zama decryption reveal flow with signed permit.
  - Loading, empty, error, pending, and success feedback states.
- Responsive layout: desktop sidebar, mobile top bar and bottom navigation.
- Reduced-motion support.

### Contracts

- `PrivatePayroll.sol` — payroll lifecycle, administrator authorization, encrypted payment records, encrypted run totals, approval/funding/claim/cancel guards, duplicate-claim prevention, and recipient-scoped ACL permissions.
- `IConfidentialToken.sol` — minimal ERC-7984 confidential token interface used for settlement.
- `MockConfidentialToken.sol` — local FHEVM test token that exercises encrypted funding and claim settlement.
- Hardhat 3 + Zama FHEVM plugin test suite covering privacy, lifecycle, settlement, and event payload invariants.

### Roadmap workspace (Postgres-backed)

The `/workspace` route adds the roadmap features on top of the confidential payroll core:

- **Organizations and roles** — owner, admin, treasurer, and viewer memberships.
- **Notifications** — per-wallet preferences, unread state, report/treasury events, and test notifications.
- **Compliance reports** — reports generated from public onchain run/event metadata only; plaintext payroll amounts are rejected by the API.
- **Treasury controls** — policy-driven approval workflows for funding and reclaim actions with multi-member approvals.

The workspace API lives in `server/` (Express + `pg`) and uses **PostgreSQL**. See [setup.md](setup.md) for local Postgres setup with `docker-compose.yml` and `npm run db:migrate`.

### Current scope boundaries

This is a testnet-focused milestone. The confidential payroll contract and frontend are wired for BNB testnet, and the roadmap workspace API requires a running Postgres instance. Production hardening, external notification delivery providers, and mainnet audit work remain future work.

## Tech stack

| Layer | Technology |
| --- | --- |
| Frontend | Vite, React 19, TypeScript, Lucide icons |
| Wallet / chain | viem, injected browser wallet, BNB Smart Chain testnet (chain ID 97) |
| FHE client | `@fhevm/sdk` viem adapter, `@fhevm/sdk/chains` BSC testnet config |
| Contracts | Solidity 0.8.27, `@fhevm/solidity`, Zama FHEVM |
| Contract tooling | Hardhat 3, `@fhevm/hardhat-plugin-v3`, Hardhat Viem toolbox |
| Testing | Hardhat node:test + FHEVM local mocks |
| Styling | Handwritten CSS design tokens, Instrument Serif + Inter + DM Sans + JetBrains Mono |

## Quick start

### 1. Install

```bash
npm ci
```

### 2. Configure the frontend

```bash
cp .env.example .env.local
```

For local demo mode, leave `VITE_PAYFLOW_PAYROLL_ADDRESS` empty. The app will use in-memory demo data.

For live testnet mode, set:

```bash
VITE_PAYFLOW_PAYROLL_ADDRESS=0x...
VITE_BNB_TESTNET_RPC_URL=https://your-bnb-testnet-rpc.example
VITE_PAYFLOW_DEPLOY_BLOCK=0
```

### 3. Run the frontend

```bash
npm run dev
```

Open:

- Landing page: `http://localhost:5173/`
- Dashboard: `http://localhost:5173/app`

### 4. Run contract tests

```bash
npm run contracts:test
```

### 5. Build and verify

```bash
npm run check
npm run test
npm run build
npm run contracts:typecheck
npm run contracts:build
npm run contracts:test
npm run test:e2e
```

`npm run test` runs Vitest unit tests. `npm run test:e2e` runs Playwright smoke tests against desktop and mobile viewports (install Chromium once with `npx playwright install chromium`).

## Environment variables

| Variable | Scope | Purpose |
| --- | --- | --- |
| `VITE_PAYFLOW_PAYROLL_ADDRESS` | Frontend | Deployed `PrivatePayroll` contract address. Empty enables demo mode. |
| `VITE_BNB_TESTNET_RPC_URL` | Frontend | Read RPC for BNB testnet. Falls back to a public RPC if unset. |
| `VITE_PAYFLOW_DEPLOY_BLOCK` | Frontend | Deployment block for bounded event scans in the activity feed. |
| `VITE_PAYFLOW_CONFIDENTIAL_TOKEN_ADDRESS` | Frontend | Confidential token display/config reference. |
| `VITE_PAYFLOW_PUBLIC_TOKEN_ADDRESS` | Frontend | Public mock token reference from the hackathon environment. |
| `BNB_TESTNET_RPC_URL` | Deploy shell | Hardhat network RPC for `bnbTestnet`. |
| `BNB_TESTNET_PRIVATE_KEY` | Deploy shell | Deployer/administrator key. Never expose to the browser. |
| `PAYFLOW_CONFIDENTIAL_TOKEN_ADDRESS` | Deploy shell | ERC-7984 confidential token passed to the `PrivatePayroll` constructor. |

`VITE_*` values are browser-visible. Never place private keys or secrets in them.

## Project structure

```text
payflow/
├── contracts/
│   ├── PrivatePayroll.sol
│   ├── interfaces/IConfidentialToken.sol
│   └── mocks/MockConfidentialToken.sol
├── scripts/deploy-private-payroll.ts
├── test/PrivatePayroll.ts
├── src/
│   ├── main.tsx
│   ├── App.tsx
│   ├── LandingPage.tsx
│   ├── styles.css
│   ├── vite-env.d.ts
│   └── lib/
│       ├── chain.ts
│       ├── wallet.ts
│       └── privatePayroll.ts
├── docs/
│   ├── phase-2-deployment.md
│   └── zama-sources.md
├── hardhat.config.ts
├── package.json
├── prd.md
├── design.md
├── architecture.md
├── agents.md
├── hackathon.md
├── integration.md
├── testing.md
├── security.md
├── deployment.md
├── setup.md
└── README.md
```

## BNB testnet deployment

Deployed on BNB Smart Chain testnet (chain ID 97):

| Item | Value |
| --- | --- |
| Payroll contract | `0xdfe4295e2d13a09fab84eb244df583a0af20a17f` |
| Administrator | `0x2a9dda16f68c4e67a4a889b662be682c2e784454` |
| Confidential token | `0xbD875FBC6048461f703691793049Da082CeF9e78` |
| Deployment block | `149558115` |
| Payroll explorer | https://testnet.bscscan.com/address/0xdfe4295e2d13a09fab84eb244df583a0af20a17f |
| Token explorer | https://testnet.bscscan.com/address/0xbD875FBC6048461f703691793049Da082CeF9e78 |

Set `VITE_PAYFLOW_PAYROLL_ADDRESS=0xdfe4295e2d13a09fab84eb244df583a0af20a17f` and `VITE_PAYFLOW_DEPLOY_BLOCK=149558115` in `.env.local`.

## Privacy and security model

- **Amounts are encrypted onchain** as `euint64` handles. The contract never stores plaintext payment amounts.
- **Access is recipient-scoped** via FHE ACL permissions. The recipient, administrator, and contract are authorized; other wallets cannot decrypt.
- **Events contain no plaintext amounts** — only run IDs, recipients, counts, statuses, and funding references.
- **Claims are idempotent** — the contract records claim state and rejects duplicates.
- **Settlement is confidential** — funding pulls the encrypted run total and claims transfer encrypted payments through the confidential token.
- **Wallet addresses and timing remain public** — PayFlow Private protects amounts, not full transaction anonymity.
- **This is unaudited testnet software** — do not use production funds or production payroll data.

See [security.md](security.md) for the full threat model and deployment checklist.

## Documentation index

- [PRD](prd.md) — product requirements, personas, scope, success metrics.
- [Design](design.md) — visual language, layout, responsive behavior, accessibility.
- [Architecture](architecture.md) — system architecture, contract model, data flows.
- [Agents](agents.md) — guide for AI/coding agents working in this repository.
- [Hackathon](hackathon.md) — Zama/BNB hackathon context, demo flow, submission notes.
- [Integration](integration.md) — frontend ↔ contract ↔ FHE integration guide.
- [Testing](testing.md) — test strategy, commands, manual QA checklist.
- [Security](security.md) — threat model, privacy guarantees, limitations.
- [Deployment](deployment.md) — BNB testnet deployment runbook.
- [Setup](setup.md) — local development setup and troubleshooting.

## Roadmap

Completed in Phase 2:

- Contract scaffold, lifecycle, ACL-protected encrypted payments, duplicate-claim prevention.
- Hardhat/Zama environment and BNB testnet configuration.
- Security-critical contract tests.
- Wallet layer with BNB testnet detection and switching.
- Real admin create/add/approve/fund/cancel flows, recipient claim, and authorized decryption reveal.
- Public event activity feed.
- ERC-7984 confidential token settlement adapter and mock-token tests.
- Landing page and dashboard visual alignment.

Next:

- Verify the new contract features end to end on BNB testnet (funding safety flag, claim window, reclaim/expired flow).
- Add external notification delivery providers (email/push) on top of the workspace API.
- Add organization/treasury enforcement directly into onchain actions.
- Mainnet hardening and independent security audit.

## Hackathon context

PayFlow Private was built for the Zama Developer Program / BNB Chain confidential finance track. The core thesis is simple: public chains should let teams prove payroll settlement without publishing compensation. See [hackathon.md](hackathon.md) and [docs/zama-sources.md](docs/zama-sources.md) for references and demo notes.
