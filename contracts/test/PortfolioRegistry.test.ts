import { expect } from "chai";
import { ethers } from "hardhat";

async function deploy() {
  const [owner, other] = await ethers.getSigners();
  const Factory = await ethers.getContractFactory("PortfolioRegistry");
  const registry = await Factory.deploy();
  await registry.waitForDeployment();
  return { registry, owner, other };
}

const HASH_A = ethers.keccak256(ethers.toUtf8Bytes("portfolio-a"));
const CID_A = "bafybeigdyrexamplecidaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa";

describe("PortfolioRegistry", () => {
  it("stores a proof and returns it via getProofs", async () => {
    const { registry, owner } = await deploy();
    await registry.storeProof(HASH_A, CID_A);
    const proofs = await registry.getProofs(owner.address);
    expect(proofs.length).to.equal(1);
    expect(proofs[0].hash).to.equal(HASH_A);
    expect(proofs[0].cid).to.equal(CID_A);
    expect(proofs[0].timestamp).to.be.greaterThan(0n);
  });

  it("reports proofCount per user", async () => {
    const { registry, owner } = await deploy();
    expect(await registry.proofCount(owner.address)).to.equal(0n);
    await registry.storeProof(HASH_A, CID_A);
    expect(await registry.proofCount(owner.address)).to.equal(1n);
  });

  it("verify returns true + timestamp for a stored hash", async () => {
    const { registry, owner } = await deploy();
    await registry.storeProof(HASH_A, CID_A);
    const [exists, timestamp] = await registry.verify(owner.address, HASH_A);
    expect(exists).to.equal(true);
    expect(timestamp).to.be.greaterThan(0n);
  });

  it("verify returns false + 0 for an unknown hash", async () => {
    const { registry, owner } = await deploy();
    const unknown = ethers.keccak256(ethers.toUtf8Bytes("never-stored"));
    const [exists, timestamp] = await registry.verify(owner.address, unknown);
    expect(exists).to.equal(false);
    expect(timestamp).to.equal(0n);
  });
});
