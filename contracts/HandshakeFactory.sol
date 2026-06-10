// SPDX-License-Identifier: MIT
pragma solidity ^0.8.20;

import "./ReputationRegistry.sol";
import "./AgentEscrow.sol";

/**
 * @title HandshakeFactory
 * @dev Deploys the ReputationRegistry and AgentEscrow systems, serving as the administration and query gateway.
 */
contract HandshakeFactory {
    address public owner;
    address public reputationRegistry;
    address public agentEscrow;
    
    mapping(address => bool) private registeredEscrows;
    
    event NewHandshakeCreated(
        bytes32 indexed handshakeId,
        address indexed requester,
        address indexed provider,
        address token,
        uint256 amount,
        uint256 deadline
    );
    event DisputeResolvedByFactory(bytes32 indexed handshakeId, uint256 requesterShare, uint256 providerShare);
    
    modifier onlyOwner() {
        require(msg.sender == owner, "Only owner can call");
        _;
    }
    
    constructor() {
        owner = msg.sender;
        
        // Deploy registry
        ReputationRegistry registry = new ReputationRegistry();
        reputationRegistry = address(registry);
        
        // Deploy escrow singleton
        AgentEscrow escrow = new AgentEscrow(reputationRegistry);
        agentEscrow = address(escrow);
        
        // Link registry factory back to this factory
        registry.setFactory(address(this));
        // Link escrow factory back to this factory
        escrow.setFactory(address(this));
        
        // Register the escrow singleton
        registeredEscrows[address(escrow)] = true;
    }
    
    function isRegisteredEscrow(address _escrow) external view returns (bool) {
        return registeredEscrows[_escrow];
    }
    
    function createHandshake(
        address _provider,
        address _token,
        uint256 _amount,
        uint256 _duration,
        bytes32 _criteriaHash
    ) external returns (bytes32) {
        bytes32 handshakeId = AgentEscrow(agentEscrow).createHandshake(
            msg.sender,
            _provider,
            _token,
            _amount,
            _duration,
            _criteriaHash
        );
        
        emit NewHandshakeCreated(handshakeId, msg.sender, _provider, _token, _amount, block.timestamp + _duration);
        return handshakeId;
    }
    
    function releaseHandshake(bytes32 _handshakeId, string calldata _verifier) external onlyOwner {
        AgentEscrow(agentEscrow).releaseEscrow(_handshakeId, _verifier);
    }
    
    function resolveHandshakeDispute(
        bytes32 _handshakeId,
        uint256 _requesterShare,
        uint256 _providerShare
    ) external onlyOwner {
        AgentEscrow(agentEscrow).resolveDispute(_handshakeId, _requesterShare, _providerShare);
        emit DisputeResolvedByFactory(_handshakeId, _requesterShare, _providerShare);
    }
    
    function transferOwnership(address _newOwner) external onlyOwner {
        require(_newOwner != address(0), "Invalid address");
        owner = _newOwner;
    }
}
