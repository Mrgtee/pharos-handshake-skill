import { ethers } from "ethers";

export interface VerificationCriteria {
  type: "hash_match" | "size_check";
  expectedHash?: string;
  minBytes?: number;
}

/**
 * Off-chain verification engine.
 * Decides if a deliverable meets the handshake agreement criteria.
 */
export async function verifyDeliverable(
  criteria: VerificationCriteria,
  deliverableData: string
): Promise<{ pass: boolean; reason: string }> {
  if (!criteria || !criteria.type) {
    return { pass: false, reason: "Missing verification criteria type" };
  }

  if (criteria.type === "hash_match") {
    if (!criteria.expectedHash) {
      return { pass: false, reason: "Missing expectedHash for hash_match validation" };
    }
    
    // Hash the input string (standard UTF-8 string to keccak256)
    const dataHash = ethers.keccak256(ethers.toUtf8Bytes(deliverableData));
    
    if (dataHash.toLowerCase() === criteria.expectedHash.toLowerCase()) {
      return { pass: true, reason: "Hash match successful" };
    } else {
      return {
        pass: false,
        reason: `Hash mismatch. Expected ${criteria.expectedHash}, got ${dataHash}`
      };
    }
  }

  if (criteria.type === "size_check") {
    const minBytes = criteria.minBytes || 0;
    const byteLength = Buffer.byteLength(deliverableData, "utf8");
    
    if (byteLength >= minBytes) {
      return { pass: true, reason: `Size check passed. Deliverable size: ${byteLength} bytes (Min: ${minBytes})` };
    } else {
      return {
        pass: false,
        reason: `Deliverable size too small. Got ${byteLength} bytes, required minimum of ${minBytes} bytes`
      };
    }
  }

  return { pass: false, reason: `Unknown verification criteria type: ${criteria.type}` };
}
