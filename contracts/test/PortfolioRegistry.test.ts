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
});
