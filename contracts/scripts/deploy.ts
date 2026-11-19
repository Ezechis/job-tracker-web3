import { ethers, artifacts, network } from "hardhat";
import * as fs from "fs";
import * as path from "path";

async function main() {
  const Factory = await ethers.getContractFactory("PortfolioRegistry");
  const registry = await Factory.deploy();
  await registry.waitForDeployment();
  const address = await registry.getAddress();

  const artifact = await artifacts.readArtifact("PortfolioRegistry");

  const out = {
    address,
    abi: artifact.abi,
    network: network.name,
    deployedAt: new Date().toISOString(),
  };

  const sharedDir = path.resolve(__dirname, "../../shared");
  fs.mkdirSync(sharedDir, { recursive: true });
  fs.writeFileSync(
    path.join(sharedDir, "deployment.json"),
    JSON.stringify(out, null, 2) + "\n"
  );

  console.log(`PortfolioRegistry deployed to ${address} on ${network.name}`);
  console.log(`Wrote shared/deployment.json`);
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
