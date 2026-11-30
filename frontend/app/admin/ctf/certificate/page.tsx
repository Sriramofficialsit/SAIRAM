import { Suspense } from "react";
import { AdminShell } from "@/components/AdminShell";
import AdminCertificateTemplateScreen from "@/components/screens/AdminCertificateTemplateScreen";

// An event's certificate design: /admin/ctf/certificate?id=<event id>
// (a query parameter, not a path segment: the site is a static export)
export default function Page() {
  return (
    <AdminShell crumb="CTF Events / Certificate design">
      <Suspense fallback={null}>
        <AdminCertificateTemplateScreen />
      </Suspense>
    </AdminShell>
  );
}
