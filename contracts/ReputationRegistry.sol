// SPDX-License-Identifier: MIT
pragma solidity ^0.8.20;

/**
 * @title ReputationRegistry
 * @dev Maintains on-chain reputation metrics for agents participating in the pharos-handshake protocol.
 */
contract ReputationRegistry {
    address public factory;
    
    struct Reputation {
        uint256 score;
        uint32 completedAsRequester;
        uint32 completedAsProvider;
        uint32 disputes;
        uint32 timeouts;
        uint256 lastActivity;
    }
    
    mapping(address => Reputation) private reputations;
    
    event ReputationUpdated(address indexed agent, uint256 newScore, string reason);
    
    modifier onlyAuthorized() {
        require(
            msg.sender == factory || 
            (factory.code.length > 0 && IHandshakeFactory(factory).isRegisteredEscrow(msg.sender)),
            "Not authorized"
        );
        _;
    }
    
    constructor() {
        factory = msg.sender;
    }
    
    function setFactory(address _factory) external {
        require(factory == msg.sender, "Only current owner");
        factory = _factory;
    }
    
    function getReputation(address _agent) external view returns (
        uint256 score,
        uint32 completedAsRequester,
        uint32 completedAsProvider,
        uint32 disputes,
        uint32 timeouts,
        uint256 lastActivity
    ) {
        Reputation memory rep = reputations[_agent];
        uint256 currentScore = (rep.score == 0 && rep.lastActivity == 0) ? 100 : rep.score;
        return (
            currentScore,
            rep.completedAsRequester,
            rep.completedAsProvider,
            rep.disputes,
            rep.timeouts,
            rep.lastActivity
        );
    }
    
    function recordCompletion(address _requester, address _provider, bool _beforeDeadline) external onlyAuthorized {
        _initializeIfNew(_requester);
        _initializeIfNew(_provider);
        
        // Requester reputation increase
        reputations[_requester].completedAsRequester += 1;
        reputations[_requester].score = _addClamped(reputations[_requester].score, 5, 1000);
        reputations[_requester].lastActivity = block.timestamp;
        emit ReputationUpdated(_requester, reputations[_requester].score, "completed_deal_requester");
        
        // Provider reputation increase
        reputations[_provider].completedAsProvider += 1;
        uint256 bonus = _beforeDeadline ? 13 : 10;
        reputations[_provider].score = _addClamped(reputations[_provider].score, bonus, 1000);
        reputations[_provider].lastActivity = block.timestamp;
        emit ReputationUpdated(_provider, reputations[_provider].score, "completed_deal_provider");
    }
    
    function recordTimeout(address _provider) external onlyAuthorized {
        _initializeIfNew(_provider);
        
        reputations[_provider].timeouts += 1;
        reputations[_provider].score = _subClamped(reputations[_provider].score, 20);
        reputations[_provider].lastActivity = block.timestamp;
        emit ReputationUpdated(_provider, reputations[_provider].score, "timeout_penalty");
    }
    
    function recordDispute(address _plaintiff, address _defendant) external onlyAuthorized {
        _initializeIfNew(_plaintiff);
        _initializeIfNew(_defendant);
        
        reputations[_plaintiff].disputes += 1;
        reputations[_defendant].disputes += 1;
        
        reputations[_plaintiff].score = _subClamped(reputations[_plaintiff].score, 5);
        reputations[_defendant].score = _subClamped(reputations[_defendant].score, 5);
        
        reputations[_plaintiff].lastActivity = block.timestamp;
        reputations[_defendant].lastActivity = block.timestamp;
        
        emit ReputationUpdated(_plaintiff, reputations[_plaintiff].score, "dispute_penalty");
        emit ReputationUpdated(_defendant, reputations[_defendant].score, "dispute_penalty");
    }
    
    function recordDisputeResult(address _winner, address _loser) external onlyAuthorized {
        _initializeIfNew(_winner);
        _initializeIfNew(_loser);
        
        // Restore score for the winner, apply larger penalty to the loser
        reputations[_winner].score = _addClamped(reputations[_winner].score, 5, 1000); // Refund dispute penalty
        reputations[_loser].score = _subClamped(reputations[_loser].score, 15);
        
        reputations[_winner].lastActivity = block.timestamp;
        reputations[_loser].lastActivity = block.timestamp;
        
        emit ReputationUpdated(_winner, reputations[_winner].score, "dispute_won");
        emit ReputationUpdated(_loser, reputations[_loser].score, "dispute_lost");
    }
    
    function _initializeIfNew(address _agent) internal {
        if (reputations[_agent].score == 0 && reputations[_agent].lastActivity == 0) {
            reputations[_agent].score = 100;
        }
    }
    
    function _addClamped(uint256 _current, uint256 _amount, uint256 _max) internal pure returns (uint256) {
        uint256 next = _current + _amount;
        return next > _max ? _max : next;
    }
    
    function _subClamped(uint256 _current, uint256 _amount) internal pure returns (uint256) {
        if (_current <= _amount) return 0;
        return _current - _amount;
    }
}

interface IHandshakeFactory {
    function isRegisteredEscrow(address _escrow) external view returns (bool);
}
