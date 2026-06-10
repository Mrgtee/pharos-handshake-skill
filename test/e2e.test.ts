import { expect } from "chai";
import { ethers } from "hardhat";
import * as fs from "fs";
import * as path from "path";
import { createHandshake } from "../skill/handlers/createHandshake";
import { acceptHandshake } from "../skill/handlers/acceptHandshake";
import { submitDeliverable } from "../skill/handlers/submitDeliverable";
import { verifyAndRelease } from "../skill/handlers/verifyAndRelease";
import { getReputation } from "../skill/handlers/getReputation";
import { raiseDispute } from "../skill/handlers/raiseDispute";
import { PharosHandshakeClient } from "../skill/index";

describe("pharos-handshake E2E Handler Integration Tests", function () {
  let factoryAddress: string;
  let escrowAddress: string;
  let registryAddress: string;
  let tokenAddress: string;
  let configBackup: string | null = null;

  let owner: any;
  let requester: any;
  let provider: any;

  const OWNER_PRIVATE_KEY = "0xac0974bec39a17e36ba4a6b4d238ff944bacb478cbed5efcae784d7bf4f2ff80"; // Signer 0
  const REQUESTER_PRIVATE_KEY = "0x59c6995e998f97a5a0044966f0945389dc9e86dae88c7a8412f4603b6b78690d"; // Signer 1
  const PROVIDER_PRIVATE_KEY = "0x5de4111afa1a4b94908f83103eb1f1706367c2e68ca870fc3fb9a804cdab365a"; // Signer 2

  const AMOUNT = ethers.parseEther("50").toString();
  const DURATION = 3600;

  before(async function () {
    [owner, requester, provider] = await ethers.getSigners();

    // Backup existing addresses file if present
    const configPath = path.join(__dirname, "../deployed-addresses.json");
    if (fs.existsSync(configPath)) {
      configBackup = fs.readFileSync(configPath, "utf8");
    }

    // Deploy MockToken
    const MockTokenClass = await ethers.getContractFactory("MockToken");
    const token = (await MockTokenClass.deploy()) as any;
    await token.waitForDeployment();
    tokenAddress = await token.getAddress();

    // Deploy HandshakeFactory
    const HandshakeFactoryClass = await ethers.getContractFactory("HandshakeFactory");
    const factory = await HandshakeFactoryClass.deploy();
    await factory.waitForDeployment();
    factoryAddress = await factory.getAddress();
    escrowAddress = await factory.agentEscrow();
    registryAddress = await factory.reputationRegistry();

    // Mint tokens to requester and approve escrow
    await token.mint(requester.address, ethers.parseEther("1000"));
    await token.connect(requester).approve(escrowAddress, ethers.parseEther("1000"));

    // Write addresses to config file for handlers to read
    fs.writeFileSync(
      configPath,
      JSON.stringify(
        {
          factoryAddress,
          escrowAddress,
          registryAddress
        },
        null,
        2
      ),
      "utf8"
    );

    // Initialize environment variables for handlers
    process.env.PHAROS_RPC_URL = "http://127.0.0.1:8545";
    process.env.FACTORY_ADDRESS = factoryAddress;
    process.env.ESCROW_ADDRESS = escrowAddress;
    process.env.REGISTRY_ADDRESS = registryAddress;
  });

  after(function () {
    // Clean up config file (restore backup or delete)
    const configPath = path.join(__dirname, "../deployed-addresses.json");
    if (configBackup) {
      fs.writeFileSync(configPath, configBackup, "utf8");
    } else if (fs.existsSync(configPath)) {
      fs.unlinkSync(configPath);
    }
    const metadataPath = path.join(__dirname, "../handshake-metadata.json");
    if (fs.existsSync(metadataPath)) {
      fs.unlinkSync(metadataPath);
    }
  });

  it("should run the full E2E flow from proposal to verification and release", async function () {
    const verificationCriteria = {
      type: "hash_match",
      expectedHash: ethers.keccak256(ethers.toUtf8Bytes("perfect deliverable data"))
    };

    // 1. Create Handshake (as Requester)
    process.env.PRIVATE_KEY = REQUESTER_PRIVATE_KEY;
    const createResult = await createHandshake({
      provider: provider.address,
      token: tokenAddress,
      amount: AMOUNT,
      duration: DURATION,
      verificationCriteria
    });

    expect(createResult.handshakeId).to.not.be.empty;
    expect(createResult.status).to.equal("PROPOSED");

    const handshakeId = createResult.handshakeId;

    // 2. Accept Handshake (as Provider)
    process.env.PRIVATE_KEY = PROVIDER_PRIVATE_KEY;
    const acceptResult = await acceptHandshake({ handshakeId });
    expect(acceptResult.status).to.equal("ACTIVE");

    // 3. Submit Deliverable (as Provider)
    const submitResult = await submitDeliverable({
      handshakeId,
      deliverableData: "perfect deliverable data"
    });
    expect(submitResult.status).to.equal("SUBMITTED");
    expect(submitResult.deliverableHash).to.equal(verificationCriteria.expectedHash);

    // 4. Verify and Release (as Owner/Verifier)
    process.env.PRIVATE_KEY = OWNER_PRIVATE_KEY;
    const verifyResult = await verifyAndRelease({ handshakeId });
    
    expect(verifyResult.success).to.be.true;
    expect(verifyResult.status).to.equal("COMPLETED");
    expect(verifyResult.verificationResult).to.equal("PASS");

    // 5. Get Reputation for requester and provider
    const requesterRep = await getReputation({ agentAddress: requester.address });
    const providerRep = await getReputation({ agentAddress: provider.address });

    expect(requesterRep.score).to.equal(105);
    expect(providerRep.score).to.equal(113);
  });

  it("should fail verification and reject release if deliverable does not match", async function () {
    const verificationCriteria = {
      type: "size_check",
      minBytes: 100
    };

    // 1. Create Handshake (as Requester)
    process.env.PRIVATE_KEY = REQUESTER_PRIVATE_KEY;
    const createResult = await createHandshake({
      provider: provider.address,
      token: tokenAddress,
      amount: AMOUNT,
      duration: DURATION,
      verificationCriteria
    });

    const handshakeId = createResult.handshakeId;

    // 2. Accept Handshake (as Provider)
    process.env.PRIVATE_KEY = PROVIDER_PRIVATE_KEY;
    await acceptHandshake({ handshakeId });

    // 3. Submit Deliverable with invalid size (too short, as Provider)
    await submitDeliverable({
      handshakeId,
      deliverableData: "too short"
    });

    // 4. Verify and Release (as Owner/Verifier) - Should fail
    process.env.PRIVATE_KEY = OWNER_PRIVATE_KEY;
    const verifyResult = await verifyAndRelease({ handshakeId });
    
    expect(verifyResult.success).to.be.false;
    expect(verifyResult.status).to.equal("SUBMITTED");
    expect(verifyResult.verificationResult).to.equal("FAIL");

    // 5. Raise Dispute (as Requester)
    process.env.PRIVATE_KEY = REQUESTER_PRIVATE_KEY;
    const disputeResult = await raiseDispute({
      handshakeId,
      reason: "Deliverable failed verification size check"
    });
    expect(disputeResult.status).to.equal("DISPUTED");
  });

  it("should run the E2E flow using the PharosHandshakeClient wrapper", async function () {
    const client = new PharosHandshakeClient("http://127.0.0.1:8545", REQUESTER_PRIVATE_KEY);
    
    const verificationCriteria = {
      type: "size_check",
      minBytes: 10
    };

    // 1. Create (as Requester via client)
    const createResult = await client.createHandshake(
      provider.address,
      tokenAddress,
      AMOUNT,
      DURATION,
      verificationCriteria
    );
    expect(createResult.handshakeId).to.not.be.empty;
    const handshakeId = createResult.handshakeId;

    // 2. Accept (as Provider via client)
    const providerClient = new PharosHandshakeClient("http://127.0.0.1:8545", PROVIDER_PRIVATE_KEY);
    const acceptResult = await providerClient.acceptHandshake(handshakeId);
    expect(acceptResult.status).to.equal("ACTIVE");

    // 3. Submit (as Provider via client)
    const submitResult = await providerClient.submitDeliverable(handshakeId, "valid deliverable content data");
    expect(submitResult.status).to.equal("SUBMITTED");

    // 4. Verify and Release (as Owner via client)
    const ownerClient = new PharosHandshakeClient("http://127.0.0.1:8545", OWNER_PRIVATE_KEY);
    const verifyResult = await ownerClient.verifyAndRelease(handshakeId);
    expect(verifyResult.success).to.be.true;

    // 5. Query Reputation
    const rep = await ownerClient.getReputation(provider.address);
    expect(rep.score).to.be.greaterThan(100);
  });
});
