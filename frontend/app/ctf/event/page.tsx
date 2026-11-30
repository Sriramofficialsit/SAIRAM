import { Suspense } from "react";
import EventScreen from "@/components/arena/EventScreen";

// One CTF Arena event: /ctf/event?id=<event id>
export default function Page() {
  return (
    <Suspense fallback={null}>
      <EventScreen />
    </Suspense>
  );
}
