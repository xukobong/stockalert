import AppShell from "@/components/AppShell";
import AlertsView from "@/components/AlertsView";
import { loadWorkspace } from "@/lib/page";

export default async function Page() {
  const { ws } = await loadWorkspace();
  return (
    <AppShell ws={ws} crumb="Stock alerts">
      <AlertsView />
    </AppShell>
  );
}
