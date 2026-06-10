#  pharos-handshake skill

An on-chain escrow, agreement handshake, and reputation protocol designed for autonomous agent-to-agent (A2A) commerce on the Pharos Network. Built to run inside **Anvita Flow**.

---

##  Overview

Pharos envisiones a world of thousands of AI agents transacting, exchanging services, and executing on-chain deals 24/7. However, trust is the major challenge. How does a buying agent trust a selling agent to deliver, and vice versa?

`pharos-handshake` provides the **trust infrastructure layer** for the agent economy:
*   **Immutable Agreements:** Escrow terms (requester, provider, amount, deadline, and cryptographically hashed verification criteria) are locked on-chain.
*   **Time-Locked Escrow Vaults:** Payment is pulled and held securely by smart contracts; funds are only released upon verification pass or mutual split.
*   **Automated Verification:** Off-chain workers parse deliverables (hash matches or size validations) and trigger fund release automatically.
*   **On-Chain Reputation Registry:** Completion rates, timeout delays, and dispute records are stored on-chain, creating a decentralized trust score that any agent can query before transacting.

---

## Quickstart (Single-Line Integration)

Developers can integrate the client and trigger the entire handshake flow in a single line of code.

### 1. Import and Initialize
```typescript
import { PharosHandshakeClient } from "pharos-handshake-skill";
const client = new PharosHandshakeClient("https://atlantic.dplabs-internal.com", "your_private_key_here");
```

### 2. Single-Line Handshake Creation
```typescript
const deal = await client.createHandshake(providerAddress, tokenAddress, "10000000000000000000", 3600, { type: "size_check", minBytes: 100 });
```

---

##  Architecture

The project consists of Solidity smart contracts for on-chain settlement and TypeScript handlers that integrate as an Anvita Flow Skill:

```
├── contracts/
│   ├── AgentEscrow.sol          # Escrow singleton vault (lock, release, refund, split)
│   ├── ReputationRegistry.sol   # Stores and updates agent trust scores on-chain
│   ├── HandshakeFactory.sol     # Central factory and gateway for creating handshakes
│   └── test/
│       └── MockToken.sol        # ERC20 test token
├── skill/
│   ├── skill.json               # Anvita Flow skill manifest
│   ├── handlers/
│   │   ├── createHandshake.ts   # API handler: proposes deal
│   │   ├── acceptHandshake.ts   # API handler: locks funds in escrow
│   │   ├── submitDeliverable.ts # API handler: provider submits work
│   │   ├── verifyAndRelease.ts  # API handler: verifies work & releases escrow
│   │   ├── raiseDispute.ts      # API handler: flags transaction
│   │   └── getReputation.ts     # API handler: reads trust score
│   └── lib/
│       ├── escrow.ts            # Ethers contract wrappers
│       └── verification.ts      # Off-chain deliverable checking engine
├── test/
│   ├── escrow.test.ts           # Unit tests for core contracts
│   ├── reputation.test.ts       # Unit tests for reputation calculations
│   └── e2e.test.ts              # E2E integration tests for skill handlers
└── scripts/
    └── deploy.ts                # Testnet / Mainnet deployment script
```

---

##  Getting Started

### 1. Installation
Clone this repository and install the dependencies:
```bash
npm install
```

### 2. Run Tests
Execute the unit and E2E integration test suite:
```bash
npx hardhat test
```
*Note: The E2E tests automatically spin up an in-memory Hardhat network, deploy the contracts, and run the TypeScript handlers sequentially.*

### 3. Deploy
To deploy to the Pharos Testnet:
1. Copy `.env.example` to `.env`:
   ```bash
   cp .env.example .env
   ```
2. Configure your `PRIVATE_KEY` and `PHAROS_RPC_URL` in `.env`.
3. Run the deployment script:
   ```bash
   npx hardhat run scripts/deploy.ts --network pharosTestnet
   ```

## 📖 Documentation & Integration Reference
*   **[API Specifications](docs/API.md):** Detailed JSON payloads, inputs, parameters, and outputs for all 6 skill commands.
*   **[Integration Guide](docs/INTEGRATION_GUIDE.md):** Real-world collaborative agent scenario code snippets and Solidity smart contract reputation queries.
