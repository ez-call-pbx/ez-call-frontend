import { AgentAuthProvider } from "@/contexts/agent-auth-context";

export default function OperadorAuthLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return <AgentAuthProvider>{children}</AgentAuthProvider>;
}
