import './globals.css';

export const metadata = {
  title: 'Agent CFO — Stock-Backed Working Capital',
  description: 'An AI agent that earns USDC, holds NVDAc as treasury, and borrows against it to pay for compute. Base Stocks Maxxing, Track 2.',
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
