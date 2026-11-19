// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

contract PortfolioRegistry {
    struct Proof {
        bytes32 hash;
        string  cid;
        uint256 timestamp;
    }

    mapping(address => Proof[]) private proofs;

    event ProofStored(address indexed user, bytes32 hash, string cid, uint256 timestamp);

    function storeProof(bytes32 hash, string calldata cid) external {
        proofs[msg.sender].push(Proof(hash, cid, block.timestamp));
        emit ProofStored(msg.sender, hash, cid, block.timestamp);
    }

    function getProofs(address user) external view returns (Proof[] memory) {
        return proofs[user];
    }
}
