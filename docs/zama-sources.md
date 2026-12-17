# Verified implementation references

These references were used for the Phase 2 contract implementation and remain part of the project context.

- [Zama first confidential contract tutorial](https://docs.zama.org/protocol/solidity-guides/foundry/tutorial/first-contract) — FHE contract structure and encrypted value handling.
- [Zama chains and RPC reference](https://docs.zama.org/protocol/solidity-guides/foundry/reference/chains-and-rpc) — supported chain and RPC configuration reference.
- [Zama protocol SDK](https://docs.zama.org/protocol/sdk) — SDK and client-side integration context.
- [Zama encrypted inputs guide](https://docs.zama.org/protocol/solidity-guides/confidential-smart-contracts/inputs.md) — external encrypted inputs and input proofs.
- [Zama ACL guide](https://docs.zama.org/protocol/solidity-guides/confidential-smart-contracts/acl.md) — permissions for encrypted values.
- [Zama Hardhat tutorial](https://docs.zama.org/protocol/solidity-guides/hardhat/tutorial) — Hardhat and FHEVM testing workflow.
- [Zama BNB Developer Program announcement](https://www.zama.org/post/zama-developer-program-mainnet-season-6-build-confidential-finance-on-bnb-chain) — BNB-focused hackathon context and mock token addresses used by this project.

The contract implementation and tests are kept in `contracts/PrivatePayroll.sol` and `test/PrivatePayroll.ts`. The references describe the APIs and protocol concepts; the project code remains the source of truth for the current settlement boundary.
