import { useEffect, useRef } from "react";
import "./simulationFeedback.css";

function createLog() {
  const section = document.createElement("section");
  section.className = "network-event-log";
  section.setAttribute("aria-label", "Simulation event log");
  const header = document.createElement("header");
  const live = document.createElement("span");
  live.textContent = "Live";
  header.append("Event log", live);
  const list = document.createElement("ol");
  section.append(header, list);
  const start = performance.now();
  let previous = "";
  function record(value: string) {
    const message = value.trim();
    if (!message || message === previous) return;
    previous = message;
    const entry = document.createElement("li");
    const stamp = document.createElement("time");
    stamp.textContent = "+" + ((performance.now() - start) / 1000).toFixed(1) + "s ";
    entry.append(stamp, message);
    const followLatest = list.scrollHeight - list.clientHeight - list.scrollTop <= 2;
    list.append(entry);
    if (list.children.length > 8) list.firstElementChild?.remove();
    if (followLatest) list.scrollTop = list.scrollHeight;
  }
  return { section, record };
}

// A supplementary log can use spare sidebar space without lengthening the lesson.
function fitSidebarLog(sidebar: Element, slot: HTMLElement, panel: HTMLElement) {
  const visualization = sidebar.previousElementSibling;
  if (!visualization) return () => {};
  const cards = Array.from(sidebar.children).filter(card => card !== slot);

  function fit() {
    const style = getComputedStyle(sidebar);
    const gap = parseFloat(style.rowGap) || 0;
    const occupied = cards.reduce((height, card) => {
      const cardStyle = getComputedStyle(card);
      if (cardStyle.display === "none") return height;
      return height + card.getBoundingClientRect().height + gap
        + (parseFloat(cardStyle.marginTop) || 0) + (parseFloat(cardStyle.marginBottom) || 0);
    }, 0);
    const left = visualization!.getBoundingClientRect();
    const right = sidebar.getBoundingClientRect();
    const available = left.bottom - right.top - occupied
      - (parseFloat(style.paddingTop) || 0) - (parseFloat(style.paddingBottom) || 0);
    const fits = right.left >= left.right - 1 && available >= parseFloat(getComputedStyle(panel).height);

    slot.style.display = fits
      ? "" : "none";
  }
  const observer = new ResizeObserver(fit);
  for (const element of [visualization, ...cards]) observer.observe(element);

  window.addEventListener("resize", fit);
  fit();
  return () => { observer.disconnect(); window.removeEventListener("resize", fit); };
}

export function observeSimulationLog(sidebar: Element, source: Element) {
  const log = createLog();
  sidebar.append(log.section);
  const stopFit = fitSidebarLog(sidebar, log.section, log.section);
  const update = () => log.record(source.textContent || "");
  const observer = new MutationObserver(update);
  observer.observe(source, { childList: true, characterData: true, subtree: true });
  update();
  return () => { stopFit(); observer.disconnect(); log.section.remove(); };
}

export function SimulationLog({ event, stableVisibility = false }: { event: string; stableVisibility?: boolean }) {
  const host = useRef<HTMLDivElement>(null);
  const log = useRef<ReturnType<typeof createLog> | null>(null);
  useEffect(() => {
    const panel = createLog();
    log.current = panel;
    const slot = host.current!;
    slot.append(panel.section);
    const stopFit = stableVisibility ? undefined : fitSidebarLog(slot.parentElement!, slot, panel.section);
    return () => { stopFit?.(); panel.section.remove(); log.current = null; };
  }, [stableVisibility]);
  useEffect(() => { log.current?.record(event); }, [event]);
  return <div ref={host} className={stableVisibility ? "network-log-fixed" : undefined} />;
}
