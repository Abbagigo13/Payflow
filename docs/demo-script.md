# Demo video script (3 minutes)

One real payroll run on BNB testnet, then the public verification page, then an unauthorized wallet failing to decrypt.

Before recording: administrator wallet and recipient wallet both on BNB testnet with gas, a second "outsider" wallet ready, app open at `/app`, `/verify` open in another tab. Do the live steps yourself and check them first; this script describes what to show, not a recorded result.

| Time | Screen | Say |
| --- | --- | --- |
| 0:00 to 0:15 | Landing page hero | "Public chains prove a payment happened, but they also publish the salary. PayFlow Private keeps amounts encrypted while the workflow stays verifiable." |
| 0:15 to 0:35 | `/app` with the administrator wallet connected | "I am the administrator. This is BNB testnet. First I get test tokens, which mints and wraps cUSDCMock." Click **Get test tokens**. |
| 0:35 to 1:00 | Create run, add payment, approve | "I create a run and add one recipient. The amount is encrypted in my browser before it leaves. Approval locks the run." |
| 1:00 to 1:30 | Fund the run | "Funding is two steps. The contract pulls the encrypted total. The app then decrypts an encrypted flag to check it really worked, and only then opens claims. If my balance had been too low, the run would stay Approved and I could top up." Show the wallet prompts and the run turning Funded. |
| 1:30 to 1:55 | Switch to the recipient wallet | "Now I am the recipient. I claim and reveal my own amount with a signed decryption permit." Click **Claim**, then **Reveal**. |
| 1:55 to 2:25 | `/verify?run=0` | "Anyone can check this run without a wallet. Status, counts, every event with its BscScan link, and the encrypted handles. No amounts are shown because none are public." Scroll the timeline and the handles table. |
| 2:25 to 2:50 | Access checker and unauthorized reveal | "The access checker asks Zama's ACL contract who may decrypt. The contract, the recipient and the administrator can. A random address cannot." Switch to the outsider wallet and click **Try to reveal this payment with my connected wallet**. Show the friendly "not authorized" message. |
| 2:50 to 3:00 | Docs, "Who can decrypt what" table | "Amounts are private, everything else is verifiable. It is a testnet prototype and not audited. Code is on GitHub." |

## Checklist while recording

- Do not show private keys, the keystore password or the `.env` files.
- Say that this is a testnet prototype.
- Keep the outsider-wallet demo honest: show the real error, do not edit it.
