import { ethers } from "hardhat";
import * as fs from "fs";
import * as path from "path";

async function main() {
  console.log("Starting deployment of pharos-handshake system...");

  const [deployer] = await ethers.getSigners();
  console.log(`Deployer address: ${deployer.address}`);
  
  const balance = await deployer.provider.getBalance(deployer.address);
  console.log(`Deployer balance: ${ethers.formatEther(balance)} ETH`);

  // Deploy HandshakeFactory
  const HandshakeFactoryClass = await ethers.getContractFactory("HandshakeFactory");
  const factory = await HandshakeFactoryClass.deploy();
  await factory.waitForDeployment();
  const factoryAddress = await factory.getAddress();
  console.log(`✓ HandshakeFactory deployed to: ${factoryAddress}`);

  // Retrieve registry and escrow addresses deployed by the factory constructor
  const escrowAddress = await factory.agentEscrow();
  const registryAddress = await factory.reputationRegistry();
  console.log(`✓ AgentEscrow (singleton) deployed to: ${escrowAddress}`);
  console.log(`✓ ReputationRegistry deployed to: ${registryAddress}`);

  // Write addresses to config file
  const addresses = {
    factoryAddress,
    escrowAddress,
    registryAddress
  };

  const configPath = path.join(__dirname, "../deployed-addresses.json");
  fs.writeFileSync(configPath, JSON.stringify(addresses, null, 2), "utf8");
  console.log(`✓ Saved deployed contract addresses to ${configPath}`);

  console.log("Deployment completed successfully!");
}

main()
  .then(() => process.exit(0))
  .catch((error) => {
    console.error("Deployment failed:", error);
    process.exit(1);
  });
