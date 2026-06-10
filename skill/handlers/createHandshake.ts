import { getContracts } from "../lib/escrow";
import { ethers } from "ethers";
import * as fs from "fs";
import * as path from "path";

interface HandshakeInput {
  provider: string;
  token: string;
  amount: string;
  duration: number;
  verificationCriteria: any;
}

export async function createHandshake(input: HandshakeInput) {
  // Validate inputs
  if (!ethers.isAddress(input.provider)) throw new Error("Invalid provider address");
  if (!ethers.isAddress(input.token)) throw new Error("Invalid token address");
  if (isNaN(Number(input.amount)) || Number(input.amount) <= 0) throw new Error("Invalid amount");
  if (isNaN(input.duration) || input.duration < 60) throw new Error("Invalid duration");
  if (!input.verificationCriteria || !input.verificationCriteria.type) throw new Error("Invalid verification criteria");

  const { factoryContract, wallet } = getContracts();

  // Hash criteria off-chain
  const criteriaJson = JSON.stringify(input.verificationCriteria);
  const criteriaHash = ethers.keccak256(ethers.toUtf8Bytes(criteriaJson));

  // Call contract factory
  const tx = await factoryContract.createHandshake(
    input.provider,
    input.token,
    input.amount,
    input.duration,
    criteriaHash
  );
  
  const receipt = await tx.wait();

  // Find NewHandshakeCreated event
  const factoryInterface = factoryContract.interface;
  let handshakeId = "";
  let deadline = 0;

  for (const log of receipt.logs) {
    try {
      const parsedLog = factoryInterface.parseLog({
        topics: log.topics as string[],
        data: log.data
      });
      if (parsedLog && parsedLog.name === "NewHandshakeCreated") {
        handshakeId = parsedLog.args[0];
        deadline = Number(parsedLog.args[5]);
        break;
      }
    } catch (e) {
      // Ignore logs that cannot be parsed by this interface
    }
  }

  if (!handshakeId) {
    throw new Error("Failed to retrieve handshakeId from transaction events");
  }

  // Save metadata locally (simulating off-chain decentralized storage)
  const metadataPath = path.join(__dirname, "../../handshake-metadata.json");
  let metadata: Record<string, any> = {};
  if (fs.existsSync(metadataPath)) {
    metadata = JSON.parse(fs.readFileSync(metadataPath, "utf8"));
  }

  metadata[handshakeId] = {
    requester: wallet.address,
    provider: input.provider,
    token: input.token,
    amount: input.amount,
    deadline,
    verificationCriteria: input.verificationCriteria,
    status: "PROPOSED"
  };

  fs.writeFileSync(metadataPath, JSON.stringify(metadata, null, 2), "utf8");

  return {
    handshakeId,
    status: "PROPOSED",
    deadline: new Date(deadline * 1000).toISOString()
  };
}
