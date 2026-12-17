# PayFlow Private frontend architecture

## Chosen design

PayFlow Private uses a privacy-native editorial finance direction with operational dashboard discipline. It combines warm off-white surfaces and lavender encrypted-state treatments with indigo actions, mint confirmation states, restrained borders, and practical tables.

The brand essence is private payroll for onchain teams: calm, direct, and accountable. The interface should feel trustworthy, operational, and privacy-aware.

## Structure

- `src/main.tsx` mounts the React application.
- `src/App.tsx` owns route selection, mock app state, landing page composition, dashboard shell, and reusable content components.
- `src/styles.css` contains semantic color tokens, responsive layout rules, component styling, motion, focus states, and reduced-motion overrides.
- `public/manus-routes.json` describes the available routes for Preview and publication.

## Runtime

The frontend is a static Vite/React application with no server or database. It keeps dashboard data in memory, uses an injected browser wallet when one is available, and falls back to demo mode when no provider is installed. The wallet connector reads the active address and chain ID, requests the BNB testnet chain when needed, and never exposes private key material to the application.

When a wallet is connected on BNB testnet and `VITE_PAYFLOW_PAYROLL_ADDRESS` is configured, the app reads payroll runs and recipient payments from `PrivatePayroll`, submits real funding and claim transactions, and requests authorized Zama decryptions through `@fhevm/sdk` for the recipient reveal flow. Demo interactions remain available without a wallet or contract address.

The contract layer uses Hardhat 3, the Zama FHEVM Hardhat plugin, and `@fhevm/solidity`. `PrivatePayroll` targets the Zama BNB configuration and stores payment amounts as encrypted `euint64` handles. It tracks an encrypted run total, pulls the total from the administrator into the contract on funding through an ERC-7984 confidential token, and transfers each recipient's encrypted payment on claim. The administrator authorizes the payroll contract as a token operator before the first funding transaction.

## State boundaries

Public metadata is represented by run IDs, statuses, counts, dates, and transaction links. Confidential amounts are represented by masked values in the frontend, while the contract stores the actual payment amount as an encrypted FHE handle. The frontend does not treat visual masking as cryptographic protection. Contract permissions remain the security boundary.

The administrator can create, populate, approve, fund, and cancel a run within its permitted lifecycle. A recipient can claim only its own payment, and duplicate claims are rejected. The contract emits lifecycle and recipient events without plaintext amounts.

## Responsive model

Desktop uses a left navigation rail for the product shell. Mobile uses a sticky top bar and bottom navigation. Payroll tables become stacked cards below the mobile breakpoint. Landing content uses an editorial two-column hero that collapses to a single column.
