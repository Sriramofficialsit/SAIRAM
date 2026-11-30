"use client";

import type { CSSProperties, ReactNode } from "react";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { LEARN_PREVIEW, LearnApiError, completeStage, type Stage } from "@/lib/learn";

// "Continue" for a lesson stage: records the stage as complete on the
// server (which awards its XP), then moves on to the next stage. If the
// save fails the learner stays put and sees why, so progress is never lost
// silently.
export function StageContinue({
  topicId,
  stage,
  href,
  className = "btn",
  style,
  children,
  disabled = false,
}: {
  topicId: string;
  stage: Stage;
  href: string;
  className?: string;
  style?: CSSProperties;
  children: ReactNode;
  disabled?: boolean;
}) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [previewSkip, setPreviewSkip] = useState(false);

  async function onClick() {
    if (busy || disabled) return;
    setBusy(true);
    setError("");
    try {
      await completeStage(topicId, stage);
      router.push(href);
    } catch (e) {
      if (e instanceof LearnApiError && e.status === 401) {
        router.push("/login");
        return;
      }
      setError(e instanceof Error ? e.message : "Couldn't save your progress. Try again.");
      // Development preview: the server refuses stages the learner hasn't
      // reached. Say so (never silently), then offer to move on unsaved so
      // the next screen can still be checked.
      setPreviewSkip(LEARN_PREVIEW);
      setBusy(false);
    }
  }

  return (
    <span style={{ display: "inline-flex", flexDirection: "column", alignItems: "flex-end", gap: 6 }}>
      <button
        type="button"
        onClick={onClick}
        disabled={busy || disabled}
        aria-busy={busy}
        aria-disabled={disabled}
        title={disabled ? "Complete all steps to continue to the game" : undefined}
        className={className}
        style={{
          ...style,
          opacity: disabled ? 0.45 : busy ? 0.75 : 1,
          cursor: disabled ? "not-allowed" : busy ? "progress" : "pointer",
          filter: disabled ? "grayscale(0.5)" : undefined,
        }}
      >
        {children}
      </button>
      {error && (
        <span role="alert" style={{ fontSize: 11.5, fontWeight: 600, color: "#e11d48", maxWidth: 280, textAlign: "right" }}>
          {error}
          {previewSkip && (
            <>
              {" "}
              <button
                type="button"
                onClick={() => router.push(href)}
                style={{ all: "unset", cursor: "pointer", textDecoration: "underline", color: "#b45309" }}
              >
                Continue without saving (preview)
              </button>
            </>
          )}
        </span>
      )}
    </span>
  );
}
