"use client";

import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import Link from "next/link";
import { Icon } from "@/components/Icon";
import { StepTracker } from "@/components/courses/networking/shared/StepTracker";
import { StageContinue } from "@/components/courses/networking/shared/StageContinue";
import type { TopicScreenProps } from "@/components/courses/networking/shared/topicScreen";
import { stageHref } from "@/lib/learn";
import "./quiz.css";

// This component mirrors the structure of the 1‑1 quiz component.
// The actual quiz content (items, hubs, etc.) can be adjusted later.

type Bucket = "connect" | "transport";
type Item = { id: string; text: string; icon: string; correct: Bucket };
type Pt = { x: number; y: number };

const ITEMS: Item[] = [
  { id: "isp", text: "Internet Service Provider (ISP)", icon: "ic-globe", correct: "connect" },
  { id: "backbone", text: "Internet Backbone", icon: "ic-layers", correct: "transport" },
  { id: "ixp", text: "Internet Exchange Point (IXP)", icon: "ic-grid", correct: "connect" },
  { id: "submarine", text: "Submarine Fibre-Optic Cable", icon: "ic-layers", correct: "transport" },
  { id: "landing", text: "Landing Station", icon: "ic-map", correct: "connect" },
  { id: "datacentre", text: "Data Centre", icon: "ic-cpu", correct: "transport" },
];

const HUBS: { key: Bucket; label: string; hint: string; icon: string }[] = [
  { key: "connect", label: "Network Connectivity", hint: "Connects networks and enables traffic exchange", icon: "ic-globe" },
  { key: "transport", label: "Data Transport & Storage", hint: "Carries data over distances and stores files", icon: "ic-cpu" },
];

const DRAG_PX = 6;
const REVEAL_MS = 420;

const reducedMotion = () => typeof window !== "undefined" && window.matchMedia("(prefers-reduced-motion: reduce)").matches;

export default function QuizScreen({ topicId, continueHref, tracker }: TopicScreenProps) {
  const [links, setLinks] = useState<Record<string, Bucket>>({});
  const [selected, setSelected] = useState<string | null>(null);
  const [marks, setMarks] = useState<Record<string, boolean> | null>(null);
  const [revealed, setRevealed] = useState(0);
  const [drag, setDrag] = useState<{ id: string; at: Pt; over: Bucket | null } | null>(null);
  const [ports, setPorts] = useState<{ items: Record<string, Pt>; hubs: Record<string, Pt> }>({ items: {}, hubs: {} });

  const boardRef = useRef<HTMLDivElement>(null);
  const itemPortRefs = useRef<Record<string, HTMLSpanElement | null>>({});
  const hubPortRefs = useRef<Record<string, HTMLSpanElement | null>>({});
  const justDragged = useRef(false);

  const linkedCount = Object.keys(links).length;
  const allLinked = linkedCount === ITEMS.length;
  const checking = marks !== null && revealed < ITEMS.length;
  const right = marks ? Object.values(marks).filter(Boolean).length : 0;
  const passed = marks !== null && !checking && right === ITEMS.length;
  const locked = marks !== null;

  const measure = useCallback(() => {
    const board = boardRef.current;
    if (!board) return;
    const origin = board.getBoundingClientRect();
    const centre = (el: HTMLElement | null): Pt | null => {
      if (!el) return null;
      const r = el.getBoundingClientRect();
      return { x: r.left + r.width / 2 - origin.left, y: r.top + r.height / 2 - origin.top };
    };
    const items: Record<string, Pt> = {};
    const hubs: Record<string, Pt> = {};
    for (const i of ITEMS) {
      const p = centre(itemPortRefs.current[i.id]);
      if (p) items[i.id] = p;
    }
    for (const h of HUBS) {
      const p = centre(hubPortRefs.current[h.key]);
      if (p) hubs[h.key] = p;
    }
    setPorts({ items, hubs });
  }, []);

  useLayoutEffect(() => {
    measure();
    const board = boardRef.current;
    if (!board) return;
    const ro = new ResizeObserver(measure);
    ro.observe(board);
    window.addEventListener("resize", measure);
    return () => {
      ro.disconnect();
      window.removeEventListener("resize", measure);
    };
  }, [measure]);

  useEffect(() => {
    if (!marks || revealed >= ITEMS.length) return;
    const t = window.setTimeout(() => setRevealed((n) => n + 1), REVEAL_MS);
    return () => window.clearTimeout(t);
  }, [marks, revealed]);

  const link = (id: string, hub: Bucket) => {
    if (locked) return;
    setLinks((l) => ({ ...l, [id]: hub }));
    setSelected(null);
  };

  const unlink = (id: string) => {
    setLinks((l) => {
      const next = { ...l };
      delete next[id];
      return next;
    });
  };

  const tapItem = (id: string) => {
    if (locked || justDragged.current) return;
    if (links[id]) {
      unlink(id);
      setSelected(id);
      return;
    }
    setSelected((s) => (s === id ? null : id));
  };

  const hubAt = (x: number, y: number): Bucket | null => {
    const el = document.elementFromPoint(x, y)?.closest<HTMLElement>("[data-hub]");
    return (el?.dataset.hub as Bucket) ?? null;
  };

  const startDrag = (e: React.PointerEvent, id: string) => {
    if (locked || e.button !== 0) return;
    const board = boardRef.current;
    if (!board) return;
    const sx = e.clientX;
    const sy = e.clientY;
    let moved = false;
    const toBoard = (x: number, y: number): Pt => {
      const r = board.getBoundingClientRect();
      return { x: x - r.left, y: y - r.top };
    };
    const move = (ev: PointerEvent) => {
      if (!moved && Math.hypot(ev.clientX - sx, ev.clientY - sy) < DRAG_PX) return;
      moved = true;
      ev.preventDefault();
      setDrag({ id, at: toBoard(ev.clientX, ev.clientY), over: hubAt(ev.clientX, ev.clientY) });
    };
    const up = (ev: PointerEvent) => {
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerup", up);
      window.removeEventListener("pointercancel", up);
      setDrag(null);
      if (!moved) return;
      const hub = ev.type === "pointerup" ? hubAt(ev.clientX, ev.clientY) : null;
      if (hub) link(id, hub);
      justDragged.current = true;
      window.setTimeout(() => (justDragged.current = false), 0);
    };
    window.addEventListener("pointermove", move, { passive: false });
    window.addEventListener("pointerup", up);
    window.addEventListener("pointercancel", up);
  };

  const check = () => {
    if (!allLinked) return;
    setSelected(null);
    setMarks(Object.fromEntries(ITEMS.map((i) => [i.id, links[i.id] === i.correct])));
    setRevealed(reducedMotion() ? ITEMS.length : 0);
  };

  const retry = () => {
    if (!marks) return;
    setLinks((l) => Object.fromEntries(Object.entries(l).filter(([id]) => marks[id])) as Record<string, Bucket>);
    setMarks(null);
    setRevealed(0);
  };

  const reset = () => {
    setLinks({});
    setSelected(null);
    setMarks(null);
    setRevealed(0);
  };

  const verdict = (id: string): "right" | "wrong" | "" => {
    if (!marks) return "";
    const index = ITEMS.findIndex((item) => item.id === id);
    if (index >= revealed) return "";
    return marks[id] ? "right" : "wrong";
  };

  const how = marks
    ? checking
      ? "Checking each classification…"
      : passed
        ? "Every component is in the right group."
        : "Move the incorrect cards and try again."
    : drag
      ? "Drop the card on a group."
      : selected
        ? "Now select the group it belongs to."
        : allLinked
          ? "Everything is sorted. Check your answers when you are ready."
          : "Drag a card to a group, or select a card and then a group.";

  const curve = (a: Pt, b: Pt) => {
    const dx = Math.max(40, Math.abs(b.x - a.x) * 0.5);
    return `M${a.x},${a.y} C${a.x + dx},${a.y} ${b.x - dx},${b.y} ${b.x},${b.y}`;
  };

  return (
    <div style={{ minHeight: "100vh", display: "flex", flexDirection: "column", background: "#f4f2f9" }}>
      <StepTracker current="quiz" topicSlug={topicId} progressPct={Math.round((linkedCount / ITEMS.length) * 100)} label={tracker.label} exitHref={tracker.exitHref} xp={tracker.xp} />
      <main className="qz">
      <div className="qz-in">
        <div className="qz-top">
          <div>
            <div className="qz-eyebrow">Quiz – Internet</div>
            <h1 className="qz-h1">Tracing Priya&apos;s Login Request</h1>
          </div>
          <div className="qz-meter">
            <div className="qz-meter-ring" style={{ "--p": `${right / ITEMS.length}` } as any}>
              <span>{linkedCount}<small>/{ITEMS.length}</small></span>
            </div>
            <div className="qz-meter-l">linked</div>
          </div>
        </div>
        <p className="qz-story">Priya&apos;s login request crosses more than one kind of Internet infrastructure. Sort each component by the job it does on the journey.</p>
        <section className="qz-card">
          <h2 className="qz-h2">Where does each component fit?</h2>
          <p className={`qz-how${checking ? " busy" : ""}`} aria-live="polite">{how}</p>
        <div className={`qz-board${drag ? " dragging" : ""}${passed ? " passed" : ""}`} ref={boardRef}>
          <svg className="qz-wires" aria-hidden="true">
            {Object.entries(links).map(([id, hub]) => {
              const p = ports.items[id];
              const h = ports.hubs[hub];
              if (!p || !h) return null;
              const cls = marks ? (marks[id] ? "right" : "wrong") : "";
              return (
                <g key={id} className={`qz-chain ${cls} ${checking && revealed <= ITEMS.findIndex((i) => i.id === id) ? "pending" : ""}`}> 
                  <path className="qz-chain-outer" d={curve(p, h)} />
                  <path className="qz-chain-inner" d={curve(p, h)} />
                </g>
              );
            })}
          </svg>
          <ul className="qz-items">
            {ITEMS.map((it) => {
              const linked = !!links[it.id];
              const sel = selected === it.id;
              const result = verdict(it.id);
              const cls = [
                "qz-item",
                linked && "linked",
                sel && "sel",
                drag?.id === it.id && "lifting",
                result,
              ]
                .filter(Boolean)
                .join(" ");
              return (
                <li key={it.id}>
                  <button type="button" className={cls} aria-pressed={sel} disabled={locked} onPointerDown={(event) => startDrag(event, it.id)} onClick={() => tapItem(it.id)}>
                  <span className="qz-item-ic">
                    <Icon name={it.icon} className="ic" />
                  </span>
                  <span className="qz-item-t">{it.text}</span>
                  <span className="qz-item-v">
                    {result === "right" && <Icon name="ic-check" className="ic" />}
                    {result === "wrong" && <Icon name="ic-x" className="ic" />}
                  </span>
                  <span className="qz-port" ref={(el) => { itemPortRefs.current[it.id] = el; }} />
                  </button>
                </li>
              );
            })}
          </ul>
          <div className="qz-hubs">
            {HUBS.map((h) => {
              const count = Object.values(links).filter((b) => b === h.key).length;
              const cls = ["qz-hub", h.key, (!!selected || !!drag) && !locked && "ready", drag?.over === h.key && "over", count && "has"].filter(Boolean).join(" ");
              return (
                <button key={h.key} type="button" className={cls} data-hub={h.key} disabled={locked} onClick={() => selected && link(selected, h.key)}>
                  <span className="qz-port hub" ref={(el) => { hubPortRefs.current[h.key] = el; }} />
                  <span className="qz-hub-ic">
                    <Icon name={h.icon} className="ic" />
                  </span>
                  <span className="qz-hub-name">{h.label}</span>
                  <span className="qz-hub-hint">{h.hint}</span>
                  <span className="qz-hub-count">{count} linked</span>
                </button>
              );
            })}
          </div>
        </div>
        {marks && !checking && (
          <div className={`qz-result ${passed ? "good" : "mixed"}`}>
            <div className="qz-verdict">
              {passed ? "All correct!" : `${right} of ${ITEMS.length} correct`}
            </div>
            <p>{passed ? "Well done – you understand the internet components." : "Try again – adjust the wrong links."}</p>
          </div>
        )}
        <div className="qz-actions">
          <button type="button" className="qz-btn ghost" onClick={reset} disabled={(!linkedCount && !marks) || checking}>
            <Icon name="ic-replay" className="ic" /> Reset
          </button>
          {!marks && <button type="button" className="qz-btn" onClick={check} disabled={!allLinked}>Check <Icon name="ic-check" className="ic" /></button>}
          {marks && !passed && !checking && <button type="button" className="qz-btn" onClick={retry}>Relink the incorrect cards</button>}
        </div>
        </section>
      </div>
      </main>
      <footer className="qz-foot">
        <Link href={stageHref({ id: topicId }, "game")} className="btn qz-back">
          <Icon name="ic-arrow-l" size={14} style={{ stroke: "currentColor" }} />Back to game
        </Link>
        {passed ? (
          <StageContinue
            topicId={topicId}
            stage="quiz"
            href={continueHref}
            style={{ background: "linear-gradient(120deg,#1d4ed8,#1739a8)", color: "#fff" }}
          >
            Continue to Completion<Icon name="ic-arrow" size={15} style={{ stroke: "#fff" }} />
          </StageContinue>
        ) : (
          <span className="qz-lock">Sort all six correctly to finish the topic</span>
        )}
      </footer>
    </div>
  );
}
