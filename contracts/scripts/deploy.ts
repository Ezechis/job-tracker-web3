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

  // Only the canonical sepolia deployment is written to deployment.json (the
  // file the frontend consumes). Any other network (e.g. a local hardhat
  // verification run) writes a side file so it can never clobber the real one.
  const fileName =
    network.name === "sepolia"
      ? "deployment.json"
      : `deployment.${network.name}.json`;
  fs.writeFileSync(
    path.join(sharedDir, fileName),
    JSON.stringify(out, null, 2) + "\n"
  );

  if (network.name !== "sepolia") {
    console.warn(
      `WARNING: deployed to '${network.name}', not 'sepolia'. Wrote shared/${fileName} (not the canonical deployment.json).`
    );
  }
  console.log(`PortfolioRegistry deployed to ${address} on ${network.name}`);
  console.log(`Wrote shared/${fileName}`);
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
