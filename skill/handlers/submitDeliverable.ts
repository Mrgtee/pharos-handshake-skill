import { getContracts } from "../lib/escrow";
import { ethers } from "ethers";
import * as fs from "fs";
import * as path from "path";

interface SubmitInput {
  handshakeId: string;
  deliverableData: string;
  dataUrl?: string;
}

export async function submitDeliverable(input: SubmitInput) {
  if (!ethers.isHexString(input.handshakeId, 32)) {
    throw new Error("Invalid handshake ID format");
  }
  if (!input.deliverableData) {
    throw new Error("Deliverable data cannot be empty");
  }

  const { escrowContract } = getContracts();

  // Hash the deliverable data
  const dataHash = ethers.keccak256(ethers.toUtf8Bytes(input.deliverableData));

  // Submit on-chain
  const tx = await escrowContract.submitDeliverable(input.handshakeId, dataHash);
  await tx.wait();

  // Save the raw deliverable data off-chain locally
  const metadataPath = path.join(__dirname, "../../handshake-metadata.json");
  if (fs.existsSync(metadataPath)) {
    const metadata = JSON.parse(fs.readFileSync(metadataPath, "utf8"));
    if (metadata[input.handshakeId]) {
      metadata[input.handshakeId].status = "SUBMITTED";
      metadata[input.handshakeId].deliverableData = input.deliverableData;
      metadata[input.handshakeId].deliverableHash = dataHash;
      if (input.dataUrl) {
        metadata[input.handshakeId].dataUrl = input.dataUrl;
      }
      fs.writeFileSync(metadataPath, JSON.stringify(metadata, null, 2), "utf8");
    }
  }

  return {
    handshakeId: input.handshakeId,
    status: "SUBMITTED",
    deliverableHash: dataHash
  };
}
