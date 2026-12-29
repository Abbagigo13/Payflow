// SPDX-License-Identifier: MIT
pragma solidity ^0.8.27;

import {euint64, externalEuint64} from "@fhevm/solidity/lib/FHE.sol";

interface IConfidentialToken {
    function confidentialTransferFrom(
        address from,
        address to,
        externalEuint64 encryptedAmount,
        bytes calldata inputProof
    ) external returns (euint64);

    function confidentialTransfer(
        address to,
        externalEuint64 encryptedAmount,
        bytes calldata inputProof
    ) external returns (euint64);

    /// @dev Transfers an existing encrypted amount. The caller must already be allowed by the ACL for `amount`.
    function confidentialTransferFrom(address from, address to, euint64 amount) external returns (euint64);

    /// @dev Transfers an existing encrypted amount. The caller must already be allowed by the ACL for `amount`.
    function confidentialTransfer(address to, euint64 amount) external returns (euint64);
}
