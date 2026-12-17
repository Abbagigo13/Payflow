# Design Guide

## Design direction

PayFlow Private uses a **privacy-native editorial finance** direction with a warm, high-contrast palette. The landing page introduces the product with a dark cinematic hero and an orange encrypted-payroll chart; the dashboard carries the same palette into a calm operational workspace.

Core idea: **public settlement, private financial state.**

The interface should feel:

- Trustworthy and operational.
- Privacy-aware without being cryptic.
- Editorial and modern on the landing page.
- Disciplined and legible inside the dashboard.
- Calm rather than hype-driven.

## Brand

- **Name:** PayFlow Private
- **Brand mark:** rounded square with three horizontal bars, tilted slightly. Orange-to-amber gradient on dark surfaces; same mark in the dashboard.
- **Tagline:** Private payroll for onchain teams.
- **Voice:** direct, calm, accountable, plain-language about encryption and limits.

## Color system

### Landing palette

| Token | Value | Usage |
| --- | --- | --- |
| Dark background | `#0b0807` | Hero, dark sections, footer CTA, header |
| Dark card | `#17100e` | Architecture diagram, terminal, dark cards |
| Deep ink | `#17110f` | Text on light surfaces |
| Muted ink | `#6f625c` | Secondary text on light surfaces |
| Cream canvas | `#f7f4f0` | Page background, alternating sections |
| Surface | `#fffdfb` | Cards and light panels |
| Blush | `#fbeee7` | Architecture section, privacy surfaces |
| Warm line | `#e9ded7` | Borders and dividers |
| Accent orange | `#ff5a2f` | Primary actions, chart bars, highlights |
| Accent deep | `#d92d1a` | Links, emphasis, icon accents |
| Accent soft | `#ffb08c` | Eyebrows on dark, secondary highlights |
| Amber highlight | `#ffb46b` | Chart gradient top |

### Dashboard palette

The dashboard shares the same tokens through global CSS variables in `src/styles.css`:

- `--canvas: #f7f4f0`
- `--surface: #fffdfb`
- `--surface-muted: #f0e9e3`
- `--ink: #17110f`
- `--ink-muted: #6f625c`
- `--line: #e9ded7`
- `--line-strong: #d9cbc2`
- `--indigo: #ff5a2f` (primary accent)
- `--indigo-dark: #d92d1a` (accent deep)
- `--privacy: #fbeee7` (blush privacy surface)
- `--privacy-ink: #b93a1c` (privacy text/icon accent)
- `--success: #1a7a5f`, `--success-surface: #e6f4ee`
- `--warning: #a65a12`, `--warning-surface: #fff0d9`
- `--danger: #b33a1f`, `--danger-surface: #fff1ec`

Primary buttons use an orange-to-red gradient matching the landing CTA. Brand marks, live dots, active navigation, privacy badges, and status highlights use the same warm accent family.

## Typography

| Role | Font | Notes |
| --- | --- | --- |
| Editorial display | Instrument Serif | Landing H1/H2 and large statements; italic emphasis in accent color |
| UI / dashboard headings | DM Sans | Dashboard titles, panel headings, compact labels |
| Body / UI | Inter | Paragraphs, controls, tables, forms |
| Data / mono | JetBrains Mono | Wallet addresses, transaction references, run IDs, terminal |

### Type behavior

- Landing display type is large, tight, and editorial: `clamp(54px, 7.6vw, 104px)` on the hero with line-height `0.94`.
- Section headings on the landing use Instrument Serif at `clamp(34px, 4vw, 54px)` with italic accent phrases.
- Dashboard headings use DM Sans with tight tracking for an operational feel.
- Monospace values are reserved for addresses, IDs, amounts, and terminal output.

## Landing page layout

`src/LandingPage.tsx` contains the marketing page; `lp-*` styles are scoped in `src/styles.css`.

### Sections

1. **Header** — sticky dark bar, brand mark, anchor navigation, "Open app" link, "Launch app" CTA, mobile menu.
2. **Hero (`#overview`)** — dark radial glow, centered editorial headline, short lede, primary/secondary CTAs, network/FHE metadata, animated orange bar chart with public status and encrypted amount overlay labels.
3. **Trust strip** — dark row with private compensation, verifiable settlement, selective access, and lifecycle proof points.
4. **Problem** — split card: dark visual with encrypted payroll mock on the left, problem copy and public-vs-private comparison on the right.
5. **Features (`#features`)** — dark section with three feature cards: encrypted amounts, recipient-scoped access, duplicate-claim protection. Each card has an index, icon, description, and metric label.
6. **How it works (`#how-it-works`)** — light section with four numbered steps: create, encrypt, fund/settle, reveal.
7. **Architecture (`#architecture`)** — blush section with explanatory copy, check list, and dark three-node diagram: Wallet → Zama SDK → Payroll contract.
8. **Documentation (`#documentation`)** — light resource grid with four doc cards.
9. **Getting started (`#getting-started`)** — dark split section with copy and a terminal panel showing setup/test/dev commands.
10. **FAQ (`#faq`)** — two-column layout with accordion questions.
11. **Footer CTA** — dark centered CTA with glow and primary/secondary actions.
12. **Footer** — brand, links, BNB testnet and Zama metadata.

### Landing motion

- Hero bars rise with staggered delays (`lp-bar-rise`).
- Cards lift subtly on hover.
- FAQ chevron rotates on open.
- All motion respects the global reduced-motion override.

## Dashboard layout

`src/App.tsx` contains the dashboard shell and views; shared CSS tokens live in `src/styles.css`.

### Shell

- **Desktop:** fixed 240px left sidebar with brand, workspace switcher, navigation, network card, and wallet card.
- **Main:** sticky top bar with breadcrumbs, network pill, role toggle, and wallet connection; scrollable content area.
- **Mobile:** sidebar becomes a slide-in drawer with backdrop; top bar shows menu trigger and compact brand; fixed bottom navigation.

### Administrator view

- Page intro with greeting and primary actions.
- Connect-wallet banner when disconnected.
- Metric cards: active runs, total recipients, pending claims, private settlements.
- Payroll runs panel with status badges, recipient counts, dates, loading/empty states, and row click to open run detail.
- Recent activity panel driven by public contract events, with empty state and tx links.
- Run detail modal:
  - Run metadata and public/private note.
  - Recipient list with authorized reveal control.
  - Add encrypted payment form (Draft only).
  - Lifecycle timeline.
  - Footer actions: approve, cancel, fund, explorer link.
  - Pending labels and inline error states.

### Recipient view

- Page intro and privacy explanation.
- Connect-wallet banner.
- Masked total summary card.
- Payment history cards:
  - Encrypted amount / revealing / revealed states.
  - Claimable / claimed / pending / cancelled statuses.
  - Claim button with pending state.
  - Reveal button with spinner, error, and hide state.
  - Authorized wallet footer.
- Privacy boundary side panel and help panel.

## Components and states

### Buttons

- Primary: orange gradient, white text, subtle lift on hover.
- Secondary: light surface, warm border, accent-deep text.
- Soft: blush surface, privacy-ink text.
- Ghost: transparent, muted text, surface-muted hover.
- Sizes: sm, md, lg. Disabled state reduces opacity and disables cursor.

### Status badges

- `Completed` / `Claimed` → success tone.
- `Funded` / `Claimable` → privacy tone (blush).
- `Approved` → accent tone.
- `Draft` / `Pending` / `Cancelled` → neutral tone.

### Privacy labels

- Encrypted values show a shield badge labeled "Encrypted" or "Authorized value".
- Revealed values switch to "Visible to you".
- Revealing state uses "Decrypting" / "Revealing…".

### Feedback states

- Loading/empty states use `.empty-state`.
- Form/reveal errors use `.form-error`.
- Toasts use success or error tone, with optional "View tx" explorer link.
- Busy actions show spinner icons and pending labels.

## Responsive model

- **> 1050px:** full multi-column landing and dashboard grids.
- **≤ 1050px:** landing split sections collapse; dashboard grid collapses to single column.
- **≤ 860px:** landing nav becomes dropdown; sidebar becomes drawer.
- **≤ 820px:** dashboard tables become stacked cards; bottom navigation appears.
- **≤ 600px:** landing CTA stacks, hero chart compresses, diagram nodes stack, doc/step grids become single column.

## Accessibility

- Semantic landmarks: header, nav, main, section, aside, footer.
- Buttons and links have visible focus rings using accent-tinted outlines.
- `aria-expanded` on FAQ buttons and mobile menu controls.
- Modal has `role="dialog"`, `aria-modal`, and labelled title.
- Form inputs have explicit labels.
- Color contrast is maintained between dark hero and light text, and dark ink on warm surfaces.
- Reduced-motion media query disables animations and transitions.

## Content principles

- Never show a plaintext payroll amount in public lists or activity.
- Use "encrypted amount" or "authorized value" language until the user explicitly reveals.
- Explain what is public and what is private in plain language.
- Be explicit that wallet addresses and timing remain public.
- Label demo mode versus live onchain mode clearly.
- Avoid claiming production readiness; call it a BNB testnet build.
