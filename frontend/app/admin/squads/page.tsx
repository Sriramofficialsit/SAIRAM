import { AdminShell } from "@/components/AdminShell";
import AdminSquadsScreen from "@/components/screens/AdminSquadsScreen";

export default function Page() {
  return (
    <AdminShell crumb="Engagement / Squads safety">
      <AdminSquadsScreen />
    </AdminShell>
  );
}
