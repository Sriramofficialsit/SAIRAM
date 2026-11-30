import { lazy, type ComponentType } from "react";

// Challenges with their own UI (a simulated target's tools). Every other
// challenge is played with GenericChallenge: description, downloads, hints,
// flag box. Key = the challenge's slug (backend/ctf/challenges/<slug>/).
// Add your line; don't reorder others'.
export const CHALLENGE_SCREENS: Record<string, ComponentType> = {
  "nexacorp-passive": lazy(() => import("./nexacorp/NexacorpPassiveLab")),
  "nexacorp-active": lazy(() => import("./nexacorp/NexacorpActiveLab")),
  "robots-know-best": lazy(() => import("./browser/RobotsKnowBestLab")),
  // Terminal challenges (backend/ctf/terminal): one line each
  "first-steps": lazy(() => import("./terminal/TerminalLab").then((m) => m.terminalScreen("first-steps", "Training server"))),
  "now-you-see-me": lazy(() => import("./terminal/TerminalLab").then((m) => m.terminalScreen("now-you-see-me", "Training server"))),
  "lost-and-found": lazy(() => import("./terminal/TerminalLab").then((m) => m.terminalScreen("lost-and-found", "Training server"))),
  "needle-in-a-haystack": lazy(() => import("./terminal/TerminalLab").then((m) => m.terminalScreen("needle-in-a-haystack", "Web server"))),
  "root-by-guesswork": lazy(() => import("./terminal/TerminalLab").then((m) => m.terminalScreen("root-by-guesswork", "Company server"))),
  "history-repeats": lazy(() => import("./terminal/TerminalLab").then((m) => m.terminalScreen("history-repeats", "Ops server"))),
  "ask-nicely": lazy(() => import("./terminal/TerminalLab").then((m) => m.terminalScreen("ask-nicely", "Training server"))),
  "not-executable": lazy(() => import("./terminal/TerminalLab").then((m) => m.terminalScreen("not-executable", "Training server"))),
  "running-secrets": lazy(() => import("./terminal/TerminalLab").then((m) => m.terminalScreen("running-secrets", "App server"))),
  "knock-knock": lazy(() => import("./terminal/TerminalLab").then((m) => m.terminalScreen("knock-knock", "Lab machine"))),
  "anonymous-visitor": lazy(() => import("./terminal/TerminalLab").then((m) => m.terminalScreen("anonymous-visitor", "Lab machine"))),
  "read-the-headers": lazy(() => import("./terminal/TerminalLab").then((m) => m.terminalScreen("read-the-headers", "Lab machine"))),
  "breadcrumbs": lazy(() => import("./terminal/TerminalLab").then((m) => m.terminalScreen("breadcrumbs", "Lab machine"))),
  // Real-world CVE series (discover the version, identify the CVE, exploit it)
  "cve-sudo-bypass": lazy(() => import("./terminal/TerminalLab").then((m) => m.terminalScreen("cve-sudo-bypass", "Company server"))),
  "cve-ftp-backdoor": lazy(() => import("./terminal/TerminalLab").then((m) => m.terminalScreen("cve-ftp-backdoor", "Attacker box"))),
  "cve-apache-traversal": lazy(() => import("./terminal/TerminalLab").then((m) => m.terminalScreen("cve-apache-traversal", "Attacker box"))),
};
