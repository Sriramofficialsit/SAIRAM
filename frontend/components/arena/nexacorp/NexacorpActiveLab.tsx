"use client";

import { useEffect, useState } from "react";
import { ChallengeFrame, LabTabs, simApi, postJson } from "../ChallengeFrame";

const SLUG = "nexacorp-active" as const;

type ScanResult = { error?: string; message?: string; scanned: { start: number; end: number }; results: { port: number; status: string; service?: string }[] };

function formatScan(data: ScanResult) {
  if (!data.scanned) return "Error: " + (data.message || data.error || "scan failed");
  const { start, end } = data.scanned;
  if (!data.results.length) return `Scanned ports ${start}-${end}: no responsive ports found.`;
  return [
    `Scanned ports ${start}-${end}:`,
    "",
    ...data.results.map((r) => `${String(r.port).padEnd(6)} ${r.status.toUpperCase().padEnd(8)} ${r.service || ""}`),
  ].join("\n");
}

export default function NexacorpActiveLab() {
  const [top, setTop] = useState<"site" | "toolkit">("site");
  const [sub, setSub] = useState<"scan" | "connect">("scan");
  const [target, setTarget] = useState({ host: "…", ip: "…" });

  const [range, setRange] = useState({ start: "", end: "" });
  const [scanOut, setScanOut] = useState("Results will appear here.");

  const [port, setPort] = useState("");
  const [connectOut, setConnectOut] = useState("Results will appear here.");
  const [sshOpen, setSshOpen] = useState(false);
  const [creds, setCreds] = useState({ username: "", password: "" });
  const [sshMsg, setSshMsg] = useState("");
  const [files, setFiles] = useState<string[] | null>(null);
  const [cat, setCat] = useState<string | null>(null);

  useEffect(() => {
    simApi(SLUG, "/target").then((t) => t.host && setTarget(t)).catch(() => {});
  }, []);

  const scan = async (query: string) => {
    setScanOut("Scanning...");
    try {
      setScanOut(formatScan(await simApi<ScanResult>(SLUG, "/scan?" + query)));
    } catch (e: any) {
      setScanOut("Error: " + e.message);
    }
  };

  const connect = async (e: React.FormEvent) => {
    e.preventDefault();
    setSshOpen(false);
    setFiles(null);
    setCat(null);
    setSshMsg("");
    setCreds({ username: "", password: "" });
    setConnectOut("Connecting...");
    try {
      const d = await simApi(SLUG, "/connect?port=" + encodeURIComponent(port));
      setConnectOut(d.connected ? `Connected to port ${port} (${d.service})\n\n${d.banner}` : d.message);
      if (d.connected && d.sshLogin) setSshOpen(true);
    } catch (err: any) {
      setConnectOut("Error: " + err.message);
    }
  };

  const sshLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setSshMsg("Connecting...");
    const d = await simApi(SLUG, "/ssh/login", postJson(creds));
    if (!d.ok) {
      setSshMsg(d.message);
      return;
    }
    setSshMsg("Login successful. Files in home directory:");
    setFiles(d.files);
  };

  const readFile = async (name: string) => {
    setCat("Reading file...");
    const d = await simApi(SLUG, "/ssh/cat?file=" + encodeURIComponent(name));
    setCat(d.content || d.message);
  };

  return (
    <ChallengeFrame slug={SLUG}>
      <header className="nxl-topbar">
        <div className="nxl-logo">NX</div>
        <div className="nxl-brand">NexaCorp <b>Active Recon Lab</b></div>
        <span className="nxl-sim">Simulated environment</span>
      </header>

      <LabTabs
        className="nxl-toptabs"
        btnClass="nxl-top-btn"
        value={top}
        onChange={setTop}
        tabs={[{ key: "site", label: "Target Site" }, { key: "toolkit", label: "Attacker Toolkit" }]}
      />

      <main className="nxl-page">
        {top === "site" && (
          <section>
            <div className="nxl-target">
              <div><span>Target</span><b>{target.host}</b></div>
              <div><span>IP</span><b>{target.ip}</b></div>
              <div><span>Scope</span>This host only</div>
            </div>
            <div className="nxl-panel">
              <h2>Welcome to NexaCorp</h2>
              <p className="nxl-hint">
                NexaCorp builds software for regional logistics and freight companies. This is the company&apos;s public
                website. Use the Attacker Toolkit tab to research the organisation from the outside.
              </p>
            </div>
          </section>
        )}

        {top === "toolkit" && (
          <section>
            <LabTabs
              className="nxl-subtabs"
              btnClass="nxl-sub-btn"
              value={sub}
              onChange={setSub}
              tabs={[{ key: "scan", label: "Port Scanner" }, { key: "connect", label: "Banner Grabber" }]}
            />
            <div className="nxl-panel">
              {sub === "scan" && (
                <div>
                  <h2>Port Scanner</h2>
                  <p className="nxl-hint">Scan a port range on the target. Try the common-ports preset first, then consider whether a wider sweep might reveal more.</p>
                  <div className="nxl-form">
                    <button type="button" className="nxl-btn" onClick={() => scan("preset=common")}>Scan common ports (1-1024)</button>
                  </div>
                  <form
                    className="nxl-form"
                    onSubmit={(e) => {
                      e.preventDefault();
                      scan(`start=${encodeURIComponent(range.start)}&end=${encodeURIComponent(range.end)}`);
                    }}
                  >
                    <input type="number" placeholder="start port" min={1} max={65535} required value={range.start} onChange={(e) => setRange({ ...range, start: e.target.value })} />
                    <input type="number" placeholder="end port" min={1} max={65535} required value={range.end} onChange={(e) => setRange({ ...range, end: e.target.value })} />
                    <button type="submit">Scan range</button>
                  </form>
                  <pre className="nxl-term">{scanOut}</pre>
                </div>
              )}

              {sub === "connect" && (
                <div>
                  <h2>Banner Grabber</h2>
                  <p className="nxl-hint">Connect to a specific open port and read its service banner.</p>
                  <form className="nxl-form" onSubmit={connect}>
                    <input type="number" placeholder="port number" min={1} max={65535} required value={port} onChange={(e) => setPort(e.target.value)} />
                    <button type="submit">Connect</button>
                  </form>
                  <pre className="nxl-term">{connectOut}</pre>

                  {sshOpen && (
                    <div>
                      <form className="nxl-form" onSubmit={sshLogin}>
                        <input type="text" placeholder="username" autoComplete="off" value={creds.username} onChange={(e) => setCreds({ ...creds, username: e.target.value })} />
                        <input type="password" placeholder="password" autoComplete="off" value={creds.password} onChange={(e) => setCreds({ ...creds, password: e.target.value })} />
                        <button type="submit">Login</button>
                      </form>
                      <div className="nxl-hint">{sshMsg}</div>
                      {files && (
                        <div>
                          <div className="nxl-list">
                            {files.map((f) => (
                              <div
                                key={f}
                                className="nxl-card nxl-click"
                                tabIndex={0}
                                role="button"
                                onClick={() => readFile(f)}
                                onKeyDown={(e) => e.key === "Enter" && readFile(f)}
                              >
                                {f}
                              </div>
                            ))}
                          </div>
                          {cat !== null && <pre className="nxl-term" style={{ marginTop: 12 }}>{cat}</pre>}
                        </div>
                      )}
                    </div>
                  )}
                </div>
              )}
            </div>
          </section>
        )}
      </main>
    </ChallengeFrame>
  );
}
