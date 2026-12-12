import AppShell from "@/components/AppShell";
import Dashboard from "@/components/Dashboard";
import { loadWorkspace } from "@/lib/page";

export default async function Page() {
  const { ws } = await loadWorkspace();
  return (
    <AppShell ws={ws} crumb="Overview">
      <Dashboard />
    </AppShell>
  );
}
