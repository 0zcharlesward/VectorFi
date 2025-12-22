# VectorFi

VectorFi is a privacy-first mUSDT staking app built on Zama's FHEVM. It lets users claim a one-time mUSDT faucet,
stake encrypted balances, earn 1% daily interest, and withdraw or claim rewards at any time without revealing amounts
on-chain.

## Contents

- Overview
- Problems Solved
- Advantages
- Core Features
- User Journey
- How It Works (Smart Contracts)
- Interest Model
- Privacy Model
- Tech Stack
- Project Structure
- Configuration
- Local Development
- Sepolia Deployment
- Hardhat Tasks
- Frontend Development
- Limitations and Assumptions
- Future Roadmap
- License

## Overview

VectorFi demonstrates a full encrypted-token workflow: faucet claim, confidential wallet balance, encrypted staking,
and encrypted reward accrual. The contract maintains encrypted state while still enabling public verification of
aggregate staking totals.

## Problems Solved

- Protects user balances and staking amounts from public chain observers.
- Enables DeFi-style staking with encrypted principal and rewards.
- Provides a simple, transparent interest policy while preserving privacy.
- Demonstrates how to connect an FHE-enabled token to a modern React UI without relying on mock data.

## Advantages

- **Confidential balances**: Wallet, staked, and reward balances stay encrypted in contract storage.
- **User-controlled decryption**: Users decrypt their own values through FHEVM tooling and the relayer.
- **Predictable yield**: Fixed 1% daily interest with second-level accrual.
- **Anytime liquidity**: Stake and withdraw at any time without lockups.
- **On-chain enforcement**: Claims, stakes, and rewards are enforced by smart contracts, not off-chain logic.
- **Composable architecture**: Hardhat tasks, deployment scripts, and frontend integration are cleanly separated.

## Core Features

- **One-time faucet**: Each address can claim a single 1,000 mUSDT allocation (6 decimals).
- **Encrypted wallet balance**: mUSDT uses ERC7984 to keep balances confidential.
- **Encrypted staking**: Users stake encrypted amounts and receive encrypted stake balances.
- **Encrypted rewards**: Rewards accrue privately and can be claimed at any time.
- **Encrypted stake withdrawal**: Unstake returns funds to the encrypted wallet balance.
- **Public total staked**: The aggregate staked total is publicly decryptable for transparency.

## User Journey

1. Connect wallet in the frontend.
2. Claim the initial mUSDT allocation once.
3. View encrypted wallet and staked balances.
4. Decrypt balances to display clear values in the UI.
5. Stake an encrypted amount of mUSDT.
6. Let time pass; rewards accrue at 1% per day.
7. Claim interest at any time.
8. Unstake funds when desired.

## How It Works (Smart Contracts)

### MockUSDT (core contract)

- **Token standard**: ERC7984 confidential token with FHE types.
- **Faucet**: `claimTokens()` mints 1,000 mUSDT once per address.
- **Stake**: `stake(externalEuint64, proof)` transfers encrypted value into the contract and updates encrypted stake.
- **Unstake**: `unstake(externalEuint64, proof)` decreases stake if possible and returns encrypted funds.
- **Rewards**: `claimInterest()` mints accrued interest to the user in encrypted form.
- **Views**: `stakedBalanceOf(address)` and `pendingRewardsOf(address)` return encrypted values.
- **Totals**: `totalStaked()` returns an encrypted value that is marked publicly decryptable.

### FHECounter (reference contract)

`contracts/FHECounter.sol` is a minimal sample contract for FHE operations. It is kept for reference and testing
patterns but is not part of the VectorFi user flow.

## Interest Model

- **Rate**: 1% per day (100 bps).
- **Accrual**: Continuous per-second accrual based on `block.timestamp`.
- **Formula**: `pending = staked * elapsedSeconds * 100 / (86400 * 10000)`.
- **Claiming**: Rewards can be claimed any time; they are minted to the user as encrypted mUSDT.
- **Updates**: Rewards are synchronized on stake, unstake, and claim operations.

## Privacy Model

- Balances and staking amounts are stored as encrypted `euint64` values.
- Only the user and the contract are allowed to decrypt relevant values.
- Addresses and transaction metadata are still public as with any EVM chain.
- Aggregate total staked is explicitly made publicly decryptable for transparency.

## Tech Stack

- **Smart contracts**: Solidity 0.8.27, Hardhat, hardhat-deploy, TypeChain
- **FHE**: Zama FHEVM, `@fhevm/solidity`, `confidential-contracts-v91`
- **Frontend**: React + Vite, RainbowKit, wagmi
- **Read access**: viem
- **Write access**: ethers v6
- **Relayer**: `@zama-fhe/relayer-sdk`
- **Testing**: Mocha, Chai, hardhat network helpers

## Project Structure

```
contracts/              Smart contracts (MockUSDT, FHECounter)
deploy/                 Deployment scripts
deployments/            Deployment artifacts and ABI output
frontend/               React + Vite frontend
hardhat.config.ts       Hardhat config and networks
tasks/                  Hardhat CLI tasks
test/                   Contract test suite
```

## Configuration

The Hardhat project loads environment variables from `.env` in the repo root.

Required:

- `PRIVATE_KEY` - deployer private key (hex string, with or without 0x)
- `INFURA_API_KEY` - Infura project key for Sepolia (fallback is public RPC)

Optional:

- `ETHERSCAN_API_KEY` - for contract verification
- `REPORT_GAS` - enable gas reporter

Note: Deployment uses a private key only. Do not use a mnemonic.

## Local Development

### Prerequisites

- Node.js 20+
- npm 7+

### Install

```bash
npm install
```

### Compile and Test

```bash
npm run compile
npm run test
```

### Local Chain and Deploy

```bash
npm run chain
npm run deploy:localhost
```

## Sepolia Deployment

```bash
npm run deploy:sepolia
```

Deployment artifacts, including ABI, are written to `deployments/sepolia`.

## Hardhat Tasks

The project provides CLI tasks for end-to-end testing:

```bash
npx hardhat task:vectorfi:address --network sepolia
npx hardhat task:vectorfi:claim --network sepolia
npx hardhat task:vectorfi:balances --network sepolia
npx hardhat task:vectorfi:stake --amount 100 --network sepolia
npx hardhat task:vectorfi:unstake --amount 25 --network sepolia
npx hardhat task:vectorfi:claim-interest --network sepolia
```

## Frontend Development

The frontend lives in `frontend/` and connects to the deployed contract on Sepolia.

```bash
cd frontend
npm install
npm run dev
```

Frontend integration checklist:

- Use the ABI generated in `deployments/sepolia` and copy it into a TypeScript export.
- Update the contract address to the deployed MockUSDT address.
- Use viem for reads and ethers for writes.
- Do not use frontend environment variables.

## Limitations and Assumptions

- The faucet is a one-time claim per address.
- Interest is fixed at 1% per day; it does not compound automatically until claimed.
- Time-based rewards rely on block timestamps and are approximate by block time granularity.
- FHEVM confidentiality applies to amounts, not to user addresses or transaction metadata.
- `totalStaked()` is made publicly decryptable by design to support transparent TVL.

## Future Roadmap

- Multi-asset staking pools with distinct interest curves.
- Configurable reward schedules and admin-controlled rate updates.
- UI analytics for encrypted positions with opt-in disclosures.
- Streamed rewards and auto-compounding strategies.
- Security review and formal auditing of encrypted token flows.
- Integration with additional wallets and account abstraction.
- On-chain governance for interest policy changes.

## License

BSD-3-Clause-Clear
