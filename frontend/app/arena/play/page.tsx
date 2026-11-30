import { Suspense } from "react";
import ArenaPlayScreen from "@/components/arena/ArenaPlayScreen";

// Every CTF Arena challenge: /arena/play?c=nexacorp-passive
export default function Page() {
  return (
    <Suspense fallback={null}>
      <ArenaPlayScreen />
    </Suspense>
  );
}
