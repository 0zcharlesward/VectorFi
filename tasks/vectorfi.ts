import { FhevmType } from "@fhevm/hardhat-plugin";
import { task } from "hardhat/config";
import type { TaskArguments } from "hardhat/types";

const CONTRACT_NAME = "MockUSDT";

task("task:vectorfi:address", "Prints the MockUSDT address").setAction(async function (
  _taskArguments: TaskArguments,
  hre,
) {
  const { deployments } = hre;
  const mockUSDT = await deployments.get(CONTRACT_NAME);
  console.log(`${CONTRACT_NAME} address is ${mockUSDT.address}`);
});

task("task:vectorfi:claim", "Claims the initial mUSDT allocation").setAction(async function (
  _taskArguments: TaskArguments,
  hre,
) {
  const { ethers, deployments } = hre;
  const { address } = await deployments.get(CONTRACT_NAME);
  const signer = (await ethers.getSigners())[0];
  const contract = await ethers.getContractAt(CONTRACT_NAME, address);

  const tx = await contract.connect(signer).claimTokens();
  console.log(`Wait for tx:${tx.hash}...`);
  await tx.wait();
  console.log("Claim complete");
});

task("task:vectorfi:balances", "Decrypt wallet, staked and reward balances").setAction(async function (
  _taskArguments: TaskArguments,
  hre,
) {
  const { ethers, deployments, fhevm } = hre;

  await fhevm.initializeCLIApi();

  const { address } = await deployments.get(CONTRACT_NAME);
  const signer = (await ethers.getSigners())[0];
  const contract = await ethers.getContractAt(CONTRACT_NAME, address);

  const encryptedWallet = await contract.confidentialBalanceOf(signer.address);
  const encryptedStake = await contract.stakedBalanceOf(signer.address);
  const encryptedRewards = await contract.pendingRewardsOf(signer.address);

  const clearWallet = await fhevm.userDecryptEuint(FhevmType.euint64, encryptedWallet, address, signer);
  const clearStake = await fhevm.userDecryptEuint(FhevmType.euint64, encryptedStake, address, signer);
  const clearRewards = await fhevm.userDecryptEuint(FhevmType.euint64, encryptedRewards, address, signer);

  console.log(`Wallet balance : ${clearWallet}`);
  console.log(`Staked balance : ${clearStake}`);
  console.log(`Accrued rewards: ${clearRewards}`);
});

task("task:vectorfi:stake", "Stake mUSDT into the vault")
  .addParam("amount", "Amount of mUSDT to stake (e.g. 100.5)")
  .setAction(async function (taskArguments: TaskArguments, hre) {
    const { ethers, deployments, fhevm } = hre;
    await fhevm.initializeCLIApi();

    const { address } = await deployments.get(CONTRACT_NAME);
    const signer = (await ethers.getSigners())[0];
    const contract = await ethers.getContractAt(CONTRACT_NAME, address);
    const value = ethers.parseUnits(taskArguments.amount, 6);

    const encryptedInput = await fhevm.createEncryptedInput(address, signer.address).add64(value).encrypt();

    const tx = await contract.connect(signer).stake(encryptedInput.handles[0], encryptedInput.inputProof);
    console.log(`Wait for tx:${tx.hash}...`);
    await tx.wait();
    console.log(`Staked ${taskArguments.amount} mUSDT`);
  });

task("task:vectorfi:unstake", "Withdraw staked mUSDT")
  .addParam("amount", "Amount of mUSDT to unstake (e.g. 25)")
  .setAction(async function (taskArguments: TaskArguments, hre) {
    const { ethers, deployments, fhevm } = hre;
    await fhevm.initializeCLIApi();

    const { address } = await deployments.get(CONTRACT_NAME);
    const signer = (await ethers.getSigners())[0];
    const contract = await ethers.getContractAt(CONTRACT_NAME, address);
    const value = ethers.parseUnits(taskArguments.amount, 6);

    const encryptedInput = await fhevm.createEncryptedInput(address, signer.address).add64(value).encrypt();

    const tx = await contract.connect(signer).unstake(encryptedInput.handles[0], encryptedInput.inputProof);
    console.log(`Wait for tx:${tx.hash}...`);
    await tx.wait();
    console.log(`Unstaked ${taskArguments.amount} mUSDT`);
  });

task("task:vectorfi:claim-interest", "Claims available interest payouts").setAction(async function (
  _taskArguments: TaskArguments,
  hre,
) {
  const { ethers, deployments } = hre;
  const { address } = await deployments.get(CONTRACT_NAME);
  const signer = (await ethers.getSigners())[0];
  const contract = await ethers.getContractAt(CONTRACT_NAME, address);

  const tx = await contract.connect(signer).claimInterest();
  console.log(`Wait for tx:${tx.hash}...`);
  await tx.wait();
  console.log("Interest claimed");
});
