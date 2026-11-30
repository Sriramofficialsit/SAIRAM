import { Suspense } from "react";
import { AppShell } from "@/components/AppShell";
import ProfileScreen from "@/components/profile/ProfileScreen";

// Public profiles: /profile?n=<nickname>, or /profile for your own.
// A query string, not /profile/<nickname>: the site is a static export.
export default function Page() {
  return (
    <AppShell>
      <Suspense fallback={null}>
        <ProfileScreen />
      </Suspense>
    </AppShell>
  );
}
