import { AuthShell } from "@/components/layout/auth-shell";

/**
 * The Super Admin login sits outside the (auth) group so it stays a truly
 * separate entry point, but it shares the same centred public shell.
 */
export default function AdminLoginLayout({ children }: { children: React.ReactNode }) {
  return <AuthShell>{children}</AuthShell>;
}
