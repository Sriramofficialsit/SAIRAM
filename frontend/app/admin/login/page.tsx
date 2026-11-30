import { Suspense } from "react";
import AdminLoginScreen from "@/components/admin/AdminLoginScreen";

// Admin sign-in: /admin/login?next=/admin/ctf
export default function Page() {
  return (
    <Suspense fallback={null}>
      <AdminLoginScreen />
    </Suspense>
  );
}
