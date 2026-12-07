import { TreasuryProvider } from "../../components/workspace/treasury-provider";
import WorkspaceShell from "../../components/workspace/workspace-shell";
export default function WorkspaceLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <TreasuryProvider>
      <WorkspaceShell>{children}</WorkspaceShell>
    </TreasuryProvider>
  );
}
