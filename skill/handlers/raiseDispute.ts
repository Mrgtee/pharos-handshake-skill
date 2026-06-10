import { getContracts } from "../lib/escrow";
import { ethers } from "ethers";
import * as fs from "fs";
import * as path from "path";

interface DisputeInput {
  handshakeId: string;
  reason: string;
}

export async function raiseDispute(input: DisputeInput) {
  if (!ethers.isHexString(input.handshakeId, 32)) {
    throw new Error("Invalid handshake ID format");
  }
  if (!input.reason) {
    throw new Error("Dispute reason must be provided");
  }

  const { escrowContract } = getContracts();

  // Trigger dispute on-chain
  const tx = await escrowContract.raiseDispute(input.handshakeId);
  await tx.wait();

  // Update local metadata database
  const metadataPath = path.join(__dirname, "../../handshake-metadata.json");
  if (fs.existsSync(metadataPath)) {
    const metadata = JSON.parse(fs.readFileSync(metadataPath, "utf8"));
    if (metadata[input.handshakeId]) {
      metadata[input.handshakeId].status = "DISPUTED";
      metadata[input.handshakeId].disputeReason = input.reason;
      fs.writeFileSync(metadataPath, JSON.stringify(metadata, null, 2), "utf8");
    }
  }

  return {
    handshakeId: input.handshakeId,
    status: "DISPUTED"
  };
}
