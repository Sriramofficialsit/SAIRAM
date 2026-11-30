"use client";

import { createElement, Fragment, useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import { Icon } from "@/components/Icon";
import { ChallengeFrame, challengeApi, postJson, simApi } from "../ChallengeFrame";
import "./terminal.css";

// A terminal in the browser for terminal challenges (backend/ctf/terminal).
// The shell runs on the server: this only sends the typed line and shows
// the text that comes back. The challenge's sim/router.js is terminalRouter():
//   GET  /sim/terminal            { banner, prompt, ask }
//   POST /sim/terminal            { cmd } | { cancel: "1" }  -> { output, prompt, ask, clear }
//   POST /sim/terminal/complete   { line }                   -> { line, options }

// The shell's prompt, or a program's own (raw), e.g. "ftp> "
type Prompt = { user: string; host: string; cwd: string; symbol: string; raw?: undefined } | { raw: string };
type LineData =
  | { kind: "out"; text: string }
  | { kind: "cmd"; prompt: Prompt | null; ask: string | null; text: string }
  | { kind: "sys"; text: string };
type Line = LineData & { id: number };
type Reply = { prompt?: Prompt; ask?: string | null; output?: string; clear?: boolean; banner?: string; message?: string };

const MAX_LINES = 1500;

// The few ANSI colours the server uses (ls folders, scripts, grep matches)
const ANSI_CLASS: Record<string, string> = { "1;34": "tl-c-dir", "1;32": "tl-c-exec", "1;31": "tl-c-match" };
function Ansi({ text }: { text: string }) {
  const parts: ReactNode[] = [];
  let cls = "";
  text.split(/\u001b\[([0-9;]*)m/).forEach((piece, i) => {
    if (i % 2 === 1) {
      cls = ANSI_CLASS[piece] || "";
    } else if (piece) {
      parts.push(cls ? <span key={i} className={cls}>{piece}</span> : <Fragment key={i}>{piece}</Fragment>);
    }
  });
  return <>{parts}</>;
}

function PromptText({ prompt }: { prompt: Prompt }) {
  if (prompt.raw !== undefined) return <span className="tl-prompt">{prompt.raw}</span>;
  return (
    <span className="tl-prompt">
      <span className={prompt.user === "root" ? "tl-p-root" : "tl-p-user"}>{prompt.user}@{prompt.host}</span>
      <span className="tl-p-sep">:</span>
      <span className="tl-p-cwd">{prompt.cwd}</span>
      <span className="tl-p-sym">{prompt.symbol}</span>{" "}
    </span>
  );
}

export function TerminalLab({ slug, name }: { slug: string; name: string }) {
  const [lines, setLines] = useState<Line[]>([]);
  const [prompt, setPrompt] = useState<Prompt | null>(null);
  // Who is logged in where, for the title bar (kept while a program like ftp has its own prompt)
  const [where, setWhere] = useState("");
  const [ask, setAsk] = useState<string | null>(null);
  const [input, setInput] = useState("");
  const [busy, setBusy] = useState(true);
  const [history, setHistory] = useState<string[]>([]);
  const historyAt = useRef<number | null>(null);
  const nextId = useRef(1);
  const inputRef = useRef<HTMLInputElement>(null);
  const screenRef = useRef<HTMLDivElement>(null);

  const add = useCallback((...items: LineData[]) => {
    setLines((prev) => [...prev, ...items.map((item): Line => ({ ...item, id: nextId.current++ }))].slice(-MAX_LINES));
  }, []);

  const fail = useCallback((e: unknown) => {
    add({ kind: "sys", text: e instanceof TypeError ? "Could not reach the arena server." : e instanceof Error ? e.message : String(e) });
  }, [add]);

  // Applies a reply; a reply without a prompt is an error from the arena (e.g. the event ended)
  const apply = useCallback((r: Reply) => {
    if (!r.prompt) {
      add({ kind: "sys", text: r.message || "The machine didn't answer. Please try again." });
      return;
    }
    if (r.clear) setLines([]);
    if (r.output) add({ kind: "out", text: r.output.replace(/\n$/, "") });
    setPrompt(r.prompt);
    if (r.prompt.raw === undefined) setWhere(`${r.prompt.user}@${r.prompt.host}`);
    setAsk(r.ask || null);
  }, [add]);

  const connect = useCallback(async () => {
    setBusy(true);
    try {
      const r = await simApi<Reply>(slug, "/terminal");
      setLines([]);
      if (r.banner) add({ kind: "out", text: r.banner });
      apply(r);
    } catch (e) {
      fail(e);
    } finally {
      setBusy(false);
    }
  }, [slug, add, apply, fail]);

  useEffect(() => {
    connect();
  }, [connect]);

  // Keep the newest line in view and the cursor in the input
  useEffect(() => {
    const el = screenRef.current;
    if (el) el.scrollTop = el.scrollHeight;
  }, [lines, busy]);
  useEffect(() => {
    if (!busy) inputRef.current?.focus({ preventScroll: true });
  }, [busy]);

  const send = async (cmd: string) => {
    const secret = Boolean(ask);
    add({ kind: "cmd", prompt: secret ? null : prompt, ask, text: secret ? "" : cmd });
    setInput("");
    historyAt.current = null;
    if (!secret && cmd.trim()) setHistory((h) => (h[h.length - 1] === cmd ? h : [...h, cmd].slice(-100)));
    setBusy(true);
    try {
      apply(await simApi<Reply>(slug, "/terminal", postJson({ cmd })));
    } catch (e) {
      fail(e);
    } finally {
      setBusy(false);
    }
  };

  const cancel = async () => {
    add({ kind: "cmd", prompt: ask ? null : prompt, ask, text: `${ask ? "" : input}^C` });
    setInput("");
    historyAt.current = null;
    if (!ask) return;
    setBusy(true);
    try {
      apply(await simApi<Reply>(slug, "/terminal", postJson({ cancel: "1" })));
    } catch (e) {
      fail(e);
    } finally {
      setBusy(false);
    }
  };

  const complete = async () => {
    if (ask) return;
    try {
      const r = await simApi<{ line?: string; options?: string[] }>(slug, "/terminal/complete", postJson({ line: input }));
      if (r.options && r.options.length) {
        add({ kind: "cmd", prompt, ask: null, text: input }, { kind: "out", text: r.options.join("  ") });
      }
      if (typeof r.line === "string") setInput(r.line);
    } catch (e) {
      fail(e);
    }
  };

  const onKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === "Enter") {
      e.preventDefault();
      if (!busy) send(input);
    } else if (e.key === "Tab") {
      e.preventDefault();
      if (!busy) complete();
    } else if (e.key === "ArrowUp" || e.key === "ArrowDown") {
      if (ask || history.length === 0) return;
      e.preventDefault();
      const at = historyAt.current;
      const next = e.key === "ArrowUp" ? (at === null ? history.length - 1 : Math.max(0, at - 1)) : at === null ? null : at + 1;
      if (next === null || next >= history.length) {
        historyAt.current = null;
        setInput("");
      } else {
        historyAt.current = next;
        setInput(history[next]);
      }
    } else if (e.ctrlKey && e.key.toLowerCase() === "c" && !window.getSelection()?.toString()) {
      e.preventDefault();
      if (!busy) cancel();
    } else if (e.ctrlKey && e.key.toLowerCase() === "l") {
      e.preventDefault();
      setLines([]);
    }
  };

  const reset = async () => {
    if (!window.confirm("Reset the machine? You go back to the start: logged out of other users, files as they were. Your score and hints are kept.")) return;
    setBusy(true);
    try {
      const r = await challengeApi<{ ok?: boolean; message?: string }>(slug, "/reset", { method: "POST" });
      if (!r.ok) add({ kind: "sys", text: r.message || "Couldn't reset the machine." });
    } catch (e) {
      fail(e);
    }
    setHistory([]);
    await connect();
  };

  // A click on the screen focuses the input, unless the learner is selecting text to copy
  const focusInput = () => {
    if (!window.getSelection()?.toString()) inputRef.current?.focus({ preventScroll: true });
  };

  return (
    <div className="tl">
      <div className="tl-window">
        <div className="tl-bar">
          <span className="tl-title"><Icon name="ic-term" size={14} />{name}</span>
          <span className="tl-host mono">{where || "connecting…"}</span>
          <button type="button" className="tl-btn" onClick={reset} disabled={busy}>
            Reset machine
          </button>
        </div>
        <div className="tl-screen mono" ref={screenRef} onClick={focusInput} role="log" aria-live="polite">
          {lines.map((line) =>
            line.kind === "cmd" ? (
              <div key={line.id} className="tl-line">
                {line.prompt ? <PromptText prompt={line.prompt} /> : <span className="tl-ask">{line.ask}</span>}
                {line.text}
              </div>
            ) : (
              <div key={line.id} className={line.kind === "sys" ? "tl-line tl-sys" : "tl-line"}>
                <Ansi text={line.text} />
              </div>
            )
          )}
          <div className={`tl-line tl-input-row${busy ? " busy" : ""}`}>
            {ask ? <span className="tl-ask">{ask}</span> : prompt && <PromptText prompt={prompt} />}
            <input
              ref={inputRef}
              className={ask ? "tl-input tl-secret" : "tl-input"}
              type={ask ? "password" : "text"}
              value={input}
              onChange={(e) => setInput(e.target.value)}
              onKeyDown={onKeyDown}
              aria-label={ask ? "Password" : "Command"}
              autoComplete="off"
              autoCapitalize="off"
              autoCorrect="off"
              spellCheck={false}
              maxLength={500}
            />
          </div>
        </div>
        <div className="tl-foot">
          <span><kbd>Tab</kbd> complete</span>
          <span><kbd>↑</kbd><kbd>↓</kbd> earlier commands</span>
          <span><kbd>Ctrl</kbd>+<kbd>C</kbd> cancel</span>
          <span><kbd>Ctrl</kbd>+<kbd>L</kbd> clear</span>
          <span className="tl-foot-help">Type <b>help</b> for the commands</span>
        </div>
      </div>
    </div>
  );
}

/** A challenge played in the terminal only: <TerminalChallenge slug="first-steps" name="Training server" /> */
export function TerminalChallenge({ slug, name }: { slug: string; name: string }) {
  return (
    <ChallengeFrame slug={slug} frame={false}>
      <TerminalLab slug={slug} name={name} />
    </ChallengeFrame>
  );
}

/**
 * For components/arena/registry.ts, one line per terminal challenge:
 *   "first-steps": lazy(() => import("./terminal/TerminalLab").then((m) => m.terminalScreen("first-steps", "Training server"))),
 */
export function terminalScreen(slug: string, name: string) {
  const Screen = () => createElement(TerminalChallenge, { slug, name });
  Screen.displayName = `TerminalScreen(${slug})`;
  return { default: Screen };
}
