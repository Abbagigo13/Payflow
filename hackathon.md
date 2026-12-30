# Hackathon Notes

## Context

PayFlow Private is built for the **Zama Developer Program** confidential finance track on **BNB Chain**. The project demonstrates a real-world use of Zama FHEVM on BNB Smart Chain testnet: confidential payroll with encrypted payment amounts, ACL-enforced access (contract, recipient and administrator), and confidential token settlement.

References used during implementation are listed in [docs/zama-sources.md](docs/zama-sources.md), including Zama's confidential contract tutorials, ACL guide, encrypted inputs guide, SDK docs, and BNB Developer Program context.

## Track fit

The hackathon asks for confidential applications that use FHEVM meaningfully rather than as a cosmetic layer. PayFlow Private aligns by making encryption the core of the product:

- Payment amounts are stored as encrypted `euint64` handles.
- Access is enforced by onchain ACL permissions.
- The frontend reveals amounts only through authorized decryption permits.
- Settlement moves encrypted values through an ERC-7984 confidential token adapter.
- Public events expose lifecycle metadata without amounts.

## The problem we are addressing

Onchain payroll on public chains leaks compensation by default. Every payment reveals the recipient, token, and amount. For DAOs and onchain teams, that exposes contributor rates, contractor relationships, and payment history.

PayFlow Private answers a focused question:

> Can a team prove payroll settlement onchain without publishing anyone's salary?

## What we built

### Smart contracts

- `PrivatePayroll.sol`:
  - Administrator-controlled payroll lifecycle: Draft → Approved → Funded → Completed / Cancelled.
  - Encrypted recipient payment records.
  - Encrypted run total via FHE addition.
  - Duplicate-recipient and duplicate-claim protection.
  - Recipient, administrator, and contract ACL permissions.
  - Confidential token settlement on funding and claim.
- `IConfidentialToken.sol`:
  - Minimal ERC-7984 adapter boundary for confidential transfers.
- `MockConfidentialToken.sol`:
  - Local FHEVM token used to prove settlement behavior in tests.

### Security tests

11 contract tests cover:

- Encrypted amount storage and authorized decryption.
- Cross-recipient decryption rejection.
- Recipient payment isolation.
- Lifecycle locking after approval.
- Recipient-only claim and duplicate-claim rejection.
- Administrator-only lifecycle actions.
- Cancelled-run claim rejection and funded-run cancellation guard.
- Lifecycle ordering and immutable approved runs.
- Encrypted token settlement without double spending.
- Operator authorization requirement before funding.
- No plaintext amounts in event ABI or logs.

### Frontend

- Editorial landing page with dark hero, encrypted payroll chart, product story, workflow, architecture, documentation, getting started, and FAQ.
- Administrator dashboard with real wallet actions:
  - Create run.
  - Add encrypted payment using `@fhevm/sdk`.
  - Approve and cancel.
  - Fund with automatic confidential-token operator authorization.
  - Reveal recipient payment via signed Zama decryption permit.
  - Public event activity feed with BscScan links.
- Recipient dashboard:
  - Wallet-scoped payment list.
  - Claim transaction.
  - Authorized amount reveal with decrypting/error/revealed states.
- Demo fallback for reviewers without a wallet or deployed contract.

## Demo script

Use this flow for a live or recorded demo:

1. Open the landing page (`/`) and explain the public payroll problem.
2. Show the dark hero chart: public status is visible, encrypted amount is hidden.
3. Walk through the four-step flow: create, encrypt, fund/settle, reveal.
4. Open the dashboard (`/app`).
5. Connect the administrator wallet on BNB testnet.
6. Create a new payroll run.
7. Open the run, add a recipient address and an encrypted amount.
8. Approve the run.
9. Fund the run — the first funding also authorizes the payroll contract as token operator.
10. Switch the role toggle to recipient and connect the recipient wallet.
11. Claim the payment.
12. Reveal the authorized amount — show the decryption permit flow.
13. Switch back to admin and show the public activity feed: events and tx links, no plaintext amounts.

## What to emphasize to judges

- **Privacy is cryptographic, not visual.** Amounts are `euint64` handles; unauthorized wallets fail to decrypt.
- **Public verifiability is preserved.** Run status, counts, and claim events remain public.
- **Settlement is confidential.** Funding pulls an encrypted total; claim transfers an encrypted payment.
- **Security tests prove the invariants.** Cross-recipient decryption, duplicate claims, cancelled runs, and event privacy are tested.
- **Honest scope.** This is testnet software with a pinned adapter boundary; production features are deferred intentionally.

## Current status

Completed:

- Contract scaffold and settlement adapter.
- Hardhat/Zama environment.
- Contract tests.
- Wallet and BNB testnet layer.
- Real frontend actions for admin and recipient flows.
- Public activity feed.
- Landing/dashboard visual polish and palette alignment.

Not yet completed:

- BNB testnet deployment with the real confidential token address.
- End-to-end testnet rehearsal with funded wallets.
- Frontend automated integration/e2e tests.
- Organization accounts, notifications, compliance, advanced treasury.

## Submission checklist

- [ ] Set `PAYFLOW_CONFIDENTIAL_TOKEN_ADDRESS` and deploy `PrivatePayroll` to BNB testnet.
- [ ] Configure `.env.local` with deployed address, RPC URL, and deploy block.
- [ ] Record a demo showing admin lifecycle, recipient claim, and authorized reveal.
- [ ] Include transaction hashes and deployed contract address in submission.
- [ ] Link to README, architecture, security, and testing docs.
- [ ] Mention known limits: wallet addresses/timing public, testnet-only, unaudited.

## Why this matters beyond the hackathon

Confidential payroll is a concrete use case where FHE changes what is possible. Teams should not have to choose between public verifiability and private compensation. PayFlow Private shows a path where both coexist.
