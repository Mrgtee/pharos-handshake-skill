import { expect } from "chai";
import { ethers } from "hardhat";
import { ReputationRegistry } from "../typechain-types";

describe("pharos-handshake Reputation Registry Tests", function () {
  let registry: ReputationRegistry;
  let owner: any;
  let authorized: any;
  let unauthorized: any;
  let agentA: any;
  let agentB: any;

  beforeEach(async function () {
    [owner, authorized, unauthorized, agentA, agentB] = await ethers.getSigners();
    
    const ReputationRegistryClass = await ethers.getContractFactory("ReputationRegistry");
    registry = (await ReputationRegistryClass.deploy()) as ReputationRegistry;
    await registry.waitForDeployment();
    
    // Set authorized caller as factory for testing
    await registry.setFactory(authorized.address);
  });

  it("should return default reputation for new agents", async function () {
    const rep = await registry.getReputation(agentA.address);
    expect(rep.score).to.equal(100);
    expect(rep.completedAsRequester).to.equal(0);
    expect(rep.completedAsProvider).to.equal(0);
    expect(rep.disputes).to.equal(0);
    expect(rep.timeouts).to.equal(0);
  });

  it("should prevent unauthorized callers from recordCompletion", async function () {
    await expect(
      registry.connect(unauthorized).recordCompletion(agentA.address, agentB.address, true)
    ).to.be.revertedWith("Not authorized");
  });

  it("should allow authorized caller to recordCompletion and increase score", async function () {
    await registry.connect(authorized).recordCompletion(agentA.address, agentB.address, true);
    
    const requesterRep = await registry.getReputation(agentA.address);
    const providerRep = await registry.getReputation(agentB.address);
    
    expect(requesterRep.score).to.equal(105); // 100 + 5
    expect(requesterRep.completedAsRequester).to.equal(1);
    
    expect(providerRep.score).to.equal(113); // 100 + 13 (before deadline bonus)
    expect(providerRep.completedAsProvider).to.equal(1);
  });

  it("should clamp reputation score at 0 and not allow negative score", async function () {
    // Timeout penalty is 20. If we trigger 6 timeouts, it should drop to 0 and stay there.
    for (let i = 0; i < 6; i++) {
      await registry.connect(authorized).recordTimeout(agentB.address);
    }
    
    const rep = await registry.getReputation(agentB.address);
    expect(rep.score).to.equal(0);
    expect(rep.timeouts).to.equal(6);
  });

  it("should clamp reputation score at maximum 1000", async function () {
    // Completed deal as provider awards 10 points. Let's record 95 completions.
    // 100 + 95 * 10 = 1050, but it should be clamped to 1000.
    for (let i = 0; i < 95; i++) {
      await registry.connect(authorized).recordCompletion(agentA.address, agentB.address, false);
    }
    
    const providerRep = await registry.getReputation(agentB.address);
    expect(providerRep.score).to.equal(1000);
  });
});
