import { useEffect, useRef, useState } from "react";
import "../visualize-actions.css";
import "./playbackSpeed.css";

export class PlaybackClock {
  rate = 1;
  private realStart = 0;
  private simulationStart = 0;

  now = () => this.simulationStart + (performance.now() - this.realStart) * this.rate;

  setRate(rate: number) {
    const time = performance.now();
    this.simulationStart += (time - this.realStart) * this.rate;
    this.realStart = time;
    this.rate = rate;
  }

  frame = (callback: FrameRequestCallback) =>
    window.requestAnimationFrame(() => callback(this.now()));
}

export function mountSpeedControl(container: Element, clock: PlaybackClock) {
  const label = document.createElement("label");
  label.className = "network-playback-speed";
  const slider = document.createElement("input");
  slider.type = "range";
  slider.min = "0.5";
  slider.max = "4";
  slider.step = "0.5";
  slider.value = String(clock.rate);
  slider.setAttribute("aria-label", "Playback speed");
  const output = document.createElement("output");
  const updateLabel = () => {
    output.value = clock.rate + "×";
    slider.setAttribute("aria-valuetext", output.value);
  };
  slider.oninput = () => {
    clock.setRate(Number(slider.value));
    updateLabel();
  };
  updateLabel();
  label.append("Speed", slider, output);
  container.append(label);
  return () => label.remove();
}

export function usePlaybackClock() {
  return useState(() => new PlaybackClock())[0];
}

export function SpeedControl({ clock }: { clock: PlaybackClock }) {
  const host = useRef<HTMLSpanElement>(null);
  useEffect(() => {
    if (host.current) return mountSpeedControl(host.current, clock);
  }, [clock]);
  return <span className="network-speed-slot" ref={host} />;
}
