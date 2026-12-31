# PayFlow Private: evidence for run 0

Generated: 2026-12-31T20:36:08.933Z

Everything below was read from BNB Smart Chain testnet. No payment amounts appear because none are public.

## Contracts

- Payroll contract: [0xa74f431270ca7472192b92d0581bb36a95af717c](https://testnet.bscscan.com/address/0xa74f431270ca7472192b92d0581bb36a95af717c)
- Confidential token (cUSDCMock): [0xbD875FBC6048461f703691793049Da082CeF9e78](https://testnet.bscscan.com/address/0xbD875FBC6048461f703691793049Da082CeF9e78)

## Run

- Status: Completed
- Recipients: 1
- Claimed: 1 of 1
- Funding submitted: yes
- Claim deadline: 2027-03-29T11:20:56.000Z

## Events

| Event | Block | Time (UTC) | Transaction |
| --- | --- | --- | --- |
| Payroll run created | 151292301 | 2026-12-29T11:18:04.000Z | [0x818090982b0cd770376d988d7460339dd722d7dde2e1452439690148e65f5b13](https://testnet.bscscan.com/tx/0x818090982b0cd770376d988d7460339dd722d7dde2e1452439690148e65f5b13) |
| Payment added | 151292428 | 2026-12-29T11:19:02.000Z | [0x0adbf545d6efaf9925286847d66c6993979d52b7a2f8f112c9bbabd566ba2f3e](https://testnet.bscscan.com/tx/0x0adbf545d6efaf9925286847d66c6993979d52b7a2f8f112c9bbabd566ba2f3e) |
| Payroll run approved | 151292471 | 2026-12-29T11:19:21.000Z | [0x18427f0f13c27e3afc8ce2b00fc8539fb7e13c21ec4dfa2bf0406abafeca6fcc](https://testnet.bscscan.com/tx/0x18427f0f13c27e3afc8ce2b00fc8539fb7e13c21ec4dfa2bf0406abafeca6fcc) |
| Funding submitted | 151292587 | 2026-12-29T11:20:13.000Z | [0xaa762bc0ad7c4f5d70c94f4b79407e6d24db2ee84cb30e577d54d54aee814aee](https://testnet.bscscan.com/tx/0xaa762bc0ad7c4f5d70c94f4b79407e6d24db2ee84cb30e577d54d54aee814aee) |
| Payroll run funded | 151292682 | 2026-12-29T11:20:56.000Z | [0x81bb721b4007660c607f476fd91041646741020740f00fe9754f54a74e4f52fa](https://testnet.bscscan.com/tx/0x81bb721b4007660c607f476fd91041646741020740f00fe9754f54a74e4f52fa) |
| Payment claimed | 151479240 | 2026-12-30T10:42:54.000Z | [0xb2a93326e5dba541fd075d4598f6f95eea6c6b3846199a2092c65bf5a3a77289](https://testnet.bscscan.com/tx/0xb2a93326e5dba541fd075d4598f6f95eea6c6b3846199a2092c65bf5a3a77289) |
| Payroll run completed | 151479240 | 2026-12-30T10:42:54.000Z | [0xb2a93326e5dba541fd075d4598f6f95eea6c6b3846199a2092c65bf5a3a77289](https://testnet.bscscan.com/tx/0xb2a93326e5dba541fd075d4598f6f95eea6c6b3846199a2092c65bf5a3a77289) |

## Encrypted payment handles

| Recipient | Claimed | Payment handle |
| --- | --- | --- |
| [0x6170873349c100A2C23f9C51383a6aA7b16Aa17C](https://testnet.bscscan.com/address/0x6170873349c100A2C23f9C51383a6aA7b16Aa17C) | true | `0x54045b23e2b47d0889975569ef1bca84bb1ef19e0f0000000000000000610500` |

## Access checks (Zama ACL `persistAllowed`)

### Administrator (administrator): `0x2A9DDA16F68c4e67A4A889B662Be682C2E784454`

| Encrypted value | Result | Matches design |
| --- | --- | --- |
| Payment 1 | can decrypt | yes |
| Run total | can decrypt | yes |
| Funded flag | can decrypt | yes |
| Unclaimed amount | can decrypt | yes |

### Recipient 1 (recipient): `0x6170873349c100A2C23f9C51383a6aA7b16Aa17C`

| Encrypted value | Result | Matches design |
| --- | --- | --- |
| Payment 1 | can decrypt | yes |
| Run total | can decrypt | yes |
| Funded flag | cannot decrypt | yes |
| Unclaimed amount | cannot decrypt | yes |

### Payroll contract (contract): `0xa74f431270ca7472192b92d0581bb36a95af717c`

| Encrypted value | Result | Matches design |
| --- | --- | --- |
| Payment 1 | can decrypt | yes |
| Run total | can decrypt | yes |
| Funded flag | can decrypt | yes |
| Unclaimed amount | can decrypt | yes |

### Random address (other): `0xcb37848c41f6636b176acde3f4cbe48e0b15f860`

| Encrypted value | Result | Matches design |
| --- | --- | --- |
| Payment 1 | cannot decrypt | yes |
| Run total | cannot decrypt | yes |
| Funded flag | cannot decrypt | yes |
| Unclaimed amount | cannot decrypt | yes |
