import { getContracts } from "../lib/escrow";
import { ethers } from "ethers";

interface ReputationInput {
  agentAddress: string;
}

export async function getReputation(input: ReputationInput) {
  if (!ethers.isAddress(input.agentAddress)) {
    throw new Error("Invalid ethereum address");
  }

  const { registryContract } = getContracts();

  // Call on-chain registry
  const result = await registryContract.getReputation(input.agentAddress);

  return {
    address: input.agentAddress,
    score: Number(result[0]),
    completedAsRequester: Number(result[1]),
    completedAsProvider: Number(result[2]),
    disputes: Number(result[3]),
    timeouts: Number(result[4]),
    lastActivity: Number(result[5]) === 0 ? "never" : new Date(Number(result[5]) * 1000).toISOString()
  };
}
