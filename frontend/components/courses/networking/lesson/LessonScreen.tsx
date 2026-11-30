"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { Icon } from "@/components/Icon";
import { StepTracker } from "@/components/courses/networking/shared/StepTracker";
import { StageContinue } from "@/components/courses/networking/shared/StageContinue";
import CompletionScreen from "./CompletionScreen";
import StoryScreen from "@/components/courses/networking/story/StoryScreen";
import { builtScreen } from "@/components/courses/networking/registry";
import { STORIES } from "@/components/courses/networking/story/stories";
import {
  LEARN_PREVIEW,
  LearnApiError,
  STAGES,
  STAGE_LABELS,
  fetchCourse,
  findTopic,
  moduleHref,
  pad2,
  stageHref,
  topicHref,
  type LearnModule,
  type LearnTopic,
  type Stage,
} from "@/lib/learn";

// The lesson player for every topic:
// /learn/modules/networking/lesson?topic=<id>&stage=<stage>. It loads the
// course, shows the lock screen until the learner reaches the topic and stage,
// then renders the topic's built screen from registry.ts with the real header
// values and Continue link, or a placeholder for stages not built yet.

const STAGE_COPY: Record<Exclude<Stage, "done">, { icon: string; eyebrow: string; prompt: string }> = {
  story: { icon: "ic-book", eyebrow: "Story", prompt: "Read the scenario and picture where this shows up in real life." },
  concept: { icon: "ic-grid", eyebrow: "Concept", prompt: "Take in the key idea. Try explaining it in one sentence before you move on." },
  visualize: { icon: "ic-eye", eyebrow: "Visualize", prompt: "Sketch how the pieces connect: which device talks to which, and in what order." },
  game: { icon: "ic-fp", eyebrow: "Game", prompt: "Test yourself: could you spot this in a network you use every day?" },
  quiz: { icon: "ic-target", eyebrow: "Quiz", prompt: "Check what you've learned: answer the questions on this topic before you finish it." },
};

type State =
  | { kind: "loading" }
  | { kind: "error"; message: string; signIn?: boolean }
  | { kind: "ready"; topic: LearnTopic; module: LearnModule };

export default function LessonScreen() {
  const params = useSearchParams();
  const rawTopicId = params.get("topic") || "";
  const topicId = rawTopicId.trim().replace(/[\s.]+/g, "-");
  const stageParam = params.get("stage") || "story";
  const stage = (STAGES as readonly string[]).includes(stageParam) ? (stageParam as Stage) : "story";
  const [state, setState] = useState<State>({ kind: "loading" });

  useEffect(() => {
    if (stage === "done") return;
    let cancelled = false;
    setState({ kind: "loading" });
    fetchCourse()
      .then((snap) => {
        if (cancelled) return;
        const found = findTopic(snap.course, topicId) || findTopic(snap.course, rawTopicId);
        if (!found) {
          setState({ kind: "error", message: "That topic doesn't exist." });
          return;
        }
        setState({ kind: "ready", topic: found.topic, module: found.module });
      })
      .catch((e) => {
        if (cancelled) return;
        const signIn = e instanceof LearnApiError && e.status === 401;
        setState({ kind: "error", message: e instanceof Error ? e.message : "Couldn't load this lesson.", signIn });
      });
    return () => {
      cancelled = true;
    };
  }, [topicId, stage]);

  if (stage === "done") {
    return <CompletionScreen topicId={topicId} />;
  }

  if (state.kind !== "ready") {
    return (
      <div className="ls-center">
        {state.kind === "loading" ? (
          <span className="wm-spinner" aria-label="Loading" />
        ) : (
          <div className="ls-panel">
            <Icon name={state.signIn ? "ic-lock" : "ic-bug"} size={26} style={{ stroke: "#1d4ed8" }} />
            <p style={{ fontSize: 15, fontWeight: 600, marginTop: 10 }}>{state.message}</p>
            <Link href={state.signIn ? "/login" : "/learn/modules/networking"} className="btn" style={{ marginTop: 16, background: "linear-gradient(120deg,#1d4ed8,#1739a8)", color: "#fff" }}>
              {state.signIn ? "Sign in" : "Back to the world map"}
            </Link>
          </div>
        )}
        <LessonStyles />
      </div>
    );
  }

  const { topic, module } = state;
  const stageIdx = STAGES.indexOf(stage);
  const label = `NETWORKING · MODULE ${pad2(module.num)} · TOPIC ${topic.key}`;

  // Temporary direct access while module 6 topics are being reviewed. Remove after review.
  const previewTopic = ["6-1", "6-2", "6-3", "6-4"].includes(topic.id);
  // Locked topic, or a stage further ahead than the learner has reached
  const locked = topic.status === "locked" && !previewTopic;
  const ahead = topic.status === "current" && stageIdx > topic.stagesDone && !previewTopic;

  if ((locked || ahead) && !LEARN_PREVIEW) {
    return (
      <div style={{ minHeight: "100vh", display: "flex", flexDirection: "column" }}>
        <StepTracker current={topic.nextStage ?? "story"} progressPct={(topic.stagesDone / 5) * 100} xp={topic.xp} label={label} exitHref={moduleHref(module.num)} />
        <div className="ls-center">
          <div className="ls-panel">
            <Icon name="ic-lock" size={26} style={{ stroke: "#1d4ed8" }} />
            <p style={{ fontSize: 15, fontWeight: 600, marginTop: 10 }}>
              {locked ? "This topic is still locked. Finish the topic before it first." : `Finish the ${STAGE_LABELS[topic.nextStage ?? "story"]} stage first.`}
            </p>
            <Link href={locked ? moduleHref(module.num) : topicHref(topic)} className="btn" style={{ marginTop: 16, background: "linear-gradient(120deg,#1d4ed8,#1739a8)", color: "#fff" }}>
              {locked ? "Back to the trail" : "Go there"}
            </Link>
          </div>
        </div>
        <LessonStyles />
      </div>
    );
  }

  const nextStage = STAGES[stageIdx + 1];

  // Development preview opened a stage the learner hasn't reached: say so,
  // because nothing on it can be saved (the backend refuses out-of-order stages)
  const notice = (locked || ahead) && LEARN_PREVIEW ? (
    <PreviewNotice
      text={
        locked
          ? "This topic is still locked, so nothing here is saved."
          : `You haven't finished the ${STAGE_LABELS[topic.nextStage ?? "story"]} stage, so this stage won't be saved and the topic can't complete.`
      }
      href={locked ? moduleHref(module.num) : topicHref(topic)}
      cta={locked ? "Back to the trail" : `Go to ${STAGE_LABELS[topic.nextStage ?? "story"]}`}
    />
  ) : null;

  // Topics with storybook art read it as a flipbook
  const story = STORIES[topic.id];
  if (stage === "story" && story) {
    return (
      <>
        {notice}
        <StoryScreen
          story={story}
          topicId={topic.id}
          continueHref={stageHref(topic, nextStage)}
          tracker={{ label, exitHref: moduleHref(module.num), xp: topic.xp }}
        />
      </>
    );
  }

  // The topic's built Concept / Visualize / Game / Quiz screen (registry.ts)
  const Screen = builtScreen(topic.id, stage);
  if (Screen) {
    return (
      <>
        {notice}
        <Screen
          topicId={topic.id}
          continueHref={stageHref(topic, nextStage)}
          tracker={{ label, exitHref: moduleHref(module.num), xp: topic.xp }}
        />
      </>
    );
  }

  const copy = STAGE_COPY[stage as Exclude<Stage, "done">];
  const prevStage = stageIdx > 0 ? STAGES[stageIdx - 1] : null;

  return (
    <div style={{ minHeight: "100vh", display: "flex", flexDirection: "column" }}>
      {notice}
      <StepTracker current={stage} progressPct={(stageIdx / 5) * 100} xp={topic.xp} label={label} exitHref={moduleHref(module.num)} />

      <div className="ls-center">
        <div className="ls-card" style={{ ["--a1" as string]: module.accent[0], ["--a2" as string]: module.accent[1] }}>
          <div className="ls-head">
            <span className="ls-icon"><Icon name={topic.icon} size={26} style={{ stroke: "#fff" }} /></span>
            <div>
              <div className="mono ls-eyebrow">{copy.eyebrow.toUpperCase()} · STAGE {stageIdx + 1} OF 5</div>
              <h1 className="disp ls-title">{topic.title}</h1>
            </div>
          </div>

          <p className="ls-desc">{topic.desc}</p>

          <div className="ls-prompt">
            <Icon name={copy.icon} size={18} style={{ stroke: "var(--a1)" }} />
            <span>{copy.prompt}</span>
          </div>

          <div className="ls-note">
            <Icon name="ic-flask" size={15} style={{ stroke: "#a8790f" }} />
            The interactive {copy.eyebrow.toLowerCase()} for this topic is in production. Completing the stage still earns XP and unlocks the next one.
          </div>

          <div className="ls-foot">
            {prevStage ? (
              <Link href={stageHref(topic, prevStage)} className="btn btn-g">Back</Link>
            ) : (
              <Link href={moduleHref(module.num)} className="btn btn-g">Trail</Link>
            )}
            <StageContinue
              topicId={topic.id}
              stage={stage}
              href={stageHref(topic, nextStage)}
              style={{ background: "linear-gradient(120deg,#1d4ed8,#1739a8)", color: "#fff" }}
            >
              {nextStage === "done" ? "Finish topic" : `Continue to ${STAGE_LABELS[nextStage]}`}
              <Icon name="ic-arrow" size={15} style={{ stroke: "#fff" }} />
            </StageContinue>
          </div>
        </div>
      </div>
      <LessonStyles />
    </div>
  );
}

// Development preview only: a stage opened out of order can't be saved
function PreviewNotice({ text, href, cta }: { text: string; href: string; cta: string }) {
  const [hidden, setHidden] = useState(false);
  if (hidden) return null;
  return (
    <div
      role="status"
      style={{
        position: "fixed", left: 16, bottom: 16, zIndex: 1000, maxWidth: 360, padding: "12px 14px",
        borderRadius: 12, background: "#fffbeb", border: "1px solid #f59e0b", color: "#78350f",
        boxShadow: "0 14px 32px -14px rgba(120,53,15,.5)", fontSize: 12.5, lineHeight: 1.45,
      }}
    >
      <div style={{ display: "flex", justifyContent: "space-between", gap: 8, fontWeight: 800, fontSize: 11, letterSpacing: ".4px", textTransform: "uppercase" }}>
        <span>Preview mode · not saved</span>
        <button type="button" onClick={() => setHidden(true)} aria-label="Hide" style={{ all: "unset", cursor: "pointer", color: "#92400e" }}>✕</button>
      </div>
      <p style={{ margin: "6px 0 10px" }}>{text}</p>
      <Link href={href} style={{ fontWeight: 700, color: "#b45309" }}>{cta} →</Link>
    </div>
  );
}

function LessonStyles() {
  return (
    <style dangerouslySetInnerHTML={{ __html: `
      .ls-center { flex: 1; min-height: 60vh; display: flex; align-items: center; justify-content: center; padding: 40px 20px; }
      .ls-panel { text-align: center; max-width: 420px; padding: 30px; border-radius: 20px; background: #fff; border: 1px solid #ece9f4; box-shadow: 0 20px 40px -26px rgba(70,40,120,.3); }
      .ls-card { position: relative; width: 100%; max-width: 680px; border-radius: 24px; padding: 34px 34px 26px; overflow: hidden;
        background: #fff; border: 1px solid #ece9f4; box-shadow: 0 30px 60px -34px rgba(30,40,90,.35); }
      .ls-card::before { content: ""; position: absolute; left: 0; right: 0; top: 0; height: 5px; background: linear-gradient(90deg, var(--a1), var(--a2)); }
      .ls-head { display: flex; align-items: center; gap: 16px; }
      .ls-icon { flex: none; width: 56px; height: 56px; border-radius: 16px; display: grid; place-items: center; background: linear-gradient(135deg, var(--a1), var(--a2)); box-shadow: 0 12px 22px -12px var(--a1); }
      .ls-eyebrow { font-size: 11px; font-weight: 700; letter-spacing: .6px; color: var(--a1); }
      .ls-title { font-size: 26px; font-weight: 600; color: #150f23; margin-top: 4px; line-height: 1.2; }
      .ls-desc { font-size: 16px; line-height: 1.65; color: #4b4560; margin-top: 20px; }
      .ls-prompt { display: flex; gap: 10px; align-items: flex-start; margin-top: 18px; padding: 14px 16px; border-radius: 14px; font-size: 14px; font-weight: 600; color: #1f1633;
        background: color-mix(in srgb, var(--a1) 7%, #fff); border: 1px solid color-mix(in srgb, var(--a1) 20%, #fff); }
      .ls-note { display: flex; gap: 8px; align-items: flex-start; margin-top: 14px; font-size: 12.5px; line-height: 1.5; color: #8a6a1c; }
      .ls-foot { display: flex; justify-content: space-between; align-items: flex-start; gap: 12px; margin-top: 26px; padding-top: 18px; border-top: 1px solid #f0edf6; }
      @media (max-width: 560px) { .ls-card { padding: 26px 20px 20px; } .ls-title { font-size: 21px; } }
    ` }} />
  );
}
