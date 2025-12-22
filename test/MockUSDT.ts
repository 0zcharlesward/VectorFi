import { HardhatEthersSigner } from "@nomicfoundation/hardhat-ethers/signers";
import { expect } from "chai";
import { ethers, fhevm } from "hardhat";
import { FhevmType } from "@fhevm/hardhat-plugin";
import { MockUSDT, MockUSDT__factory } from "../types";

type Signers = {
  deployer: HardhatEthersSigner;
  alice: HardhatEthersSigner;
  bob: HardhatEthersSigner;
};

const DECIMALS = 6n;
const CLAIM_AMOUNT = 1_000n * 10n ** DECIMALS;

describe("MockUSDT", function () {
  let signers: Signers;
  let mockUSDT: MockUSDT;
  let mockUSDTAddress: string;

  before(async function () {
    const ethSigners: HardhatEthersSigner[] = await ethers.getSigners();
    signers = { deployer: ethSigners[0], alice: ethSigners[1], bob: ethSigners[2] };
  });

  beforeEach(async function () {
    if (!fhevm.isMock) {
      console.warn(`This hardhat test suite cannot run on Sepolia Testnet`);
      this.skip();
    }

    const factory = (await ethers.getContractFactory("MockUSDT")) as MockUSDT__factory;
    mockUSDT = (await factory.deploy()) as MockUSDT;
    mockUSDTAddress = await mockUSDT.getAddress();
  });

  async function encryptAmount(value: bigint, user: HardhatEthersSigner) {
    return fhevm.createEncryptedInput(mockUSDTAddress, user.address).add64(value).encrypt();
  }

  async function decryptValue(value: string, user: HardhatEthersSigner) {
    return fhevm.userDecryptEuint(FhevmType.euint64, value, mockUSDTAddress, user);
  }

  it("allows a single claim per user", async function () {
    await mockUSDT.connect(signers.alice).claimTokens();

    const encryptedBalance = await mockUSDT.confidentialBalanceOf(signers.alice.address);
    const clearBalance = await decryptValue(encryptedBalance, signers.alice);

    expect(clearBalance).to.eq(CLAIM_AMOUNT);
    await expect(mockUSDT.connect(signers.alice).claimTokens()).to.be.revertedWith("Tokens already claimed");
  });

  it("stakes tokens and updates encrypted balances", async function () {
    await mockUSDT.connect(signers.alice).claimTokens();

    const stakeValue = 250n * 10n ** DECIMALS;
    const encryptedInput = await encryptAmount(stakeValue, signers.alice);
    await mockUSDT.connect(signers.alice).stake(encryptedInput.handles[0], encryptedInput.inputProof);

    const walletBalance = await decryptValue(
      await mockUSDT.confidentialBalanceOf(signers.alice.address),
      signers.alice,
    );
    const stakedBalance = await decryptValue(await mockUSDT.stakedBalanceOf(signers.alice.address), signers.alice);

    expect(stakedBalance).to.eq(stakeValue);
    expect(walletBalance).to.eq(CLAIM_AMOUNT - stakeValue);
  });

  it("unstakes funds back to the wallet", async function () {
    await mockUSDT.connect(signers.alice).claimTokens();

    const stakeValue = 200n * 10n ** DECIMALS;
    let encryptedInput = await encryptAmount(stakeValue, signers.alice);
    await mockUSDT.connect(signers.alice).stake(encryptedInput.handles[0], encryptedInput.inputProof);

    encryptedInput = await encryptAmount(stakeValue, signers.alice);
    await mockUSDT.connect(signers.alice).unstake(encryptedInput.handles[0], encryptedInput.inputProof);

    const walletBalance = await decryptValue(
      await mockUSDT.confidentialBalanceOf(signers.alice.address),
      signers.alice,
    );
    const stakedBalance = await decryptValue(await mockUSDT.stakedBalanceOf(signers.alice.address), signers.alice);

    expect(stakedBalance).to.eq(0n);
    expect(walletBalance).to.eq(CLAIM_AMOUNT);
  });

  it("accrues and pays out daily interest", async function () {
    await mockUSDT.connect(signers.alice).claimTokens();

    const stakeValue = 500n * 10n ** DECIMALS;
    const encryptedInput = await encryptAmount(stakeValue, signers.alice);
    await mockUSDT.connect(signers.alice).stake(encryptedInput.handles[0], encryptedInput.inputProof);

    await ethers.provider.send("evm_increaseTime", [2 * 24 * 60 * 60]);
    await ethers.provider.send("evm_mine", []);

    const expectedInterest = stakeValue / 50n; // 2 days at 1% per day

    await mockUSDT.connect(signers.alice).claimInterest();

    const walletBalance = await decryptValue(
      await mockUSDT.confidentialBalanceOf(signers.alice.address),
      signers.alice,
    );
    const stakedBalance = await decryptValue(await mockUSDT.stakedBalanceOf(signers.alice.address), signers.alice);
    const pendingRewards = await decryptValue(await mockUSDT.pendingRewardsOf(signers.alice.address), signers.alice);

    expect(stakedBalance).to.eq(stakeValue);
    expect(pendingRewards).to.eq(0n);
    expect(walletBalance).to.be.gte(CLAIM_AMOUNT - stakeValue + expectedInterest);
  });
});
