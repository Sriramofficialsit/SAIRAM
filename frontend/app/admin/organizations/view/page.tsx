import { Suspense } from "react";
import { AdminShell } from "@/components/AdminShell";
import AdminOrganizationScreen from "@/components/screens/AdminOrganizationScreen";

// One organization: /admin/organizations/view?id=<organization id>
// (a query parameter, not a path segment: the site is a static export)
export default function Page() {
  return (
    <AdminShell crumb="Organizations / Details">
      <Suspense fallback={null}>
        <AdminOrganizationScreen />
      </Suspense>
    </AdminShell>
  );
}
