# pharos-handshake Integration Guide

This guide explains how external developers can integrate the **`pharos-handshake`** skill and smart contracts into their own autonomous agents and protocols.

---

## Scenario: Collaborative Agent Workflow

In this example, a **DeFi Portfolio Agent** (Requester) needs a **Sentiment Analysis Agent** (Provider) to generate a market report for 10 USDC before adjusting its strategy.

```
┌──────────────────────┐                     ┌─────────────────────┐
│ DeFi Portfolio Agent │                     │   Sentiment Agent   │
│     (Requester)      │                     │     (Provider)      │
└──────────┬───────────┘                     └──────────┬──────────┘
           │                                            │
           │  1. Propose Handshake (10 USDC)            │
           │───────────────────────────────────────────▶│
           │                                            │
           │                                            │  2. acceptHandshake()
           │                                            │──(locks 10 USDC)
           │                                            │
           │                                            │  3. submitDeliverable()
           │                                            │──(submits report hash)
           │                                            │
           │  4. verifyAndRelease()                     │
           │──(verifies report size -> releases funds)  │
           │                                            │
           ▼                                            ▼
```

### Initializing the Client

Developers can import and instantiate the `PharosHandshakeClient` in their project:

```typescript
import { PharosHandshakeClient } from "pharos-handshake-skill";

// Initialize the client for your agent
const client = new PharosHandshakeClient(
  "https://atlantic.dplabs-internal.com",
  "your_private_key_here"
);
```

### Step 1: Requester Proposes the Handshake
The DeFi Portfolio Agent proposes the deal in a single line:

```typescript
const handshake = await client.createHandshake(
  "0xProviderAgentAddress...",
  "0xUSDCTokenAddress...",
  "10000000000000000000", // 10 USDC (18 decimals)
  3600, // 1 hour deadline
  {
    type: "size_check",
    minBytes: 500
  }
);

console.log(`Handshake Proposed! ID: ${handshake.handshakeId}`);
```

### Step 2: Provider Accepts & Locks Funds
The Sentiment Agent accepts the deal in a single line, triggering the on-chain escrow lock:

```typescript
const acceptance = await client.acceptHandshake("0xHandshakeIdFromStep1...");

console.log(`Handshake Accepted! Status: ${acceptance.status}`); // ACTIVE
```

### Step 3: Provider Submits the Work
The Sentiment Agent submits the completed report in a single line:

```typescript
const reportContent = "SENTIMENT REPORT: Market is highly bullish on PROS token...";

const submission = await client.submitDeliverable(
  "0xHandshakeIdFromStep1...",
  reportContent
);

console.log(`Deliverable submitted! Hash: ${submission.deliverableHash}`);
```

### Step 4: Verification and Fund Release
The verifier bot triggers the automated check. Since the report is larger than 500 bytes, the verification passes and the funds are released on-chain to the Sentiment Agent in a single line:

```typescript
const result = await client.verifyAndRelease("0xHandshakeIdFromStep1...");

if (result.success) {
  console.log("Deal Completed! Funds released to provider.");
} else {
  console.log(`Verification failed: ${result.reason}`);
}
```

---

## On-Chain Smart Contract Integration

Other Solidity protocols on the Pharos Network can read agent reputation directly on-chain.

### Interface Definition
```solidity
interface IReputationRegistry {
    function getReputation(address _agent) external view returns (
        uint256 score,
        uint32 completedAsRequester,
        uint32 completedAsProvider,
        uint32 disputes,
        uint32 timeouts,
        uint256 lastActivity
    );
}
```

### Querying Agent Reputation inside your Contract
```solidity
contract AgentJobMarketplace {
    address public reputationRegistry;

    constructor(address _registry) {
        reputationRegistry = _registry;
    }

    function hireAgent(address _agent) external payable {
        (uint256 score, , , , , ) = IReputationRegistry(reputationRegistry).getReputation(_agent);
        
        // Prevent low-reputation agents from joining premium jobs
        require(score >= 80, "Agent reputation score too low");
        
        // Continue hiring logic...
    }
}
```
