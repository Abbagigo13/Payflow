// SPDX-License-Identifier: MIT
pragma solidity ^0.8.27;

import {FHE, euint64, ebool, externalEuint64} from "@fhevm/solidity/lib/FHE.sol";
import {ZamaBscConfig} from "@fhevm/solidity/config/ZamaConfig.sol";

/// @title Mock confidential token for tests
/// @dev Mirrors the parts of OpenZeppelin's ERC7984 that matter for PayFlow:
///      - a transfer with an insufficient balance does NOT revert, it moves 0 and returns
///        the amount that was actually moved;
///      - `setOperator(operator, until)` has no encrypted limit and `isOperator` returns a plain `bool`;
///      - ACL on the transferred amount goes to `from`, `to` and (transiently) the operator.
contract MockConfidentialToken is ZamaBscConfig {
    mapping(address => euint64) private _balances;
    mapping(address => mapping(address => uint48)) private _operatorUntil;

    event OperatorSet(address indexed holder, address indexed operator, uint48 until);
    event ConfidentialTransfer(address indexed from, address indexed to, euint64 amount);

    error InvalidRecipient();
    error UnauthorizedSpender();
    error UnauthorizedUseOfEncryptedAmount();

    /// @dev Same signature as OpenZeppelin ERC7984 (and the deployed cUSDCMock): no encrypted limit.
    function setOperator(address operator, uint48 until) external {
        _operatorUntil[msg.sender][operator] = until;
        emit OperatorSet(msg.sender, operator, until);
    }

    function isOperator(address holder, address spender) public view returns (bool) {
        return holder == spender || block.timestamp <= _operatorUntil[holder][spender];
    }

    function confidentialBalanceOf(address account) external view returns (euint64) {
        return _balances[account];
    }

    function mint(address to, externalEuint64 encryptedAmount, bytes calldata inputProof) external {
        euint64 minted = FHE.fromExternal(encryptedAmount, inputProof);
        euint64 newBalance = FHE.add(_balances[to], minted);
        FHE.allowThis(minted);
        FHE.allow(minted, to);
        FHE.allowThis(newBalance);
        FHE.allow(newBalance, to);
        _balances[to] = newBalance;
        emit ConfidentialTransfer(address(0), to, minted);
    }

    function confidentialTransfer(
        address to,
        externalEuint64 encryptedAmount,
        bytes calldata inputProof
    ) external returns (euint64) {
        return _transfer(msg.sender, msg.sender, to, FHE.fromExternal(encryptedAmount, inputProof));
    }

    function confidentialTransfer(address to, euint64 amount) external returns (euint64) {
        if (!FHE.isAllowed(amount, msg.sender)) revert UnauthorizedUseOfEncryptedAmount();
        return _transfer(msg.sender, msg.sender, to, amount);
    }

    function confidentialTransferFrom(
        address from,
        address to,
        externalEuint64 encryptedAmount,
        bytes calldata inputProof
    ) external returns (euint64) {
        return _transfer(msg.sender, from, to, FHE.fromExternal(encryptedAmount, inputProof));
    }

    function confidentialTransferFrom(address from, address to, euint64 amount) external returns (euint64) {
        if (!FHE.isAllowed(amount, msg.sender)) revert UnauthorizedUseOfEncryptedAmount();
        return _transfer(msg.sender, from, to, amount);
    }

    function _transfer(address operator, address from, address to, euint64 requested) internal returns (euint64) {
        if (to == address(0)) revert InvalidRecipient();
        if (!isOperator(from, operator)) revert UnauthorizedSpender();

        // Same behaviour as ERC-7984: not enough balance means "move 0", never a revert.
        ebool enough = FHE.ge(_balances[from], requested);
        euint64 transferred = FHE.select(enough, requested, FHE.asEuint64(0));

        euint64 newFrom = FHE.sub(_balances[from], transferred);
        euint64 newTo = FHE.add(_balances[to], transferred);

        FHE.allowThis(transferred);
        FHE.allow(transferred, from);
        FHE.allow(transferred, to);
        if (operator != from) FHE.allowTransient(transferred, operator);
        FHE.allowThis(newFrom);
        FHE.allow(newFrom, from);
        FHE.allowThis(newTo);
        FHE.allow(newTo, to);

        _balances[from] = newFrom;
        _balances[to] = newTo;
        emit ConfidentialTransfer(from, to, transferred);
        return transferred;
    }
}
