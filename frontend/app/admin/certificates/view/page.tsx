import { Suspense } from "react";
import { AdminShell } from "@/components/AdminShell";
import AdminCertificateScreen from "@/components/screens/AdminCertificateScreen";

// One certificate: /admin/certificates/view?serial=<serial>
// (a query parameter, not a path segment: the site is a static export)
export default function Page() {
  return (
    <AdminShell crumb="Certificates / Details">
      <Suspense fallback={null}>
        <AdminCertificateScreen />
      </Suspense>
    </AdminShell>
  );
}
