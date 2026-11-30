"use client";

import { useEffect } from "react";

// Group chat moved to /squads. Invite links already shared point here
// (/community/chat?invite=...), so keep the query string when redirecting.
// On Netlify, netlify.toml redirects before this page even loads.
export default function Page() {
  useEffect(() => {
    window.location.replace(`/squads${window.location.search}${window.location.hash}`);
  }, []);
  return null;
}
