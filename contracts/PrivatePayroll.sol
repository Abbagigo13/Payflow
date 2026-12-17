// SPDX-License-Identifier: MIT
pragma solidity ^0.8.27;

import {FHE, euint64, externalEuint64} from "@fhevm/solidity/lib/FHE.sol";
import {ZamaBscConfig} from "@fhevm/solidity/config/ZamaConfig.sol";
import {IConfidentialToken} from "./interfaces/IConfidentialToken.sol";

/// @title PayFlow Private payroll core
/// @notice Stores payroll amounts as encrypted handles and enforces recipient-scoped access.
/// @dev This first slice deliberately separates encrypted payroll state from token settlement.
///      The confidential token adapter will be added after its BNB testnet interface is pinned.
contract PrivatePayroll is ZamaBscConfig {
    enum PayrollStatus {
        Draft,
        Approved,
        Funded,
        Completed,
        Cancelled
    }

    struct PayrollRun {
        PayrollStatus status;
        uint64 createdAt;
        uint32 recipientCount;
        uint32 claimedCount;
    }

    struct Payment {
        address recipient;
        euint64 encryptedAmount;
        bool claimed;
        bool exists;
    }

    address public immutable administrator;
    address public immutable confidentialToken;
    uint256 public nextRunId;

    mapping(uint256 runId => PayrollRun) private _runs;
    mapping(uint256 runId => address[]) private _recipients;
    mapping(uint256 runId => mapping(address recipient => Payment)) private _payments;
    mapping(uint256 runId => euint64) private _runTotals;

    error NotAdministrator();
    error InvalidRecipient();
    error InvalidRun();
    error InvalidStatus();
    error DuplicateRecipient();
    error UnknownPayment();
    error AlreadyClaimed();

    event PayrollRunCreated(uint256 indexed runId, uint64 createdAt);
    event PaymentAdded(uint256 indexed runId, address indexed recipient);
    event PayrollRunApproved(uint256 indexed runId);
    event PayrollRunFunded(uint256 indexed runId, bytes32 indexed fundingReference);
    event PaymentClaimed(uint256 indexed runId, address indexed recipient);
    event PayrollRunCompleted(uint256 indexed runId);
    event PayrollRunCancelled(uint256 indexed runId);

    modifier onlyAdministrator() {
        if (msg.sender != administrator) revert NotAdministrator();
        _;
    }

    constructor(address administrator_, address confidentialToken_) {
        if (administrator_ == address(0) || confidentialToken_ == address(0)) revert InvalidRecipient();
        administrator = administrator_;
        confidentialToken = confidentialToken_;
    }

    function createPayrollRun() external onlyAdministrator returns (uint256 runId) {
        runId = nextRunId++;
        _runs[runId] = PayrollRun({
            status: PayrollStatus.Draft,
            createdAt: uint64(block.timestamp),
            recipientCount: 0,
            claimedCount: 0
        });
        emit PayrollRunCreated(runId, uint64(block.timestamp));
    }

    function addPayment(
        uint256 runId,
        address recipient,
        externalEuint64 encryptedAmount,
        bytes calldata inputProof
    ) external onlyAdministrator {
        PayrollRun storage run = _run(runId);
        if (run.status != PayrollStatus.Draft) revert InvalidStatus();
        if (recipient == address(0)) revert InvalidRecipient();
        if (_payments[runId][recipient].exists) revert DuplicateRecipient();

        euint64 amount = FHE.fromExternal(encryptedAmount, inputProof);
        FHE.allowThis(amount);
        FHE.allow(amount, recipient);
        FHE.allow(amount, administrator);

        euint64 runTotal = run.recipientCount == 0 ? amount : FHE.add(_runTotals[runId], amount);
        FHE.allowThis(runTotal);
        FHE.allow(runTotal, administrator);
        _runTotals[runId] = runTotal;

        _payments[runId][recipient] = Payment({
            recipient: recipient,
            encryptedAmount: amount,
            claimed: false,
            exists: true
        });
        _recipients[runId].push(recipient);
        run.recipientCount += 1;
        emit PaymentAdded(runId, recipient);
    }

    function approvePayrollRun(uint256 runId) external onlyAdministrator {
        PayrollRun storage run = _run(runId);
        if (run.status != PayrollStatus.Draft || run.recipientCount == 0) revert InvalidStatus();
        run.status = PayrollStatus.Approved;
        emit PayrollRunApproved(runId);
    }

    /// @notice Pulls the encrypted run total from the administrator into the payroll contract.
    /// @dev The administrator must first authorize this contract as an operator on the confidential token.
    function fundPayrollRun(uint256 runId, bytes32 fundingReference) external onlyAdministrator {
        PayrollRun storage run = _run(runId);
        if (run.status != PayrollStatus.Approved) revert InvalidStatus();

        run.status = PayrollStatus.Funded;

        euint64 total = _runTotals[runId];
        FHE.allowTransient(total, confidentialToken);
        IConfidentialToken(confidentialToken).confidentialTransferFrom(
            administrator,
            address(this),
            externalEuint64.wrap(euint64.unwrap(total)),
            ""
        );

        emit PayrollRunFunded(runId, fundingReference);
    }

    /// @notice Transfers the recipient's encrypted payment from the payroll contract.
    function claim(uint256 runId) external {
        PayrollRun storage run = _run(runId);
        if (run.status != PayrollStatus.Funded) revert InvalidStatus();
        Payment storage payment = _payments[runId][msg.sender];
        if (!payment.exists) revert UnknownPayment();
        if (payment.claimed) revert AlreadyClaimed();

        payment.claimed = true;
        run.claimedCount += 1;

        euint64 amount = payment.encryptedAmount;
        FHE.allowTransient(amount, confidentialToken);
        IConfidentialToken(confidentialToken).confidentialTransfer(
            msg.sender,
            externalEuint64.wrap(euint64.unwrap(amount)),
            ""
        );

        emit PaymentClaimed(runId, msg.sender);

        if (run.claimedCount == run.recipientCount) {
            run.status = PayrollStatus.Completed;
            emit PayrollRunCompleted(runId);
        }
    }

    function cancelPayrollRun(uint256 runId) external onlyAdministrator {
        PayrollRun storage run = _run(runId);
        if (run.status == PayrollStatus.Funded || run.status == PayrollStatus.Completed || run.status == PayrollStatus.Cancelled) {
            revert InvalidStatus();
        }
        run.status = PayrollStatus.Cancelled;
        emit PayrollRunCancelled(runId);
    }

    function getPayrollRun(uint256 runId) external view returns (PayrollRun memory) {
        return _run(runId);
    }

    function getRecipients(uint256 runId) external view returns (address[] memory) {
        _run(runId);
        return _recipients[runId];
    }

    function getEncryptedPayment(uint256 runId, address recipient) external view returns (euint64) {
        Payment storage payment = _payments[runId][recipient];
        if (!payment.exists) revert UnknownPayment();
        return payment.encryptedAmount;
    }

    function getEncryptedTotal(uint256 runId) external view returns (euint64) {
        _run(runId);
        return _runTotals[runId];
    }

    function hasClaimed(uint256 runId, address recipient) external view returns (bool) {
        Payment storage payment = _payments[runId][recipient];
        if (!payment.exists) revert UnknownPayment();
        return payment.claimed;
    }

    function _run(uint256 runId) private view returns (PayrollRun storage run) {
        run = _runs[runId];
        if (run.createdAt == 0) revert InvalidRun();
    }
}
