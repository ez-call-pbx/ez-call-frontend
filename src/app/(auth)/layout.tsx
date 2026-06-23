import { AdminAuthProvider } from "@/contexts/admin-auth-context";

export default function AuthLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return <AdminAuthProvider>{children}</AdminAuthProvider>;
}
