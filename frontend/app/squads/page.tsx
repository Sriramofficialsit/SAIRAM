import { AppShell } from "@/components/AppShell";
import ChatScreen from "@/components/screens/ChatScreen";

// Squads: group chat (groups, channels, DMs). Formerly /community/chat,
// which now redirects here.
export default function Page() {
  return (
    <AppShell>
      <ChatScreen />
    </AppShell>
  );
}
