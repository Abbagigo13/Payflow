# Submission checklist

Mark an item done only when you have checked it yourself. Unknown links are TODO.

## Codebase

- [x] Repository: https://github.com/Abbagigo13/Payflow
- [x] MIT license in `LICENSE`
- [x] README with problem, solution, how it works, limitations and a 5-minute test guide
- [x] `npm run check`, `npm test` (85), `npm run build`, `npm run server:typecheck`, `npm run contracts:test` (28) and `npm run test:e2e` (43) pass
- [x] `docs/evidence.md` generated from the live chain with `npm run evidence -- 0` (run 0 is Funded; re-run it after claiming to capture the claim)

## Live app

- [ ] Live app URL: TODO (deploy to Vercel, see `docs/hosting.md`)
- [x] Payroll contract on BNB testnet: `0xa74f431270ca7472192b92d0581bb36a95af717c`
- [ ] Open `/`, `/docs`, `/verify`, `/app`, `/privacy`, `/terms` on the deployed URL
- [ ] One full run tested with real wallets: fund, claim, reveal (TODO: human step)
- [ ] Unauthorized wallet reveal tested (TODO: human step)
- [ ] RPC key restricted to the deployed domain (TODO: human step)

## X thread

- [ ] Thread text written (TODO)
- [ ] Screenshots: dashboard, run modal, `/verify`, access checker (TODO)
- [ ] Link to the live app and to GitHub (TODO)

## Video

- [ ] Recorded following `docs/demo-script.md` (TODO)
- [ ] Video link: TODO

## Final answers to decide

- [ ] Governing law in the Terms of Service (placeholder in `/terms`)
- [ ] BNB testnet faucet link in the README and docs (placeholder)
- [ ] Live demo URL in the README (placeholder)
