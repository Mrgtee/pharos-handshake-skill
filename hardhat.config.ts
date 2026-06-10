import { HardhatUserConfig } from "hardhat/config";
import "@nomicfoundation/hardhat-toolbox";
import * as dotenv from "dotenv";

dotenv.config();

const PRIVATE_KEY = process.env.PRIVATE_KEY || "0xabc123abc123abc123abc123abc123abc123abc123abc123abc123abc123abc1";
const PHAROS_RPC_URL = process.env.PHAROS_RPC_URL || "https://atlantic.dplabs-internal.com";

const config: HardhatUserConfig = {
  solidity: {
    version: "0.8.20",
    settings: {
      evmVersion: "paris",
      optimizer: {
        enabled: true,
        runs: 200,
      },
    },
  },
  networks: {
    hardhat: {
      chainId: 1337,
    },
    pharosTestnet: {
      url: PHAROS_RPC_URL,
      accounts: [PRIVATE_KEY],
      chainId: 688689,
      timeout: 120000,
    },
  },
};

export default config;
