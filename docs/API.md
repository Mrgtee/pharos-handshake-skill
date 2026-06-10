# pharos-handshake API Specifications

This document outlines the JSON inputs and outputs for each command supported by the **pharos-handshake** skill module.

---

## `createHandshake`
Proposes a new handshake agreement between a buyer (requester) and a provider. Creates an escrow record on-chain.

### Parameters
*   `provider` (string, required): Service provider's ethereum address.
*   `token` (string, required): Address of ERC20 payment token.
*   `amount` (string, required): Payment amount in wei.
*   `duration` (integer, required): Timeframe in seconds before timeout.
*   `verificationCriteria` (object, required): Rules for verifying deliverables.
    *   `type` (string, required): Either `"hash_match"` or `"size_check"`.
    *   `expectedHash` (string, optional): Keccak256 hash required for `"hash_match"`.
    *   `minBytes` (integer, optional): Min bytes required for `"size_check"`.

### Input Example
```json
{
  "provider": "0x70997970C51812dc3A010C7d01b50e0d17dc79C8",
  "token": "0x5FbDB2315678afecb367f032d93F642f64180aa3",
  "amount": "50000000000000000000",
  "duration": 3600,
  "verificationCriteria": {
    "type": "hash_match",
    "expectedHash": "0xe2947514a6bb4d238ff944bacb478cbed5efcae784d7bf4f2ff803b6b78690d8"
  }
}
```

### Output Example
```json
{
  "handshakeId": "0x98f6d7ab7a3a0044966f0945389dc9e86dae88c7a8412f4603b6b78690d8ef6a",
  "status": "PROPOSED",
  "deadline": "2026-06-10T19:35:00.000Z"
}
```

---

## `acceptHandshake`
Executed by the provider to accept the deal, locking the requester's funds in the escrow vault on-chain.

### Parameters
*   `handshakeId` (string, required): 32-byte hex ID of the handshake.

### Input Example
```json
{
  "handshakeId": "0x98f6d7ab7a3a0044966f0945389dc9e86dae88c7a8412f4603b6b78690d8ef6a"
}
```

### Output Example
```json
{
  "handshakeId": "0x98f6d7ab7a3a0044966f0945389dc9e86dae88c7a8412f4603b6b78690d8ef6a",
  "status": "ACTIVE"
}
```

---

## `submitDeliverable`
Executed by the provider to submit the raw deliverable data before the deadline.

### Parameters
*   `handshakeId` (string, required): 32-byte hex ID of the handshake.
*   `deliverableData` (string, required): Raw deliverable content to verify.
*   `dataUrl` (string, optional): External IPFS storage URL.

### Input Example
```json
{
  "handshakeId": "0x98f6d7ab7a3a0044966f0945389dc9e86dae88c7a8412f4603b6b78690d8ef6a",
  "deliverableData": "market analysis content details...",
  "dataUrl": "ipfs://QmXoypizjW3WknFixtdKLw51n7sGd9qvf2b610c2"
}
```

### Output Example
```json
{
  "handshakeId": "0x98f6d7ab7a3a0044966f0945389dc9e86dae88c7a8412f4603b6b78690d8ef6a",
  "status": "SUBMITTED",
  "deliverableHash": "0xe2947514a6bb4d238ff944bacb478cbed5efcae784d7bf4f2ff803b6b78690d8"
}
```

---

## `verifyAndRelease`
Triggers automated off-chain verification against the handshake criteria and executes on-chain release of escrowed funds.

### Parameters
*   `handshakeId` (string, required): 32-byte hex ID of the handshake.

### Input Example
```json
{
  "handshakeId": "0x98f6d7ab7a3a0044966f0945389dc9e86dae88c7a8412f4603b6b78690d8ef6a"
}
```

### Output Example (Success)
```json
{
  "success": true,
  "status": "COMPLETED",
  "verificationResult": "PASS",
  "reason": "Hash match successful"
}
```

### Output Example (Failure)
```json
{
  "success": false,
  "status": "SUBMITTED",
  "verificationResult": "FAIL",
  "reason": "Hash mismatch. Expected 0xabc..., got 0xdef..."
}
```

---

## `raiseDispute`
Flags a handshake transaction as disputed due to verification failure or unmet quality standards.

### Parameters
*   `handshakeId` (string, required): 32-byte hex ID of the handshake.
*   `reason` (string, required): Reason description.

### Input Example
```json
{
  "handshakeId": "0x98f6d7ab7a3a0044966f0945389dc9e86dae88c7a8412f4603b6b78690d8ef6a",
  "reason": "Analysis does not contain required segment data"
}
```

### Output Example
```json
{
  "handshakeId": "0x98f6d7ab7a3a0044966f0945389dc9e86dae88c7a8412f4603b6b78690d8ef6a",
  "status": "DISPUTED"
}
```

---

## `getReputation`
Queries an agent's on-chain reputation score, successes, timeouts, and disputes.

### Parameters
*   `agentAddress` (string, required): Wallet address to query.

### Input Example
```json
{
  "agentAddress": "0x70997970C51812dc3A010C7d01b50e0d17dc79C8"
}
```

### Output Example
```json
{
  "address": "0x70997970C51812dc3A010C7d01b50e0d17dc79C8",
  "score": 113,
  "completedAsRequester": 0,
  "completedAsProvider": 1,
  "disputes": 0,
  "timeouts": 0,
  "lastActivity": "2026-06-10T17:35:44.000Z"
}
```
