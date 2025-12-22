// SPDX-License-Identifier: BSD-3-Clause-Clear
pragma solidity ^0.8.27;

import {ERC7984} from "confidential-contracts-v91/contracts/token/ERC7984/ERC7984.sol";
import {FHESafeMath} from "confidential-contracts-v91/contracts/utils/FHESafeMath.sol";
import {ZamaEthereumConfig} from "@fhevm/solidity/config/ZamaConfig.sol";
import {FHE, ebool, euint64, externalEuint64} from "@fhevm/solidity/lib/FHE.sol";

contract MockUSDT is ERC7984, ZamaEthereumConfig {
    uint64 private constant CLAIM_AMOUNT = 1_000_000_000; // 1,000 mUSDT with 6 decimals
    uint64 private constant DAILY_RATE_BPS = 100; // 1% daily yield
    uint64 private constant BPS_DENOMINATOR = 10_000;
    uint64 private constant SECONDS_PER_DAY = 86_400;

    mapping(address => euint64) private _stakedBalances;
    mapping(address => euint64) private _accruedRewards;
    mapping(address => uint64) private _lastUpdate;
    mapping(address => bool) public hasClaimed;
    euint64 private _totalStaked;

    event TokensClaimed(address indexed user, euint64 encryptedAmount);
    event Staked(address indexed user, euint64 encryptedAmount);
    event Unstaked(address indexed user, euint64 encryptedAmount);
    event InterestClaimed(address indexed user, euint64 encryptedAmount);

    constructor() ERC7984("mUSDT", "mUSDT", "") {
        euint64 zero = FHE.asEuint64(0);
        _totalStaked = FHE.makePubliclyDecryptable(FHE.allowThis(zero));
    }

    function claimTokens() external returns (euint64) {
        require(!hasClaimed[msg.sender], "Tokens already claimed");

        _ensureInitialized(msg.sender);

        euint64 mintAmount = FHE.asEuint64(CLAIM_AMOUNT);
        euint64 minted = _mint(msg.sender, mintAmount);
        hasClaimed[msg.sender] = true;
        _lastUpdate[msg.sender] = uint64(block.timestamp);

        emit TokensClaimed(msg.sender, minted);
        return minted;
    }

    function stake(externalEuint64 encryptedAmount, bytes calldata proof) external returns (euint64) {
        _ensureInitialized(msg.sender);
        _syncRewards(msg.sender);

        euint64 amount = FHE.fromExternal(encryptedAmount, proof);
        euint64 transferred = _transfer(msg.sender, address(this), amount);

        (, euint64 newStake) = FHESafeMath.tryIncrease(_stakedBalances[msg.sender], transferred);
        _storeStake(msg.sender, newStake);

        (, euint64 newTotal) = FHESafeMath.tryIncrease(_totalStaked, transferred);
        _totalStaked = FHE.makePubliclyDecryptable(FHE.allowThis(newTotal));

        _lastUpdate[msg.sender] = uint64(block.timestamp);

        emit Staked(msg.sender, transferred);
        return transferred;
    }

    function unstake(externalEuint64 encryptedAmount, bytes calldata proof) external returns (euint64) {
        _ensureInitialized(msg.sender);
        _syncRewards(msg.sender);

        euint64 amount = FHE.fromExternal(encryptedAmount, proof);

        ebool success;
        euint64 updatedStake;
        (success, updatedStake) = FHESafeMath.tryDecrease(_stakedBalances[msg.sender], amount);

        euint64 withdrawable = FHE.select(success, amount, FHE.asEuint64(0));
        _storeStake(msg.sender, updatedStake);

        (, euint64 newTotal) = FHESafeMath.tryDecrease(_totalStaked, withdrawable);
        _totalStaked = FHE.makePubliclyDecryptable(FHE.allowThis(newTotal));

        if (FHE.isInitialized(confidentialBalanceOf(address(this)))) {
            _transfer(address(this), msg.sender, withdrawable);
        }

        _lastUpdate[msg.sender] = uint64(block.timestamp);

        emit Unstaked(msg.sender, withdrawable);
        return withdrawable;
    }

    function claimInterest() external returns (euint64) {
        _ensureInitialized(msg.sender);
        _syncRewards(msg.sender);

        euint64 rewards = _accruedRewards[msg.sender];
        _storeRewards(msg.sender, FHE.asEuint64(0));

        euint64 minted = _mint(msg.sender, rewards);

        _lastUpdate[msg.sender] = uint64(block.timestamp);

        emit InterestClaimed(msg.sender, minted);
        return minted;
    }

    function stakedBalanceOf(address user) external view returns (euint64) {
        return _stakedBalances[user];
    }

    function pendingRewardsOf(address user) external view returns (euint64) {
        return _accruedRewards[user];
    }

    function totalStaked() external view returns (euint64) {
        return _totalStaked;
    }

    function _syncRewards(address user) internal returns (euint64) {
        euint64 stakedAmount = _stakedBalances[user];
        if (!FHE.isInitialized(stakedAmount)) {
            _lastUpdate[user] = uint64(block.timestamp);
            return FHE.asEuint64(0);
        }

        uint64 lastUpdate = _lastUpdate[user];
        if (lastUpdate == 0) {
            _lastUpdate[user] = uint64(block.timestamp);
            return FHE.asEuint64(0);
        }

        uint256 elapsed = block.timestamp - lastUpdate;
        if (elapsed == 0) {
            return FHE.asEuint64(0);
        }

        uint256 rateFactor = elapsed * DAILY_RATE_BPS;
        if (rateFactor > type(uint64).max) {
            rateFactor = type(uint64).max;
        }

        euint64 pending = FHE.div(
            FHE.mul(stakedAmount, FHE.asEuint64(uint64(rateFactor))),
            SECONDS_PER_DAY * BPS_DENOMINATOR
        );

        (, euint64 updatedRewards) = FHESafeMath.tryIncrease(_accruedRewards[user], pending);
        _storeRewards(user, updatedRewards);

        _lastUpdate[user] = uint64(block.timestamp);
        return pending;
    }

    function _ensureInitialized(address user) internal {
        if (!FHE.isInitialized(_stakedBalances[user])) {
            _storeStake(user, FHE.asEuint64(0));
        }
        if (!FHE.isInitialized(_accruedRewards[user])) {
            _storeRewards(user, FHE.asEuint64(0));
        }
    }

    function _storeStake(address user, euint64 value) internal {
        FHE.allowThis(value);
        FHE.allow(value, user);
        _stakedBalances[user] = value;
    }

    function _storeRewards(address user, euint64 value) internal {
        FHE.allowThis(value);
        FHE.allow(value, user);
        _accruedRewards[user] = value;
    }
}
