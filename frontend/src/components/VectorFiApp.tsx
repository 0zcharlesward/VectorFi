import { useMemo, useState } from 'react';
import { useAccount, useReadContract } from 'wagmi';
import { Contract, formatUnits, parseUnits } from 'ethers';
import { useEthersSigner } from '../hooks/useEthersSigner';
import { useZamaInstance } from '../hooks/useZamaInstance';
import { CONTRACT_ADDRESS, CONTRACT_ABI, MUSDT_DECIMALS } from '../config/contracts';
import '../styles/VectorFiApp.css';

type BalanceKey = 'wallet' | 'staked' | 'rewards' | 'total';

export function VectorFiApp() {
  const { address, isConnected } = useAccount();
  const signerPromise = useEthersSigner();
  const { instance, isLoading: zamaLoading, error: zamaError } = useZamaInstance();

  const [stakeAmount, setStakeAmount] = useState('');
  const [unstakeAmount, setUnstakeAmount] = useState('');
  const [decrypted, setDecrypted] = useState<Partial<Record<BalanceKey, string>>>({});
  const [decrypting, setDecrypting] = useState<Partial<Record<BalanceKey, boolean>>>({});
  const [actionLoading, setActionLoading] = useState({
    claim: false,
    stake: false,
    unstake: false,
    interest: false,
  });

  const contractConfigured = useMemo(() => !/^0x0+$/.test(CONTRACT_ADDRESS.replace(/^0x/, '')), []);
  const ready = isConnected && contractConfigured;

  const {
    data: hasClaimed,
    refetch: refetchClaimStatus,
  } = useReadContract({
    address: CONTRACT_ADDRESS as `0x${string}`,
    abi: CONTRACT_ABI,
    functionName: 'hasClaimed',
    args: address ? [address] : undefined,
    query: {
      enabled: ready && !!address,
    },
  });

  const {
    data: walletCipher,
    refetch: refetchWallet,
    isLoading: walletLoading,
  } = useReadContract({
    address: CONTRACT_ADDRESS as `0x${string}`,
    abi: CONTRACT_ABI,
    functionName: 'confidentialBalanceOf',
    args: address ? [address] : undefined,
    query: {
      enabled: ready && !!address,
    },
  });

  const {
    data: stakedCipher,
    refetch: refetchStaked,
    isLoading: stakedLoading,
  } = useReadContract({
    address: CONTRACT_ADDRESS as `0x${string}`,
    abi: CONTRACT_ABI,
    functionName: 'stakedBalanceOf',
    args: address ? [address] : undefined,
    query: {
      enabled: ready && !!address,
    },
  });

  const {
    data: rewardsCipher,
    refetch: refetchRewards,
    isLoading: rewardsLoading,
  } = useReadContract({
    address: CONTRACT_ADDRESS as `0x${string}`,
    abi: CONTRACT_ABI,
    functionName: 'pendingRewardsOf',
    args: address ? [address] : undefined,
    query: {
      enabled: ready && !!address,
    },
  });

  const {
    data: totalCipher,
    refetch: refetchTotal,
  } = useReadContract({
    address: CONTRACT_ADDRESS as `0x${string}`,
    abi: CONTRACT_ABI,
    functionName: 'totalStaked',
    query: {
      enabled: contractConfigured,
    },
  });

  const refreshAll = async () => {
    await Promise.all([
      refetchWallet?.(),
      refetchStaked?.(),
      refetchRewards?.(),
      refetchTotal?.(),
      refetchClaimStatus?.(),
    ]);
  };

  const parseAmount = (value: string) => {
    const trimmed = value.trim();
    if (!trimmed) {
      throw new Error('Enter an amount');
    }
    const parsed = parseUnits(trimmed, MUSDT_DECIMALS);
    if (parsed <= 0) {
      throw new Error('Amount must be greater than zero');
    }
    return parsed;
  };

  const ensureSigner = async () => {
    const resolvedSigner = await signerPromise;
    if (!resolvedSigner) {
      throw new Error('Wallet not connected');
    }
    return resolvedSigner;
  };

  const encryptAmount = async (value: bigint) => {
    if (!instance || !address) {
      throw new Error('Encryption service unavailable');
    }
    const buffer = instance.createEncryptedInput(CONTRACT_ADDRESS, address);
    buffer.add64(value);
    return buffer.encrypt();
  };

  const claimTokens = async () => {
    try {
      setActionLoading((prev) => ({ ...prev, claim: true }));
      const signer = await ensureSigner();
      const contract = new Contract(CONTRACT_ADDRESS, CONTRACT_ABI, signer);
      const tx = await contract.claimTokens();
      await tx.wait();
      await refreshAll();
    } catch (error) {
      console.error('Claim failed', error);
      alert('Claim failed. Please try again.');
    } finally {
      setActionLoading((prev) => ({ ...prev, claim: false }));
    }
  };

  const stake = async () => {
    try {
      const parsed = parseAmount(stakeAmount);
      setActionLoading((prev) => ({ ...prev, stake: true }));
      const signer = await ensureSigner();
      const encryptedInput = await encryptAmount(parsed);
      const contract = new Contract(CONTRACT_ADDRESS, CONTRACT_ABI, signer);
      const tx = await contract.stake(encryptedInput.handles[0], encryptedInput.inputProof);
      await tx.wait();
      setStakeAmount('');
      await refreshAll();
    } catch (error) {
      console.error('Stake failed', error);
      alert(error instanceof Error ? error.message : 'Stake failed.');
    } finally {
      setActionLoading((prev) => ({ ...prev, stake: false }));
    }
  };

  const unstake = async () => {
    try {
      const parsed = parseAmount(unstakeAmount);
      setActionLoading((prev) => ({ ...prev, unstake: true }));
      const signer = await ensureSigner();
      const encryptedInput = await encryptAmount(parsed);
      const contract = new Contract(CONTRACT_ADDRESS, CONTRACT_ABI, signer);
      const tx = await contract.unstake(encryptedInput.handles[0], encryptedInput.inputProof);
      await tx.wait();
      setUnstakeAmount('');
      await refreshAll();
    } catch (error) {
      console.error('Unstake failed', error);
      alert(error instanceof Error ? error.message : 'Unstake failed.');
    } finally {
      setActionLoading((prev) => ({ ...prev, unstake: false }));
    }
  };

  const claimYield = async () => {
    try {
      setActionLoading((prev) => ({ ...prev, interest: true }));
      const signer = await ensureSigner();
      const contract = new Contract(CONTRACT_ADDRESS, CONTRACT_ABI, signer);
      const tx = await contract.claimInterest();
      await tx.wait();
      await refreshAll();
    } catch (error) {
      console.error('Claim interest failed', error);
      alert('Failed to claim interest. Please try again.');
    } finally {
      setActionLoading((prev) => ({ ...prev, interest: false }));
    }
  };

  const decryptValue = async (key: BalanceKey, cipher?: string) => {
    if (!cipher || !address || !instance) {
      alert('Nothing to decrypt yet');
      return;
    }

    setDecrypting((prev) => ({ ...prev, [key]: true }));

    try {
      const keypair = instance.generateKeypair();
      const handleContractPairs = [
        {
          handle: cipher,
          contractAddress: CONTRACT_ADDRESS,
        },
      ];

      const startTimeStamp = Math.floor(Date.now() / 1000).toString();
      const durationDays = '10';
      const contractAddresses = [CONTRACT_ADDRESS];
      const eip712 = instance.createEIP712(keypair.publicKey, contractAddresses, startTimeStamp, durationDays);
      const signer = await ensureSigner();

      const signature = await signer.signTypedData(
        eip712.domain,
        {
          UserDecryptRequestVerification: eip712.types.UserDecryptRequestVerification,
        },
        eip712.message,
      );

      const result = await instance.userDecrypt(
        handleContractPairs,
        keypair.privateKey,
        keypair.publicKey,
        signature.replace('0x', ''),
        contractAddresses,
        address,
        startTimeStamp,
        durationDays,
      );

      const rawValue = result[cipher] ?? '0';
      const formatted = formatUnits(BigInt(rawValue), MUSDT_DECIMALS);
      setDecrypted((prev) => ({ ...prev, [key]: formatted }));
    } catch (error) {
      console.error('Decrypt failed', error);
      alert('Failed to decrypt value. Please try again.');
    } finally {
      setDecrypting((prev) => ({ ...prev, [key]: false }));
    }
  };

  const actionDisabled = zamaLoading || !ready;
  const pendingConfig = !contractConfigured;

  const renderBalanceCard = (
    title: string,
    key: BalanceKey,
    cipher?: string,
    isLoading?: boolean,
    hint?: string,
  ) => {
    const displayCipher = cipher
      ? `${(cipher as string).slice(0, 10)}...${(cipher as string).slice(-6)}`
      : 'Encrypted value';
    const decryptedValue = decrypted[key];

    return (
      <div className="balance-card">
        <div className="balance-card__header">
          <div>
            <p className="label">{title}</p>
            {hint && <p className="hint">{hint}</p>}
          </div>
          <span className="cipher">{isLoading ? 'Loading...' : displayCipher}</span>
        </div>
        <div className="balance-card__content">
          <p className="value">{decryptedValue ? `${decryptedValue} mUSDT` : 'Tap decrypt to view'}</p>
          <button
            className="ghost-button"
            disabled={!cipher || decrypting[key] || actionDisabled}
            onClick={() => decryptValue(key, cipher as string | undefined)}
          >
            {decrypting[key] ? 'Decrypting...' : 'Decrypt'}
          </button>
        </div>
      </div>
    );
  };

  return (
    <div className="vectorfi-app">
      <div className="banner">
        <div>
          <p className="eyebrow">VectorFi mUSDT vault</p>
          <h1 className="headline">Stake confidentially, earn transparently</h1>
          <p className="subhead">
            Claim your private mUSDT balance, stake with encrypted amounts, and withdraw 1% daily interest whenever you
            want.
          </p>
        </div>
        <div className="badge">Private FHE staking</div>
      </div>

      {pendingConfig && (
        <div className="warning">
          Contract address is not configured. Deploy to Sepolia and update `deployments/sepolia/MockUSDT.json` to enable
          on-chain actions.
        </div>
      )}

      {zamaError && <div className="warning">Encryption service error: {zamaError}</div>}

      <div className="grid two-col">
        <div className="card">
          <div className="card__header">
            <div>
              <p className="label">Claim</p>
              <h2 className="card__title">Initial mUSDT drop</h2>
            </div>
            <span className={`pill ${hasClaimed ? 'pill--muted' : 'pill--accent'}`}>
              {hasClaimed ? 'Claimed' : 'Ready'}
            </span>
          </div>
          <p className="card__copy">
            Every wallet can mint a one-time batch of mUSDT for staking. Balances remain encrypted on-chain.
          </p>
          <button
            className="primary-button"
            onClick={claimTokens}
            disabled={actionDisabled || !!hasClaimed || actionLoading.claim}
          >
            {actionLoading.claim ? 'Claiming...' : 'Claim mUSDT'}
          </button>
        </div>

        <div className="card">
          <div className="card__header">
            <div>
              <p className="label">Yield</p>
              <h2 className="card__title">1% daily interest</h2>
            </div>
            <span className="pill pill--accent">Auto accrual</span>
          </div>
          <p className="card__copy">Rewards stay encrypted until you decrypt or withdraw them to your wallet.</p>
          <button
            className="secondary-button"
            onClick={claimYield}
            disabled={actionDisabled || actionLoading.interest}
          >
            {actionLoading.interest ? 'Claiming...' : 'Claim interest'}
          </button>
        </div>
      </div>

      <div className="grid three-col">
        {renderBalanceCard('Wallet balance', 'wallet', walletCipher as string | undefined, walletLoading)}
        {renderBalanceCard('Staked balance', 'staked', stakedCipher as string | undefined, stakedLoading)}
        {renderBalanceCard(
          'Pending interest',
          'rewards',
          rewardsCipher as string | undefined,
          rewardsLoading,
          'Accrued at 1% per day',
        )}
      </div>

      <div className="card wide">
        <div className="card__header">
          <div>
            <p className="label">Stake</p>
            <h2 className="card__title">Move mUSDT into the vault</h2>
          </div>
          <span className="pill pill--muted">Encrypted transfer</span>
        </div>
        <div className="action-row">
          <div className="input-group">
            <label>Stake amount</label>
            <input
              value={stakeAmount}
              onChange={(e) => setStakeAmount(e.target.value)}
              placeholder="0.0"
              type="number"
              min="0"
            />
          </div>
          <button className="primary-button" onClick={stake} disabled={actionDisabled || actionLoading.stake}>
            {actionLoading.stake ? 'Staking...' : 'Stake mUSDT'}
          </button>
        </div>
        <div className="action-row">
          <div className="input-group">
            <label>Unstake amount</label>
            <input
              value={unstakeAmount}
              onChange={(e) => setUnstakeAmount(e.target.value)}
              placeholder="0.0"
              type="number"
              min="0"
            />
          </div>
          <button className="secondary-button" onClick={unstake} disabled={actionDisabled || actionLoading.unstake}>
            {actionLoading.unstake ? 'Unstaking...' : 'Unstake mUSDT'}
          </button>
        </div>
      </div>

      <div className="grid two-col">
        {renderBalanceCard('Total staked in vault', 'total', totalCipher as string | undefined, false, 'All users')}
        <div className="card">
          <div className="card__header">
            <div>
              <p className="label">Status</p>
              <h2 className="card__title">Connection</h2>
            </div>
            <span className={`pill ${ready ? 'pill--accent' : 'pill--muted'}`}>{ready ? 'Ready' : 'Not connected'}</span>
          </div>
          <ul className="status-list">
            <li>Wallet: {isConnected ? 'Connected' : 'Disconnected'}</li>
            <li>Contract: {contractConfigured ? CONTRACT_ADDRESS : 'Not configured'}</li>
            <li>Relayer: {zamaLoading ? 'Loading' : instance ? 'Ready' : 'Unavailable'}</li>
          </ul>
        </div>
      </div>
    </div>
  );
}
