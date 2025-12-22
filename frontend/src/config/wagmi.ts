import { getDefaultConfig } from '@rainbow-me/rainbowkit';
import { sepolia } from 'wagmi/chains';

export const config = getDefaultConfig({
  appName: 'VectorFi',
  projectId: '4c8b0c6d2a6e5d3c4b2a63b747e1e2c4',
  chains: [sepolia],
  ssr: false,
});
