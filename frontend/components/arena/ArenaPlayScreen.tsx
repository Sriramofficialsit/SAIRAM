"use client";

import { Suspense } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { CHALLENGE_SCREENS } from "./registry";
import { GenericChallenge } from "./GenericChallenge";
import { setChallengeEvent } from "./ChallengeFrame";

/**
 * /arena/play?c=<slug>[&event=<id>]: the challenge's own screen if it has
 * one, else the generic one; in the Cyber Range, or inside a CTF Arena event.
 * Full screen (no app sidebar): ChallengeFrame draws the whole workspace.
 */
export default function ArenaPlayScreen() {
  const params = useSearchParams();
  const slug = params.get("c") || "";
  const eventId = params.get("event") || null;
  const Screen = CHALLENGE_SCREENS[slug];

  // Before the challenge renders, so all its API calls use this scope
  setChallengeEvent(eventId);
  // A new key per scope remounts the challenge, so nothing carries over
  const key = `${slug}:${eventId || "range"}`;

  if (!slug) {
    return (
      <div className="card" style={{ padding: 16, margin: 24, fontSize: 13 }}>
        No challenge selected. <Link href="/range" style={{ color: "#6d28d9", fontWeight: 600 }}>Open the Cyber Range</Link>
      </div>
    );
  }

  return Screen ? (
    <Suspense fallback={null}>
      <Screen key={key} />
    </Suspense>
  ) : (
    <GenericChallenge key={key} slug={slug} />
  );
}
