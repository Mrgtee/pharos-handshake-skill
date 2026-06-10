import { getContracts } from "../lib/escrow";
import { ethers } from "ethers";
import * as fs from "fs";
import * as path from "path";

interface AcceptInput {
  handshakeId: string;
}

export async function acceptHandshake(input: AcceptInput) {
  if (!ethers.isHexString(input.handshakeId, 32)) {
    throw new Error("Invalid handshake ID format");
  }

  const { escrowContract } = getContracts();

  // Call acceptHandshake on-chain
  const tx = await escrowContract.acceptHandshake(input.handshakeId);
  await tx.wait();

  // Update local metadata status
  const metadataPath = path.join(__dirname, "../../handshake-metadata.json");
  if (fs.existsSync(metadataPath)) {
    const metadata = JSON.parse(fs.readFileSync(metadataPath, "utf8"));
    if (metadata[input.handshakeId]) {
      metadata[input.handshakeId].status = "ACTIVE";
      fs.writeFileSync(metadataPath, JSON.stringify(metadata, null, 2), "utf8");
    }
  }

  return {
    handshakeId: input.handshakeId,
    status: "ACTIVE"
  };
}
