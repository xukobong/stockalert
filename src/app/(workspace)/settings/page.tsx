import AppShell from "@/components/AppShell";
import SettingsView from "@/components/SettingsView";
import { loadWorkspace } from "@/lib/page";

export default async function Page() {
  const { ws } = await loadWorkspace();
  return (
    <AppShell ws={ws} crumb="Settings">
      <SettingsView />
    </AppShell>
  );
}
