// Which topics have a built Concept / Visualize / Game / Quiz screen. This is
// the ONLY place a topic's screens are registered: adding a topic = one line here.
//
// Every topic, 1.1 included, is served at
// /learn/modules/networking/lesson?topic=<id>&stage=<stage> (stageHref in
// lib/learn.ts builds the links). LessonScreen loads the course, shows the lock
// screen if the learner hasn't reached the topic / stage yet, and otherwise
// renders the screen registered here with TopicScreenProps; a stage with nothing
// registered shows the "in production" placeholder. Story pages come from
// story/stories.ts and the Done stage is always lesson/CompletionScreen.
//
// next/dynamic loads only the screen being viewed, so the lesson page doesn't grow
// with every new topic. Keys are topic ids ("2-1"), never built from the URL.

import dynamic from "next/dynamic";
import type { ComponentType } from "react";
import type { TopicScreenProps } from "./shared/topicScreen";

type Screen = ComponentType<TopicScreenProps>;
type ScreenStage = "concept" | "visualize" | "game" | "quiz";
type TopicScreens = Partial<Record<ScreenStage, Screen>>;
const SCREEN_STAGES: readonly string[] = ["concept", "visualize", "game", "quiz"];

// next/dynamic, plus compile-time checks that the import resolves to a
// component (a default export, or `.then((m) => m.Named)` for a named export;
// importing a named-only module without .then() is a type error, not a runtime
// crash) and that the screen accepts TopicScreenProps (older screens also
// accept an optional topicId, which is fine)
function lazy<P = TopicScreenProps>(
  load: () => Promise<ComponentType<P> | { default: ComponentType<P> }>,
  ..._mustAcceptTopicScreenProps: TopicScreenProps extends P ? [] : [never]
): Screen {
  return dynamic(load as any) as unknown as Screen;
}

export const BUILT: Readonly<Record<string, TopicScreens>> = {
  "1-1": {
    concept: lazy(() => import("./module-1/1-1-what-is-a-network/ConceptScreen")),
    visualize: lazy(() => import("./module-1/1-1-what-is-a-network/VisualizeScreen")),
    game: lazy(() => import("./module-1/1-1-what-is-a-network/GameScreen")),
    quiz: lazy(() => import("./module-1/1-1-what-is-a-network/QuizScreen")),
  },
  "1-2": {
    concept: lazy(() => import("./module-1/1-2-internet/InternetConceptScreen")),
    visualize: lazy(() => import("./module-1/1-2-internet/InternetVisualizeScreen")),
    quiz: lazy(() => import("./module-1/1-2-internet/QuizScreen")),
  },
  "1-3": {
    concept: lazy(() => import("./module-1/1-3-data/DataConceptScreen")),
    visualize: lazy(() => import("./module-1/1-3-data/DataVisualizeScreen")),
  },
  "2-1": {
    concept: lazy(() => import("./module-2/2-1-packets/PacketsConceptScreen")),
    visualize: lazy(() => import("./module-2/2-1-packets/VisualizeScreen21").then((m) => m.VisualizeScreen21)),
  },
  "2-2": {
    concept: lazy(() => import("./module-2/2-2-protocols/ProtocolConceptScreen")),
    visualize: lazy(() => import("./module-2/2-2-protocols/VisualizeScreen22").then((m) => m.VisualizeScreen22)),
  },
  "2-3": {
    concept: lazy(() => import("./module-2/2-3-client-server-p2p/ArchitectureConceptScreen")),
    visualize: lazy(() => import("./module-2/2-3-client-server-p2p/VisualizeScreen23").then((m) => m.VisualizeScreen23)),
  },
  "2-4": {
    visualize: lazy(() => import("./module-2/2-4-bandwidth-latency/VisualizeScreen24").then((m) => m.VisualizeScreen24)),
  },
  "2-5": {
    visualize: lazy(() => import("./module-2/2-5-unicast-broadcast/VisualizeScreen25").then((m) => m.VisualizeScreen25)),
  },
  "3-1": {
    visualize: lazy(() => import("./module-3/3-1-network-types/VisualizeScreen31").then((m) => m.VisualizeScreen31)),
  },
  "3-2": {
    visualize: lazy(() => import("./module-3/3-2-topologies/VisualizeScreen32").then((m) => m.VisualizeScreen32)),
  },
  "3-3": {
    visualize: lazy(() => import("./module-3/3-3-modem-router-ap/VisualizeScreen33").then((m) => m.VisualizeScreen33)),
  },
  "3-4": {
    concept: lazy(() => import("./module-3/3-4-frames/ConceptScreen")),
    visualize: lazy(() => import("./module-3/3-4-frames/visualizeScreen")),
  },
  "3-5": {
    concept: lazy(() => import("./module-3/3-5-signal-make-it/ConceptScreen")),
    visualize: lazy(() => import("./module-3/3-5-signal-make-it/visualizeScreen")),
  },
  "4-1": {
    visualize: lazy(() => import("./module-4/4-1-osi-model/VisualizeScreen41").then((m) => m.VisualizeScreen41)),
  },
  "4-2": {
    visualize: lazy(() => import("./module-4/4-2-tcp-ip-model/VisualizeScreen42").then((m) => m.VisualizeScreen42)),
  },
  "4-3": {
    visualize: lazy(() => import("./module-4/4-3-encapsulation/VisualizeScreen43").then((m) => m.VisualizeScreen43)),
  },
  "5-1": {
    concept: lazy(() => import("./module-5/5-1-address/ConceptScreen")),
    visualize: lazy(() => import("./module-5/5-1-address/visualizeScreen")),
  },
  "5-2": {
    concept: lazy(() => import("./module-5/5-2-address-lead/ConceptScreen")),
    visualize: lazy(() => import("./module-5/5-2-address-lead/visualizeScreen")),
  },
  "5-3": {
    concept: lazy(() => import("./module-5/5-3-versions-get-through/ConceptScreen")),
    visualize: lazy(() => import("./module-5/5-3-versions-get-through/visualizeScreen")),
  },
  "5-4": {
    concept: lazy(() => import("./module-5/5-4-behind-public-address/ConceptScreen")),
    visualize: lazy(() => import("./module-5/5-4-behind-public-address/visualizeScreen")),
  },
  "5-5": {
    concept: lazy(() => import("./module-5/5-5-network-into-subnets/ConceptScreen")),
    visualize: lazy(() => import("./module-5/5-5-network-into-subnets/visualizeScreen")),
  },
  "7-1": {
    visualize: lazy(() => import("./module-7/7-1-switch/VisualizeScreen71").then((m) => m.VisualizeScreen71)),
  },
  "7-2": {
    visualize: lazy(() => import("./module-7/7-2-arp/VisualizeScreen72")),
  },
  "7-3": {
    visualize: lazy(() => import("./module-7/7-3-routing/VisualizeScreen73")),
  },
  "7-4": {
    visualize: lazy(() => import("./module-7/7-4-inside-outside/VisualizeScreen74")),
  },
  "9-1": {
    visualize: lazy(() => import("./module-9/9-1-firewall/VisualizeScreen91")),
  },
  "9-2": {
    visualize: lazy(() => import("./module-9/9-2-vpns/VisualizeScreen92")),
  },
  "9-3": {
    visualize: lazy(() => import("./module-9/9-3-ids-ips-waf/VisualizeScreen93")),
  },
  "9-4": {
    visualize: lazy(() => import("./module-9/9-4-common-attacks/VisualizeScreen94")),
  },
  "9-5": {
    visualize: lazy(() => import("./module-9/9-5-network-commands/VisualizeScreen95")),
  },
  "6-1": {
    concept: lazy(() => import("./module-6/6-1-program-gets-packet/ConceptScreen")),
    visualize: lazy(() => import("./module-6/6-1-program-gets-packet/visualizeScreen")),
  },
  "6-2": {
    concept: lazy(() => import("./module-6/6-2-reliable-or-fast/ConceptScreen")),
    visualize: lazy(() => import("./module-6/6-2-reliable-or-fast/visualizeScreen")),
  },
  "6-3": {
    concept: lazy(() => import("./module-6/6-3-three-segments/ConceptScreen")),
    visualize: lazy(() => import("./module-6/6-3-three-segments/visualizeScreen")),
  },
  "6-4": {
    concept: lazy(() => import("./module-6/6-4-open-close-filtered-ports/ConceptScreen")),
    visualize: lazy(() => import("./module-6/6-4-open-close-filtered-ports/visualizeScreen")),
  },
  "8-1": {
    concept: lazy(() => import("./module-8/8-1-answers-broadcast/ConceptScreen")),
    visualize: lazy(() => import("./module-8/8-1-answers-broadcast/visualizeScreen")),
  },
  "8-2": {
    concept: lazy(() => import("./module-8/8-2-follow-name-to-address/ConceptScreen")),
    visualize: lazy(() => import("./module-8/8-2-follow-name-to-address/visualizeScreen")),
  },
  "8-3": {
    concept: lazy(() => import("./module-8/8-3-read-login/ConceptScreen")),
    visualize: lazy(() => import("./module-8/8-3-read-login/visualizeScreen")),
  },
  "8-4": {
    concept: lazy(() => import("./module-8/8-4-network-joining/ConceptScreen")),
    visualize: lazy(() => import("./module-8/8-4-network-joining/visualizeScreen")),
  },
  "8-5": {
    concept: lazy(() => import("./module-8/8-5-web-visit/ConceptScreen")),
    visualize: lazy(() => import("./module-8/8-5-web-visit/visualizeScreen")),
  },
}


// The screen for this topic and stage, or undefined (placeholder)
export function builtScreen(topicId: string, stage: string): Screen | undefined {
  if (!SCREEN_STAGES.includes(stage)) return undefined;
  return Object.prototype.hasOwnProperty.call(BUILT, topicId) ? BUILT[topicId][stage as ScreenStage] : undefined;
}
