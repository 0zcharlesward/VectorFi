import { ConnectButton } from '@rainbow-me/rainbowkit';
import '../styles/Header.css';

export function Header() {
  return (
    <header className="header">
      <div className="header-container">
        <div className="header-left">
          <div className="logo-mark">VF</div>
          <div>
            <p className="brand">VectorFi</p>
            <p className="tagline">Confidential mUSDT staking</p>
          </div>
        </div>
        <ConnectButton />
      </div>
    </header>
  );
}
