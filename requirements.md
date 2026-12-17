# PayFlow Private frontend requirements

## Product

Build a responsive frontend for PayFlow Private, a confidential payroll and contractor-payment application for Web3 teams and DAOs.

## Scope

The first milestone includes a marketing landing page, an administrator dashboard, a recipient payment view, and reusable responsive components. Wallet connection, encryption, decryption, token transfers, and contract calls are represented with mock interactions until the backend integration milestone.

## Visual direction

Use the confirmed privacy-native editorial finance direction: warm off-white canvas, deep ink text, indigo primary actions, lavender encrypted-value surfaces, mint success states, restrained borders, and monospace wallet or transaction data.

## Required routes

- `/` — landing page with Overview, How It Works, Features, Architecture, Documentation, Getting Started, and FAQ sections
- `/app` — administrator dashboard with an interactive role toggle for the recipient view

## Interaction requirements

- Connect wallet mock action
- View payroll run detail
- Reveal an authorized mock payment amount
- Fund a draft payroll run
- Claim a recipient payment
- Responsive sidebar-to-bottom-navigation behavior
- Loading, empty, error, and success feedback states
- Reduced-motion support

## Privacy requirements

Do not expose plaintext payroll values in public activity lists. Mask confidential values by default. Use explicit privacy labels for encrypted and authorized states.
