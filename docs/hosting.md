# Hosting on Vercel

The frontend is a static Vite app. The optional Workspace backend is not needed to host it.

## Deploy

1. Push the repository to GitHub.
2. In Vercel choose **Add New, Project** and import `Abbagigo13/Payflow`.
3. Framework preset: **Vite**. Build command `npm run build`. Output directory `dist`. Node.js 22.
4. Add the environment variables below, then deploy.

`vercel.json` already rewrites `/app`, `/docs`, `/verify`, `/privacy`, `/terms` and `/workspace` (and their subpaths) to `index.html`, so deep links work on refresh.

## Environment variables

Every `VITE_*` value is public and ends up in the browser bundle. Never put a private key in one.

| Variable | Required | Value |
| --- | --- | --- |
| `VITE_PAYFLOW_PAYROLL_ADDRESS` | Yes | `0xa74f431270ca7472192b92d0581bb36a95af717c` |
| `VITE_PAYFLOW_DEPLOY_BLOCK` | Yes | `151290272` |
| `VITE_PAYFLOW_CONFIDENTIAL_TOKEN_ADDRESS` | Recommended | `0xbD875FBC6048461f703691793049Da082CeF9e78` (cUSDCMock) |
| `VITE_PAYFLOW_PUBLIC_TOKEN_ADDRESS` | Recommended | `0xF468c93b4F9c5Fc72698d0674B7C5c61ceD124DC` (USDCMock) |
| `VITE_BNB_TESTNET_RPC_URL` | Recommended | Your own BNB testnet RPC URL (see the key note below). Built-in public RPCs are used if empty. |
| `VITE_BNB_TESTNET_RPC_URL_2`, `_3` | Optional | Fallback RPC URLs, tried in order. |
| `VITE_SEPOLIA_RPC_URL` | Optional | Ethereum Sepolia RPC. The Zama SDK verifies the FHE public key against a contract on Sepolia. Public endpoints are used if empty. |
| `VITE_API_URL` | Leave unset | Only set it if you host the Workspace backend. When unset, `/workspace` shows a preview page that explains the module and how to run it locally. |

Deploy-only values (`BNB_TESTNET_RPC_URL`, `BNB_TESTNET_PRIVATE_KEY`, `PAYFLOW_CONFIDENTIAL_TOKEN_ADDRESS`) stay on your own machine. Do not add them to Vercel.

## Human step: restrict the RPC key

If `VITE_BNB_TESTNET_RPC_URL` contains a provider key (for example an Alchemy key), it is visible to anyone who opens the site. In the provider dashboard restrict that key to the deployed domain (allowlist `https://<your-app>.vercel.app` and any custom domain) and to the BNB testnet network, so it cannot be reused elsewhere.

## Post-deploy checklist

- [ ] Open `/` and check the landing page and footer.
- [ ] Open `/docs` and use the "On this page" menu on a phone.
- [ ] Open `/verify?run=0` and check that the run loads, the event timeline fills in and the access checker answers.
- [ ] Open `/privacy` and `/terms`.
- [ ] Open `/app`, connect a wallet on BNB testnet and click **Get test tokens**.
- [ ] Create a run, add a payment, approve, fund (confirm each wallet prompt) and check that claims open.
- [ ] Confirm `/workspace` shows the Workspace preview page (unless you host the backend).
- [ ] Refresh each deep link once to confirm the rewrites work.

## The optional Workspace module

The Workspace (`/workspace`) needs the Express and Postgres backend in `server/`. It is not required for the confidential payroll flow and its roles and approvals are off-chain. To use it, host the backend separately, set `VITE_API_URL` to its public URL and set `CORS_ORIGIN` on the backend to your frontend URL.

## Dependency audit

`npm audit fix` (no breaking changes) was applied and fixed the `ws` advisory that came in through `ethers`. The remaining 13 high findings all come from one advisory in `zod` 3.x, used inside the Hardhat 3 tooling (compiler, test runner, keystore). They are build and test tools that run on a developer machine and are not part of the browser bundle. The only fix offered by npm is `npm audit fix --force`, which would downgrade Hardhat to 2.x, a breaking change that this project does not support. Re-check after the next Hardhat 3 release.
