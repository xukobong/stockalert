import AppShell from "@/components/AppShell";
import ReportsView from "@/components/ReportsView";
import { loadWorkspace } from "@/lib/page";

export default async function Page() {
  const { ws } = await loadWorkspace();
  return (
    <AppShell ws={ws} crumb="Reports">
      <ReportsView />
    </AppShell>
  );
}
