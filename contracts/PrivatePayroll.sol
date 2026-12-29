// SPDX-License-Identifier: MIT
pragma solidity ^0.8.27;

import {FHE, euint64, ebool, externalEuint64} from "@fhevm/solidity/lib/FHE.sol";
import {ZamaBscConfig} from "@fhevm/solidity/config/ZamaConfig.sol";
import {IConfidentialToken} from "./interfaces/IConfidentialToken.sol";

/// @title PayFlow Private payroll core
/// @notice Stores payroll amounts as encrypted handles and enforces recipient-scoped access.
/// @dev Settlement uses an ERC-7984 confidential token. ERC-7984 transfers never revert on an
///      insufficient balance: they silently move 0 and return the amount actually moved.
///      This contract therefore records, per run, an encrypted "fully funded" flag and only
///      pays claims for runs that were really funded, so one run can never be paid out of
///      tokens that belong to another run.
///
///      Safety properties added on top of the basic lifecycle:
///      - Overflow-safe totals: if adding a payment would overflow the encrypted `uint64` run
///        total, that payment is stored as an encrypted 0 instead, so the total can never wrap
///        around and become smaller than the real sum. The administrator can decrypt every
///        payment before approving the run and will see the 0.
///      - Claim window: a funded run can be claimed for `CLAIM_WINDOW` after funding. After that,
///        claims are closed and the administrator can pull back whatever was never claimed with
///        `reclaimUnclaimed`, so tokens can not be locked in this contract forever.
contract PrivatePayroll is ZamaBscConfig {
    enum PayrollStatus {
        Draft,
        Approved,
        Funded,
        Completed,
        Cancelled,
        Expired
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

    /// @notice How long recipients can claim after a run is funded.
    uint64 public constant CLAIM_WINDOW = 90 days;

    address public immutable administrator;
    address public immutable confidentialToken;
    uint256 public nextRunId;

    mapping(uint256 runId => PayrollRun) private _runs;
    mapping(uint256 runId => address[]) private _recipients;
    mapping(uint256 runId => mapping(address recipient => Payment)) private _payments;
    mapping(uint256 runId => euint64) private _runTotals;
    /// @dev Encrypted flag: true only if the token really moved the full run total into this contract.
    mapping(uint256 runId => ebool) private _fundedOk;
    /// @dev Encrypted amount of this run's funds that recipients have not claimed yet.
    mapping(uint256 runId => euint64) private _unclaimed;
    mapping(uint256 runId => uint64) private _claimDeadline;
    /// @dev True once `fundPayrollRun` has been called for the run (the run may still be unfunded).
    mapping(uint256 runId => bool) private _fundingSubmitted;
    mapping(uint256 runId => bytes32) private _fundingReference;

    uint256 private _reentrancyStatus = 1;

    error NotAdministrator();
    error InvalidRecipient();
    error InvalidRun();
    error InvalidStatus();
    error DuplicateRecipient();
    error UnknownPayment();
    error AlreadyClaimed();
    error Reentrancy();
    error ClaimWindowOpen();
    error ClaimWindowClosed();
    error FundingNotSubmitted();

    event PayrollRunCreated(uint256 indexed runId, uint64 createdAt);
    event PaymentAdded(uint256 indexed runId, address indexed recipient);
    event PayrollRunApproved(uint256 indexed runId);
    event FundingSubmitted(uint256 indexed runId, bytes32 indexed fundingReference);
    event PayrollRunFunded(uint256 indexed runId, bytes32 indexed fundingReference);
    event PaymentClaimed(uint256 indexed runId, address indexed recipient);
    event PayrollRunCompleted(uint256 indexed runId);
    event PayrollRunCancelled(uint256 indexed runId);
    event PayrollRunExpired(uint256 indexed runId);

    modifier onlyAdministrator() {
        if (msg.sender != administrator) revert NotAdministrator();
        _;
    }

    modifier nonReentrant() {
        if (_reentrancyStatus != 1) revert Reentrancy();
        _reentrancyStatus = 2;
        _;
        _reentrancyStatus = 1;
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

    /// @notice Adds an encrypted payment to a draft run.
    /// @dev If adding the payment would overflow the encrypted run total, the payment is stored
    ///      as an encrypted 0 and the total is left unchanged.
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

        euint64 requested = FHE.fromExternal(encryptedAmount, inputProof);
        euint64 amount;
        euint64 runTotal;
        if (run.recipientCount == 0) {
            amount = requested;
            runTotal = requested;
        } else {
            euint64 previousTotal = _runTotals[runId];
            euint64 candidateTotal = FHE.add(previousTotal, requested);
            // An unsigned addition wrapped around exactly when the result is smaller than an operand.
            ebool noOverflow = FHE.ge(candidateTotal, previousTotal);
            amount = FHE.select(noOverflow, requested, FHE.asEuint64(0));
            runTotal = FHE.select(noOverflow, candidateTotal, previousTotal);
        }

        FHE.allowThis(amount);
        FHE.allow(amount, recipient);
        FHE.allow(amount, administrator);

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
    ///      The token does NOT revert when the administrator's balance is too low: it moves 0 instead.
    ///      The run therefore stays `Approved` after this call and recipients cannot claim yet. The
    ///      administrator decrypts the encrypted flag from `getFundedFlag` and, only if it is true,
    ///      calls `openClaims`. If it is false, nothing was lost: top up and call this function again.
    ///      Repeated calls are safe: only the part that is still missing is pulled, so the run can
    ///      never be charged twice.
    function fundPayrollRun(uint256 runId, bytes32 fundingReference) external onlyAdministrator nonReentrant {
        PayrollRun storage run = _run(runId);
        if (run.status != PayrollStatus.Approved) revert InvalidStatus();

        euint64 total = _runTotals[runId];
        // What this run already holds. A token transfer is all-or-nothing, so this is 0 or `total`.
        euint64 held = _fundingSubmitted[runId] ? _unclaimed[runId] : FHE.asEuint64(0);
        ebool alreadyFull = FHE.eq(held, total);
        euint64 missing = FHE.select(alreadyFull, FHE.asEuint64(0), total);

        FHE.allowTransient(missing, confidentialToken);
        euint64 transferred = IConfidentialToken(confidentialToken).confidentialTransferFrom(
            administrator,
            address(this),
            missing
        );

        euint64 newHeld = FHE.add(held, transferred);
        ebool fundedOk = FHE.eq(newHeld, total);
        FHE.allowThis(fundedOk);
        FHE.allow(fundedOk, administrator);
        _fundedOk[runId] = fundedOk;

        // What this run really holds: the full total if funding worked, otherwise 0.
        FHE.allowThis(newHeld);
        FHE.allow(newHeld, administrator);
        _unclaimed[runId] = newHeld;

        _fundingSubmitted[runId] = true;
        _fundingReference[runId] = fundingReference;
        emit FundingSubmitted(runId, fundingReference);
    }

    /// @notice Opens the claim window after the administrator confirmed (by decrypting `getFundedFlag`)
    ///         that the run is fully funded. Recipients can only claim after this call.
    function openClaims(uint256 runId) external onlyAdministrator {
        PayrollRun storage run = _run(runId);
        if (run.status != PayrollStatus.Approved) revert InvalidStatus();
        if (!_fundingSubmitted[runId]) revert FundingNotSubmitted();

        run.status = PayrollStatus.Funded;
        _claimDeadline[runId] = uint64(block.timestamp) + CLAIM_WINDOW;
        emit PayrollRunFunded(runId, _fundingReference[runId]);
    }

    /// @notice Transfers the recipient's encrypted payment from the payroll contract.
    /// @dev If the run was not fully funded, the payout is an encrypted 0 so that this run can
    ///      never spend tokens that belong to a different run.
    function claim(uint256 runId) external nonReentrant {
        PayrollRun storage run = _run(runId);
        if (run.status != PayrollStatus.Funded) revert InvalidStatus();
        if (block.timestamp > _claimDeadline[runId]) revert ClaimWindowClosed();
        Payment storage payment = _payments[runId][msg.sender];
        if (!payment.exists) revert UnknownPayment();
        if (payment.claimed) revert AlreadyClaimed();

        payment.claimed = true;
        run.claimedCount += 1;

        euint64 payout = FHE.select(_fundedOk[runId], payment.encryptedAmount, FHE.asEuint64(0));

        // Payouts of a run never exceed what the run holds, so this subtraction can not underflow.
        euint64 remaining = FHE.sub(_unclaimed[runId], payout);
        FHE.allowThis(remaining);
        FHE.allow(remaining, administrator);
        _unclaimed[runId] = remaining;

        FHE.allowTransient(payout, confidentialToken);
        IConfidentialToken(confidentialToken).confidentialTransfer(msg.sender, payout);

        emit PaymentClaimed(runId, msg.sender);

        if (run.claimedCount == run.recipientCount) {
            run.status = PayrollStatus.Completed;
            emit PayrollRunCompleted(runId);
        }
    }

    /// @notice After the claim window has closed, returns everything that was not claimed to the administrator.
    /// @dev Moves exactly this run's encrypted unclaimed balance, never funds of other runs.
    function reclaimUnclaimed(uint256 runId) external onlyAdministrator nonReentrant {
        PayrollRun storage run = _run(runId);
        if (run.status != PayrollStatus.Funded) revert InvalidStatus();
        if (block.timestamp <= _claimDeadline[runId]) revert ClaimWindowOpen();

        run.status = PayrollStatus.Expired;

        euint64 remaining = _unclaimed[runId];
        FHE.allowTransient(remaining, confidentialToken);
        IConfidentialToken(confidentialToken).confidentialTransfer(administrator, remaining);

        emit PayrollRunExpired(runId);
    }

    /// @notice Cancels a run that has not opened claims. If funding was already submitted, whatever
    ///         the run holds is returned to the administrator in the same transaction.
    function cancelPayrollRun(uint256 runId) external onlyAdministrator nonReentrant {
        PayrollRun storage run = _run(runId);
        if (run.status != PayrollStatus.Draft && run.status != PayrollStatus.Approved) revert InvalidStatus();
        run.status = PayrollStatus.Cancelled;

        if (_fundingSubmitted[runId]) {
            euint64 held = _unclaimed[runId];
            euint64 zero = FHE.asEuint64(0);
            FHE.allowThis(zero);
            FHE.allow(zero, administrator);
            _unclaimed[runId] = zero;

            FHE.allowTransient(held, confidentialToken);
            IConfidentialToken(confidentialToken).confidentialTransfer(administrator, held);
        }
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

    /// @notice Encrypted "fully funded" flag for a run. Only the administrator can decrypt it.
    function getFundedFlag(uint256 runId) external view returns (ebool) {
        _run(runId);
        return _fundedOk[runId];
    }

    /// @notice Encrypted amount of this run that has not been claimed yet. Only the administrator can decrypt it.
    function getEncryptedUnclaimed(uint256 runId) external view returns (euint64) {
        _run(runId);
        return _unclaimed[runId];
    }

    /// @notice True once the administrator has called `fundPayrollRun` for this run (it may still be unfunded).
    function isFundingSubmitted(uint256 runId) external view returns (bool) {
        _run(runId);
        return _fundingSubmitted[runId];
    }

    /// @notice Last timestamp at which recipients can claim. 0 until the run is funded.
    function getClaimDeadline(uint256 runId) external view returns (uint64) {
        _run(runId);
        return _claimDeadline[runId];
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