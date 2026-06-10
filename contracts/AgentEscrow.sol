// SPDX-License-Identifier: MIT
pragma solidity ^0.8.20;

interface IERC20 {
    function transfer(address to, uint256 value) external returns (bool);
    function transferFrom(address from, address to, uint256 value) external returns (bool);
    function balanceOf(address account) external view returns (uint256);
}

interface IReputationRegistry {
    function recordCompletion(address _requester, address _provider, bool _beforeDeadline) external;
    function recordTimeout(address _provider) external;
    function recordDispute(address _plaintiff, address _defendant) external;
    function recordDisputeResult(address _winner, address _loser) external;
}

/**
 * @title AgentEscrow
 * @dev Singleton vault managing agent handshake escrows, holding funds and interfacing with the ReputationRegistry.
 */
contract AgentEscrow {
    address public factory;
    address public reputationRegistry;
    
    enum HandshakeStatus {
        PROPOSED,
        ACTIVE,
        SUBMITTED,
        COMPLETED,
        DISPUTED,
        REFUNDED,
        RESOLVED
    }
    
    struct Handshake {
        address requester;
        address provider;
        address token;
        uint256 amount;
        uint256 deadline;
        bytes32 verificationCriteriaHash;
        bytes32 deliverableHash;
        HandshakeStatus status;
        uint256 createdAt;
        uint256 acceptedAt;
        uint256 submittedAt;
        uint256 disputeCreatedAt;
    }
    
    mapping(bytes32 => Handshake) private handshakes;
    uint256 public handshakeCount;
    
    bool private locked;
    
    event HandshakeCreated(
        bytes32 indexed handshakeId,
        address indexed requester,
        address indexed provider,
        address token,
        uint256 amount,
        uint256 deadline
    );
    event HandshakeAccepted(bytes32 indexed handshakeId);
    event DeliverableSubmitted(bytes32 indexed handshakeId, bytes32 deliverableHash);
    event HandshakeCompleted(bytes32 indexed handshakeId, string verifier);
    event HandshakeRefunded(bytes32 indexed handshakeId, string reason);
    event HandshakeDisputed(bytes32 indexed handshakeId, address indexed by);
    event HandshakeResolved(bytes32 indexed handshakeId, uint256 requesterAmount, uint256 providerAmount);
    
    modifier onlyFactory() {
        require(msg.sender == factory, "Only factory can invoke");
        _;
    }
    
    modifier nonReentrant() {
        require(!locked, "ReentrancyGuard: reentrant call");
        locked = true;
        _;
        locked = false;
    }
    
    constructor(address _reputationRegistry) {
        factory = msg.sender;
        reputationRegistry = _reputationRegistry;
    }
    
    function setFactory(address _factory) external {
        require(msg.sender == factory, "Only current factory");
        factory = _factory;
    }
    
    function createHandshake(
        address _requester,
        address _provider,
        address _token,
        uint256 _amount,
        uint256 _duration,
        bytes32 _criteriaHash
    ) external onlyFactory returns (bytes32) {
        handshakeCount++;
        bytes32 handshakeId = keccak256(abi.encodePacked(_requester, _provider, _amount, block.timestamp, handshakeCount));
        
        require(handshakes[handshakeId].requester == address(0), "Collision check failed");
        require(_provider != address(0), "Invalid provider");
        require(_requester != address(0), "Invalid requester");
        require(_amount > 0, "Amount must be positive");
        
        handshakes[handshakeId] = Handshake({
            requester: _requester,
            provider: _provider,
            token: _token,
            amount: _amount,
            deadline: block.timestamp + _duration,
            verificationCriteriaHash: _criteriaHash,
            deliverableHash: bytes32(0),
            status: HandshakeStatus.PROPOSED,
            createdAt: block.timestamp,
            acceptedAt: 0,
            submittedAt: 0,
            disputeCreatedAt: 0
        });
        
        emit HandshakeCreated(handshakeId, _requester, _provider, _token, _amount, handshakes[handshakeId].deadline);
        return handshakeId;
    }
    
    function acceptHandshake(bytes32 _handshakeId) external nonReentrant {
        Handshake storage handshake = handshakes[_handshakeId];
        require(handshake.status == HandshakeStatus.PROPOSED, "Handshake is not proposed");
        require(msg.sender == handshake.provider, "Only provider can accept");
        
        handshake.status = HandshakeStatus.ACTIVE;
        handshake.acceptedAt = block.timestamp;
        
        // Lock the funds into this contract
        require(
            IERC20(handshake.token).transferFrom(handshake.requester, address(this), handshake.amount),
            "Escrow lock transfer failed"
        );
        
        emit HandshakeAccepted(_handshakeId);
    }
    
    function submitDeliverable(bytes32 _handshakeId, bytes32 _deliverableHash) external {
        Handshake storage handshake = handshakes[_handshakeId];
        require(handshake.status == HandshakeStatus.ACTIVE, "Handshake is not active");
        require(msg.sender == handshake.provider, "Only provider can submit");
        require(block.timestamp <= handshake.deadline, "Deadline passed");
        
        handshake.deliverableHash = _deliverableHash;
        handshake.status = HandshakeStatus.SUBMITTED;
        handshake.submittedAt = block.timestamp;
        
        emit DeliverableSubmitted(_handshakeId, _deliverableHash);
    }
    
    function releaseEscrow(bytes32 _handshakeId, string calldata _verifier) external nonReentrant {
        Handshake storage handshake = handshakes[_handshakeId];
        require(
            handshake.status == HandshakeStatus.SUBMITTED || handshake.status == HandshakeStatus.ACTIVE,
            "Invalid status for release"
        );
        
        // Release can be triggered by:
        // 1. The requester manually approving
        // 2. The factory (representing the off-chain automated verification pass)
        require(msg.sender == handshake.requester || msg.sender == factory, "Unauthorized release");
        
        handshake.status = HandshakeStatus.COMPLETED;
        
        // Transfer funds to provider
        require(IERC20(handshake.token).transfer(handshake.provider, handshake.amount), "Release transfer failed");
        
        // Update reputation
        bool beforeDeadline = handshake.submittedAt <= handshake.deadline && handshake.submittedAt != 0;
        IReputationRegistry(reputationRegistry).recordCompletion(handshake.requester, handshake.provider, beforeDeadline);
        
        emit HandshakeCompleted(_handshakeId, _verifier);
    }
    
    function claimTimeoutRefund(bytes32 _handshakeId) external nonReentrant {
        Handshake storage handshake = handshakes[_handshakeId];
        require(
            handshake.status == HandshakeStatus.PROPOSED || 
            handshake.status == HandshakeStatus.ACTIVE || 
            handshake.status == HandshakeStatus.SUBMITTED,
            "Invalid status for refund"
        );
        
        // Requester can claim refund if:
        // 1. Handshake was never accepted and has expired
        // 2. Handshake was active but deadline has passed without submission
        require(block.timestamp > handshake.deadline, "Deadline has not passed");
        require(msg.sender == handshake.requester, "Only requester can claim refund");
        
        handshake.status = HandshakeStatus.REFUNDED;
        
        // Return funds to requester if they were locked
        if (handshake.acceptedAt > 0) {
            require(IERC20(handshake.token).transfer(handshake.requester, handshake.amount), "Refund transfer failed");
            // Apply timeout penalty to provider
            IReputationRegistry(reputationRegistry).recordTimeout(handshake.provider);
        }
        
        emit HandshakeRefunded(_handshakeId, "timeout");
    }
    
    function raiseDispute(bytes32 _handshakeId) external {
        Handshake storage handshake = handshakes[_handshakeId];
        require(
            handshake.status == HandshakeStatus.ACTIVE || handshake.status == HandshakeStatus.SUBMITTED,
            "Invalid status for dispute"
        );
        require(msg.sender == handshake.requester || msg.sender == handshake.provider, "Only parties can dispute");
        
        handshake.status = HandshakeStatus.DISPUTED;
        handshake.disputeCreatedAt = block.timestamp;
        
        // Record dispute penalty on reputation registry
        IReputationRegistry(reputationRegistry).recordDispute(handshake.requester, handshake.provider);
        
        emit HandshakeDisputed(_handshakeId, msg.sender);
    }
    
    function resolveDispute(
        bytes32 _handshakeId,
        uint256 _requesterShare,
        uint256 _providerShare
    ) external nonReentrant {
        Handshake storage handshake = handshakes[_handshakeId];
        require(handshake.status == HandshakeStatus.DISPUTED, "Handshake is not in dispute");
        require(_requesterShare + _providerShare == 100, "Split must equal 100%");
        
        // Disputes can be resolved by:
        // 1. The factory (representing system/orchestrator resolution)
        // 2. Both parties calling this (for mutual split - simplified to factory approval here)
        require(msg.sender == factory, "Only factory can resolve disputes");
        
        handshake.status = HandshakeStatus.RESOLVED;
        
        uint256 requesterAmount = (handshake.amount * _requesterShare) / 100;
        uint256 providerAmount = handshake.amount - requesterAmount; // Avoid precision loss
        
        if (requesterAmount > 0) {
            require(IERC20(handshake.token).transfer(handshake.requester, requesterAmount), "Dispute requester refund failed");
        }
        if (providerAmount > 0) {
            require(IERC20(handshake.token).transfer(handshake.provider, providerAmount), "Dispute provider payout failed");
        }
        
        // Award winner reputation, penalize loser
        if (_requesterShare > 50) {
            IReputationRegistry(reputationRegistry).recordDisputeResult(handshake.requester, handshake.provider);
        } else {
            IReputationRegistry(reputationRegistry).recordDisputeResult(handshake.provider, handshake.requester);
        }
        
        emit HandshakeResolved(_handshakeId, requesterAmount, providerAmount);
    }
    
    function getHandshake(bytes32 _handshakeId) external view returns (
        address requester,
        address provider,
        address token,
        uint256 amount,
        uint256 deadline,
        bytes32 verificationCriteriaHash,
        bytes32 deliverableHash,
        HandshakeStatus status,
        uint256 createdAt,
        uint256 acceptedAt
    ) {
        Handshake memory hs = handshakes[_handshakeId];
        return (
            hs.requester,
            hs.provider,
            hs.token,
            hs.amount,
            hs.deadline,
            hs.verificationCriteriaHash,
            hs.deliverableHash,
            hs.status,
            hs.createdAt,
            hs.acceptedAt
        );
    }
}
