import { expect } from "chai";
import { ethers } from "hardhat";
import { mine, time } from "@nomicfoundation/hardhat-network-helpers";
import { HandshakeFactory, AgentEscrow, ReputationRegistry, MockToken } from "../typechain-types";

describe("pharos-handshake Escrow Tests", function () {
  let factory: HandshakeFactory;
  let escrow: AgentEscrow;
  let registry: ReputationRegistry;
  let token: MockToken;
  
  let owner: any;
  let requester: any;
  let provider: any;
  
  const AMOUNT = ethers.parseEther("100");
  const DURATION = 3600; // 1 hour
  const CRITERIA_HASH = ethers.keccak256(ethers.toUtf8Bytes("criteria"));
  const DELIVERABLE_HASH = ethers.keccak256(ethers.toUtf8Bytes("deliverable"));

  beforeEach(async function () {
    [owner, requester, provider] = await ethers.getSigners();
    
    // Deploy MockToken
    const MockTokenFactory = await ethers.getContractFactory("MockToken");
    token = (await MockTokenFactory.deploy()) as MockToken;
    await token.waitForDeployment();
    
    // Deploy HandshakeFactory (which deploys Escrow and Registry internally)
    const HandshakeFactoryClass = await ethers.getContractFactory("HandshakeFactory");
    factory = (await HandshakeFactoryClass.deploy()) as HandshakeFactory;
    await factory.waitForDeployment();
    
    const escrowAddress = await factory.agentEscrow();
    const registryAddress = await factory.reputationRegistry();
    
    escrow = (await ethers.getContractAt("AgentEscrow", escrowAddress)) as AgentEscrow;
    registry = (await ethers.getContractAt("ReputationRegistry", registryAddress)) as ReputationRegistry;
    
    // Mint tokens to requester and approve escrow contract
    await token.mint(requester.address, ethers.parseEther("1000"));
    await token.connect(requester).approve(escrowAddress, ethers.parseEther("1000"));
  });

  it("should deploy system contracts successfully", async function () {
    expect(await factory.owner()).to.equal(owner.address);
    expect(await factory.agentEscrow()).to.equal(await escrow.getAddress());
    expect(await factory.reputationRegistry()).to.equal(await registry.getAddress());
  });

  it("should create a handshake proposal successfully", async function () {
    const tx = await factory.connect(requester).createHandshake(
      provider.address,
      await token.getAddress(),
      AMOUNT,
      DURATION,
      CRITERIA_HASH
    );
    const receipt = await tx.wait();
    
    // Check event logs
    const event = receipt?.logs.find(
      (log: any) => log.fragment && log.fragment.name === "NewHandshakeCreated"
    );
    expect(event).to.not.be.undefined;
  });

  it("should accept a handshake and lock funds in escrow", async function () {
    const tx = await factory.connect(requester).createHandshake(
      provider.address,
      await token.getAddress(),
      AMOUNT,
      DURATION,
      CRITERIA_HASH
    );
    const receipt = await tx.wait();
    
    // Get HandshakeId from event
    const event = receipt?.logs.find((l: any) => l.fragment && l.fragment.name === "NewHandshakeCreated") as any;
    const handshakeId = event.args[0];

    const initialRequesterBalance = await token.balanceOf(requester.address);
    const initialEscrowBalance = await token.balanceOf(await escrow.getAddress());

    // Provider accepts handshake
    await escrow.connect(provider).acceptHandshake(handshakeId);
    
    const handshakeInfo = await escrow.getHandshake(handshakeId);
    expect(handshakeInfo.status).to.equal(1); // ACTIVE
    
    // Check balances
    expect(await token.balanceOf(requester.address)).to.equal(initialRequesterBalance - AMOUNT);
    expect(await token.balanceOf(await escrow.getAddress())).to.equal(initialEscrowBalance + AMOUNT);
  });

  it("should release escrow funds on verification completion", async function () {
    const tx = await factory.connect(requester).createHandshake(
      provider.address,
      await token.getAddress(),
      AMOUNT,
      DURATION,
      CRITERIA_HASH
    );
    const receipt = await tx.wait();
    const handshakeId = (receipt?.logs.find((l: any) => l.fragment && l.fragment.name === "NewHandshakeCreated") as any).args[0];

    await escrow.connect(provider).acceptHandshake(handshakeId);
    await escrow.connect(provider).submitDeliverable(handshakeId, DELIVERABLE_HASH);
    
    const initialProviderBalance = await token.balanceOf(provider.address);
    
    // Release via factory (admin/verifier trigger)
    await factory.connect(owner).releaseHandshake(handshakeId, "auto_verifier_bot");
    
    const handshakeInfo = await escrow.getHandshake(handshakeId);
    expect(handshakeInfo.status).to.equal(3); // COMPLETED
    expect(await token.balanceOf(provider.address)).to.equal(initialProviderBalance + AMOUNT);

    // Verify reputation scores increased
    const requesterRep = await registry.getReputation(requester.address);
    const providerRep = await registry.getReputation(provider.address);
    
    expect(requesterRep.score).to.equal(105); // 100 + 5
    expect(providerRep.score).to.equal(113); // 100 + 13 (before deadline bonus)
  });

  it("should trigger refund on deadline timeout", async function () {
    const tx = await factory.connect(requester).createHandshake(
      provider.address,
      await token.getAddress(),
      AMOUNT,
      DURATION,
      CRITERIA_HASH
    );
    const receipt = await tx.wait();
    const handshakeId = (receipt?.logs.find((l: any) => l.fragment && l.fragment.name === "NewHandshakeCreated") as any).args[0];

    await escrow.connect(provider).acceptHandshake(handshakeId);
    
    // Fast-forward time past deadline
    await time.increase(DURATION + 10);
    
    const initialRequesterBalance = await token.balanceOf(requester.address);
    
    // Claim refund
    await escrow.connect(requester).claimTimeoutRefund(handshakeId);
    
    const handshakeInfo = await escrow.getHandshake(handshakeId);
    expect(handshakeInfo.status).to.equal(5); // REFUNDED
    expect(await token.balanceOf(requester.address)).to.equal(initialRequesterBalance + AMOUNT);

    // Verify provider was penalized
    const providerRep = await registry.getReputation(provider.address);
    expect(providerRep.score).to.equal(80); // 100 - 20
  });

  it("should handle dispute raising and split resolutions", async function () {
    const tx = await factory.connect(requester).createHandshake(
      provider.address,
      await token.getAddress(),
      AMOUNT,
      DURATION,
      CRITERIA_HASH
    );
    const receipt = await tx.wait();
    const handshakeId = (receipt?.logs.find((l: any) => l.fragment && l.fragment.name === "NewHandshakeCreated") as any).args[0];

    await escrow.connect(provider).acceptHandshake(handshakeId);
    await escrow.connect(provider).submitDeliverable(handshakeId, DELIVERABLE_HASH);
    
    // Raise dispute
    await escrow.connect(requester).raiseDispute(handshakeId);
    
    const initialRequesterBalance = await token.balanceOf(requester.address);
    const initialProviderBalance = await token.balanceOf(provider.address);
    
    // Resolve dispute with 70% to requester, 30% to provider
    await factory.connect(owner).resolveHandshakeDispute(handshakeId, 70, 30);
    
    expect(await token.balanceOf(requester.address)).to.equal(initialRequesterBalance + (AMOUNT * 70n) / 100n);
    expect(await token.balanceOf(provider.address)).to.equal(initialProviderBalance + (AMOUNT * 30n) / 100n);

    // Verify reputation scores (dispute penalty applied, then result processed)
    // Both got -5 on raise, then requester got +5 (winner refund) and provider got -15 (loser penalty)
    const requesterRep = await registry.getReputation(requester.address);
    const providerRep = await registry.getReputation(provider.address);
    
    expect(requesterRep.score).to.equal(100); // 100 - 5 (raise) + 5 (win refund) = 100
    expect(providerRep.score).to.equal(80);  // 100 - 5 (raise) - 15 (lost penalty) = 80
  });
});
