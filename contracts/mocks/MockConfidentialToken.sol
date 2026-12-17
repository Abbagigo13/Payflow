// SPDX-License-Identifier: MIT
pragma solidity ^0.8.27;

import {FHE, euint64, externalEuint64} from "@fhevm/solidity/lib/FHE.sol";
import {ZamaBscConfig} from "@fhevm/solidity/config/ZamaConfig.sol";

contract MockConfidentialToken is ZamaBscConfig {
    mapping(address => euint64) private _balances;
    mapping(address => mapping(address => uint48)) private _operatorUntil;

    event OperatorSet(address indexed holder, address indexed operator, uint48 until);
    event ConfidentialTransfer(address indexed from, address indexed to, euint64 amount);

    error InvalidRecipient();
    error UnauthorizedSpender();

    function setOperator(address operator, uint48 until, externalEuint64 limit, bytes calldata inputProof) external {
        if (externalEuint64.unwrap(limit) != ~bytes32(0)) {
            euint64 limited = FHE.fromExternal(limit, inputProof);
            FHE.allowThis(limited);
            FHE.allow(limited, msg.sender);
            FHE.allow(limited, operator);
        }
        _operatorUntil[msg.sender][operator] = until;
        emit OperatorSet(msg.sender, operator, until);
    }

    function isOperator(address holder, address spender) external view returns (bool) {
        return holder == spender || _operatorUntil[holder][spender] >= block.timestamp;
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
        return _transfer(msg.sender, msg.sender, to, encryptedAmount, inputProof);
    }

    function confidentialTransferFrom(
        address from,
        address to,
        externalEuint64 encryptedAmount,
        bytes calldata inputProof
    ) external returns (euint64) {
        return _transfer(msg.sender, from, to, encryptedAmount, inputProof);
    }

    function _transfer(
        address operator,
        address from,
        address to,
        externalEuint64 encryptedAmount,
        bytes calldata inputProof
    ) internal returns (euint64) {
        if (to == address(0)) revert InvalidRecipient();
        if (from != operator && _operatorUntil[from][operator] < block.timestamp) revert UnauthorizedSpender();

        euint64 amount = FHE.fromExternal(encryptedAmount, inputProof);
        euint64 newFrom = FHE.sub(_balances[from], amount);
        euint64 newTo = FHE.add(_balances[to], amount);

        FHE.allowThis(amount);
        FHE.allow(amount, from);
        FHE.allow(amount, to);
        FHE.allowThis(newFrom);
        FHE.allow(newFrom, from);
        FHE.allowThis(newTo);
        FHE.allow(newTo, to);

        _balances[from] = newFrom;
        _balances[to] = newTo;
        emit ConfidentialTransfer(from, to, amount);
        return amount;
    }
}
