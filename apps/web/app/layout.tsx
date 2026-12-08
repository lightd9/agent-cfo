import './motion.css';
import './globals.css';

export const metadata = {
  title: 'Agent CFO — Earn-to-Own Treasury',
  description: 'An earnings-led agent treasury with x402 test-USDC revenue, reserve earmarks, and policy-controlled B20 test-stock allocations on Base Sepolia.',
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
