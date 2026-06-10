import { ethers } from "ethers";
import * as fs from "fs";
import * as path from "path";
import * as dotenv from "dotenv";

dotenv.config();

// Load ABIs
const contractsDir = path.join(__dirname, "../../artifacts/contracts");
const factoryAbi = JSON.parse(fs.readFileSync(path.join(contractsDir, "HandshakeFactory.sol/HandshakeFactory.json"), "utf8")).abi;
const escrowAbi = JSON.parse(fs.readFileSync(path.join(contractsDir, "AgentEscrow.sol/AgentEscrow.json"), "utf8")).abi;
const registryAbi = JSON.parse(fs.readFileSync(path.join(contractsDir, "ReputationRegistry.sol/ReputationRegistry.json"), "utf8")).abi;
const erc20Abi = [
  "function transfer(address to, uint256 value) external returns (bool)",
  "function transferFrom(address from, address to, uint256 value) external returns (bool)",
  "function approve(address spender, uint256 value) external returns (bool)",
  "function balanceOf(address account) external view returns (uint256)",
  "function allowance(address owner, address spender) external view returns (uint256)"
];

// Helper to find deployed contract addresses
function getContractAddress(): { factoryAddress: string; escrowAddress: string; registryAddress: string } {
  // Check environment variables first
  if (process.env.FACTORY_ADDRESS && process.env.ESCROW_ADDRESS && process.env.REGISTRY_ADDRESS) {
    return {
      factoryAddress: process.env.FACTORY_ADDRESS,
      escrowAddress: process.env.ESCROW_ADDRESS,
      registryAddress: process.env.REGISTRY_ADDRESS
    };
  }

  // Fallback to local deployed addresses JSON file
  const configPath = path.join(__dirname, "../../deployed-addresses.json");
  if (fs.existsSync(configPath)) {
    return JSON.parse(fs.readFileSync(configPath, "utf8"));
  }

  // Fallbacks for testing
  return {
    factoryAddress: ethers.ZeroAddress,
    escrowAddress: ethers.ZeroAddress,
    registryAddress: ethers.ZeroAddress
  };
}

export function getProvider(): any {
  // Try to use Hardhat's provider if running inside hardhat test
  try {
    const hre = require("hardhat");
    if (hre && hre.ethers && hre.ethers.provider) {
      return hre.ethers.provider;
    }
  } catch (e) {
    // Hardhat not available, fallback to RPC
  }

  const rpcUrl = process.env.PHAROS_RPC_URL || "http://127.0.0.1:8545";
  return new ethers.JsonRpcProvider(rpcUrl);
}

export function getWallet(provider: ethers.JsonRpcProvider): ethers.Wallet {
  const privateKey = process.env.PRIVATE_KEY || "0xabc123abc123abc123abc123abc123abc123abc123abc123abc123abc123abc1";
  return new ethers.Wallet(privateKey, provider);
}

export function getContracts() {
  const provider = getProvider();
  const wallet = getWallet(provider);
  const { factoryAddress, escrowAddress, registryAddress } = getContractAddress();

  const factoryContract = new ethers.Contract(factoryAddress, factoryAbi, wallet);
  const escrowContract = new ethers.Contract(escrowAddress, escrowAbi, wallet);
  const registryContract = new ethers.Contract(registryAddress, registryAbi, wallet);

  return {
    provider,
    wallet,
    factoryAddress,
    escrowAddress,
    registryAddress,
    factoryContract,
    escrowContract,
    registryContract,
    erc20Abi
  };
}
