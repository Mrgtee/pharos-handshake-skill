import { getContracts } from "../lib/escrow";
import { verifyDeliverable } from "../lib/verification";
import { ethers } from "ethers";
import * as fs from "fs";
import * as path from "path";

interface VerifyInput {
  handshakeId: string;
}

export async function verifyAndRelease(input: VerifyInput) {
  if (!ethers.isHexString(input.handshakeId, 32)) {
    throw new Error("Invalid handshake ID format");
  }

  // Load off-chain metadata
  const metadataPath = path.join(__dirname, "../../handshake-metadata.json");
  if (!fs.existsSync(metadataPath)) {
    throw new Error("Handshake metadata registry not found");
  }

  const metadata = JSON.parse(fs.readFileSync(metadataPath, "utf8"));
  const record = metadata[input.handshakeId];
  if (!record) {
    throw new Error(`No metadata record found for handshake ID: ${input.handshakeId}`);
  }

  if (record.status !== "SUBMITTED") {
    throw new Error(`Handshake must be in SUBMITTED status to verify. Current: ${record.status}`);
  }

  if (!record.deliverableData) {
    throw new Error("Deliverable data is missing in metadata storage");
  }

  // Execute verification engine check
  const verification = await verifyDeliverable(record.verificationCriteria, record.deliverableData);

  if (verification.pass) {
    const { factoryContract } = getContracts();
    
    // Call release on-chain from the authorized factory owner
    const tx = await factoryContract.releaseHandshake(input.handshakeId, "offchain_auto_verifier");
    await tx.wait();

    // Update local database record
    record.status = "COMPLETED";
    fs.writeFileSync(metadataPath, JSON.stringify(metadata, null, 2), "utf8");

    return {
      success: true,
      status: "COMPLETED",
      verificationResult: "PASS",
      reason: verification.reason
    };
  } else {
    return {
      success: false,
      status: "SUBMITTED",
      verificationResult: "FAIL",
      reason: verification.reason
    };
  }
}
