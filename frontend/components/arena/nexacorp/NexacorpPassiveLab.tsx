"use client";

import { useEffect, useState } from "react";
import { ChallengeFrame, LabTabs, simApi, postJson } from "../ChallengeFrame";

const SLUG = "nexacorp-passive" as const;

type Job = { title: string; company: string; location: string; type: string; posted: string; body: string };
type Person = { id: string; name: string; headline: string; location: string; about?: string; experience?: string[]; skills?: string[]; contact?: string };
type Paste = { id: string; title: string; author: string; date: string; syntax: string; views: number };
type Page =
  | { type: "site" }
  | { type: "error"; code: number; message: string }
  | { type: "login"; product: string; version: string }
  | { type: "dashboard"; jobs: { name: string; status: string }[] }
  | { type: "job"; name: string; builds: number[] }
  | { type: "console"; name: string; build: number; text: string };

type SubTab = "whois" | "dns" | "jobs" | "network" | "leaks";

const initials = (n: string) => n.split(" ").map((w) => w[0]).join("").slice(0, 2);
const shuffle = <T,>(arr: T[]) => {
  const a = arr.slice();
  for (let i = a.length - 1; i > 0; i--) {
    const k = Math.floor(Math.random() * (i + 1));
    [a[i], a[k]] = [a[k], a[i]];
  }
  return a;
};
const q = (s: string) => encodeURIComponent(s);
const onEnter = (fn: () => void) => (e: React.KeyboardEvent) => e.key === "Enter" && fn();

function parseAddr(raw: string) {
  raw = raw.trim().replace(/^https?:\/\//i, "");
  const i = raw.indexOf("/");
  return { host: (i < 0 ? raw : raw.slice(0, i)).toLowerCase(), path: i < 0 ? "/" : raw.slice(i) };
}

/* ---------------- Target Site: simulated browser ---------------- */
function Browser() {
  const [addr, setAddr] = useState("http://nexacorp.test/");
  const [host, setHost] = useState("nexacorp.test");
  const [page, setPage] = useState<Page>({ type: "site" });
  const [login, setLogin] = useState({ username: "", password: "" });
  const [loginMsg, setLoginMsg] = useState("");
  const [loading, setLoading] = useState(false);
  // Bumped on every navigation so the page re-renders visibly, even when
  // Go reloads the page already on screen
  const [visit, setVisit] = useState(0);

  const go = async (raw: string) => {
    const { host: h, path } = parseAddr(raw);
    if (!h) return;
    setAddr("http://" + h + path);
    setHost(h);
    setLoginMsg("");
    setLoading(true);
    try {
      setPage(await simApi<Page>(SLUG, `/browse?host=${q(h)}&path=${q(path)}`));
    } catch (e: any) {
      setPage({ type: "error", code: 0, message: e.message });
    } finally {
      setLoading(false);
      setVisit((v) => v + 1);
    }
  };

  const signIn = async (e: React.FormEvent) => {
    e.preventDefault();
    const r = await simApi(SLUG, "/login", postJson({ host, ...login }));
    if (r.ok) {
      setLogin({ username: "", password: "" });
      go(host + "/");
    } else setLoginMsg(r.message);
  };

  const Nav = ({ to, children }: { to: string; children: React.ReactNode }) => (
    <a className="nav" href="#" onClick={(e) => { e.preventDefault(); go(host + to); }}>{children}</a>
  );

  return (
    <section>
      <div className="nxl-target">
        <div><span>Target</span>NexaCorp</div>
        <div><span>Domain</span>nexacorp.test</div>
        <div><span>Scope</span>*.nexacorp.test</div>
      </div>
      <form className="nxl-form nxl-addr" onSubmit={(e) => { e.preventDefault(); go(addr); }}>
        <button type="button" className="nxl-btn ghost" title="Home" aria-label="Home" onClick={() => go("nexacorp.test/")}>⌂</button>
        <input value={addr} onChange={(e) => setAddr(e.target.value)} aria-label="Address bar" spellCheck={false} />
        <button type="submit" disabled={loading}>{loading ? "Loading…" : "Go"}</button>
      </form>

      <div key={visit} className={`nxl-view${loading ? " loading" : ""}`} aria-busy={loading}>
      {page.type === "site" ? (
        <div className="nxl-panel">
          <h2>Welcome to NexaCorp</h2>
          <p className="nxl-hint">
            NexaCorp builds software for regional logistics and freight companies. This is the company&apos;s public website.
            Use the Attacker Toolkit tab to research the organisation, and the address bar above to visit hosts you discover.
          </p>
          <h3>What we do</h3>
          <div className="nxl-grid3">
            <div className="nxl-card"><h3>Route Planner</h3><p>Plan multi-stop freight routes and cut empty miles.</p></div>
            <div className="nxl-card"><h3>Dock Scheduler</h3><p>Book dock slots and reduce truck wait times.</p></div>
            <div className="nxl-card"><h3>Customer Portal</h3><p>Real-time shipment tracking for your customers.</p></div>
          </div>
          <h3>Latest news</h3>
          <div className="nxl-list">
            <div className="nxl-card"><div className="nxl-meta">2026-06-10</div><p>NexaCorp opens a second office in Austin to support growing demand.</p></div>
            <div className="nxl-card"><div className="nxl-meta">2026-05-21</div><p>Customer Portal 4.0 launches with a redesigned tracking map.</p></div>
            <div className="nxl-card"><div className="nxl-meta">2026-04-02</div><p>NexaCorp named a regional finalist for logistics software of the year.</p></div>
          </div>
          <h3>Contact</h3>
          <p className="nxl-hint">Phone: +1 555-0100 · Austin, TX</p>
        </div>
      ) : (
        <div className="nxl-panel">
          {page.type === "error" && (
            <>
              <h2>{page.code ? page.code + " " : ""}{page.code === 404 ? "Not Found" : "Cannot reach this page"}</h2>
              <p className="nxl-hint">{page.message}</p>
            </>
          )}
          {page.type === "login" && (
            <>
              <h2>Sign in to {page.product}</h2>
              <form className="nxl-form col" onSubmit={signIn}>
                <input placeholder="Username" autoComplete="off" required value={login.username} onChange={(e) => setLogin({ ...login, username: e.target.value })} />
                <input type="password" placeholder="Password" autoComplete="off" required value={login.password} onChange={(e) => setLogin({ ...login, password: e.target.value })} />
                <button type="submit">Sign in</button>
              </form>
              <div className="nxl-hint">{loginMsg}</div>
              {page.version && <div className="nxl-meta">{page.product} {page.version}</div>}
            </>
          )}
          {page.type === "dashboard" && (
            <>
              <h2>Jenkins · Dashboard</h2>
              <div className="nxl-list">
                {page.jobs.map((j) => (
                  <div key={j.name} className="nxl-card"><Nav to={"/job/" + j.name}>{j.name}</Nav><div className="nxl-meta">{j.status}</div></div>
                ))}
              </div>
            </>
          )}
          {page.type === "job" && (
            <>
              <h2>{page.name}</h2>
              <Nav to="/">← Dashboard</Nav>
              <div className="nxl-list">
                {page.builds.map((n) => (
                  <div key={n} className="nxl-card">Build #{n} · <Nav to={`/job/${page.name}/${n}/console`}>Console output</Nav></div>
                ))}
              </div>
            </>
          )}
          {page.type === "console" && (
            <>
              <h2>{page.name} #{page.build} · Console</h2>
              <Nav to={"/job/" + page.name}>← Back</Nav>
              <pre className="nxl-term" style={{ marginTop: 12 }}>{page.text}</pre>
            </>
          )}
        </div>
      )}
      </div>
    </section>
  );
}

/* ---------------- Attacker Toolkit ---------------- */
function LookupTool({ path, title, hint, button }: { path: string; title: string; hint: React.ReactNode; button: string }) {
  const [domain, setDomain] = useState("");
  const [out, setOut] = useState("Results will appear here.");
  return (
    <div>
      <h2>{title}</h2>
      <p className="nxl-hint">{hint}</p>
      <form
        className="nxl-form"
        onSubmit={async (e) => {
          e.preventDefault();
          setOut("Querying...");
          try {
            setOut((await simApi(SLUG, `${path}?domain=${q(domain)}`)).raw);
          } catch (err: any) {
            setOut("Error: " + err.message);
          }
        }}
      >
        <input placeholder="e.g. nexacorp.test" required value={domain} onChange={(e) => setDomain(e.target.value)} />
        <button type="submit">{button}</button>
      </form>
      <pre className="nxl-term">{out}</pre>
    </div>
  );
}

function Jobs() {
  const [query, setQuery] = useState("");
  const [shownQuery, setShownQuery] = useState("");
  const [jobs, setJobs] = useState<Job[]>([]);
  const [open, setOpen] = useState<number[]>([]);

  const load = async (term: string) => {
    setJobs(shuffle(await simApi<Job[]>(SLUG, "/jobs?q=" + q(term))));
    setShownQuery(term);
    setOpen([]);
  };
  useEffect(() => { load(""); }, []);

  return (
    <div>
      <h2>Job Seeking Portal</h2>
      <p className="nxl-hint">Browse open positions from employers across the country.</p>
      <form className="nxl-form" onSubmit={(e) => { e.preventDefault(); load(query); }}>
        <input placeholder="Search by company, job title, keyword or location" value={query} onChange={(e) => setQuery(e.target.value)} />
        <button type="submit">Search jobs</button>
      </form>
      <div className="nxl-hint">
        {jobs.length} job{jobs.length === 1 ? "" : "s"}{shownQuery ? ` matching "${shownQuery}"` : ""}
      </div>
      <div className="nxl-list">
        {jobs.length === 0 && <p className="nxl-hint">No jobs found.</p>}
        {jobs.map((j, i) => {
          const isOpen = open.includes(i);
          const toggle = () => setOpen((o) => (isOpen ? o.filter((x) => x !== i) : [...o, i]));
          return (
            <div key={i} className={`nxl-card nxl-click nxl-post${isOpen ? " open" : ""}`} tabIndex={0} role="button" aria-expanded={isOpen} onClick={toggle} onKeyDown={onEnter(toggle)}>
              <div className="nxl-post-main">
                <h3>{j.title}</h3>
                <div className="nxl-meta">{j.company} · {j.location} · {j.type} · Posted {j.posted}</div>
                {isOpen && <p className="nxl-body">{j.body}</p>}
              </div>
              <span className="nxl-chev">▾</span>
            </div>
          );
        })}
      </div>
    </div>
  );
}

function Network() {
  const [query, setQuery] = useState("");
  const [people, setPeople] = useState<Person[]>([]);
  const [profile, setProfile] = useState<Person | null>(null);

  const load = async (term: string) => {
    setProfile(null);
    setPeople(await simApi<Person[]>(SLUG, "/people?q=" + q(term)));
  };
  const show = async (id: string) => setProfile(await simApi<Person>(SLUG, "/people/" + q(id)));
  useEffect(() => { load(""); }, []);

  return (
    <div>
      <div className="nxl-li-bar">
        <span className="nxl-li-logo">Link<b>Up</b></span>
        <form className="nxl-li-search" onSubmit={(e) => { e.preventDefault(); load(query); }}>
          <input placeholder="Search people, companies or titles" value={query} onChange={(e) => setQuery(e.target.value)} />
          <button type="submit">Search</button>
        </form>
      </div>
      {profile ? (
        <div className="nxl-profile">
          <button type="button" className="nxl-sub-btn" style={{ marginTop: 14 }} onClick={() => load(query)}>← Back to results</button>
          <div className="nxl-li-banner" />
          <div className="nxl-avatar big">{initials(profile.name)}</div>
          <h2>{profile.name}</h2>
          <div>{profile.headline}</div>
          <div className="nxl-meta">{profile.location}</div>
          <h3>About</h3>
          <p>{profile.about}</p>
          {!!profile.experience?.length && (
            <>
              <h3>Experience</h3>
              <ul>{profile.experience.map((x, i) => <li key={i}>{x}</li>)}</ul>
            </>
          )}
          {!!profile.skills?.length && (
            <>
              <h3>Skills</h3>
              <p>{profile.skills.join(" · ")}</p>
            </>
          )}
          {profile.contact && (
            <>
              <h3>Contact info</h3>
              <p>{profile.contact}</p>
            </>
          )}
        </div>
      ) : (
        <div className="nxl-list">
          {people.length === 0 && <p className="nxl-hint">No results. Try a different name or company.</p>}
          {people.map((p) => (
            <div key={p.id} className="nxl-card nxl-click nxl-li-card" tabIndex={0} role="button" onClick={() => show(p.id)} onKeyDown={onEnter(() => show(p.id))}>
              <div className="nxl-avatar">{initials(p.name)}</div>
              <div>
                <h3>{p.name}</h3>
                <div>{p.headline}</div>
                <div className="nxl-meta">{p.location}</div>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

function Pastes() {
  const [query, setQuery] = useState("");
  const [pastes, setPastes] = useState<Paste[]>([]);
  const [bodies, setBodies] = useState<Record<string, string>>({});
  const [open, setOpen] = useState<string[]>([]);

  const load = async (term: string) => {
    setPastes(shuffle(await simApi<Paste[]>(SLUG, "/pastes?q=" + q(term))));
    setOpen([]);
  };
  useEffect(() => { load(""); }, []);

  const toggle = async (id: string) => {
    if (open.includes(id)) {
      setOpen((o) => o.filter((x) => x !== id));
      return;
    }
    if (!bodies[id]) {
      const p = await simApi(SLUG, "/pastes/" + q(id));
      setBodies((b) => ({ ...b, [id]: p.body ?? p.message }));
    }
    setOpen((o) => [...o, id]);
  };

  return (
    <div>
      <h2>Public Paste Archive</h2>
      <p className="nxl-hint">Recent public pastes indexed from a third-party paste site. NexaCorp does not host or control this content.</p>
      <form className="nxl-form" onSubmit={(e) => { e.preventDefault(); load(query); }}>
        <input placeholder="Search pastes by title, author or text" value={query} onChange={(e) => setQuery(e.target.value)} />
        <button type="submit">Search</button>
      </form>
      <div className="nxl-list">
        {pastes.length === 0 && <p className="nxl-hint">No pastes found.</p>}
        {pastes.map((p) => {
          const isOpen = open.includes(p.id);
          return (
            <div key={p.id} className={`nxl-card nxl-click nxl-post${isOpen ? " open" : ""}`} tabIndex={0} role="button" aria-expanded={isOpen} onClick={() => toggle(p.id)} onKeyDown={onEnter(() => toggle(p.id))}>
              <div className="nxl-votes"><span>▲</span><b>{Math.max(1, Math.round(p.views / 12))}</b><span>▼</span></div>
              <div className="nxl-post-main">
                <h3>{p.title}</h3>
                <div className="nxl-meta">Posted by {p.author} · {p.date} · {p.syntax} · {p.views} views</div>
                {isOpen && <pre className="nxl-body">{bodies[p.id]}</pre>}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}

export default function NexacorpPassiveLab() {
  const [top, setTop] = useState<"site" | "toolkit">("site");
  const [sub, setSub] = useState<SubTab>("whois");
  // Remount a source each time its tab is picked, so lists reshuffle and reset like the original lab
  const [visit, setVisit] = useState(0);
  const pick = (k: SubTab) => { setSub(k); setVisit((v) => v + 1); };

  return (
    <ChallengeFrame slug={SLUG}>
      <header className="nxl-topbar">
        <div className="nxl-logo">NX</div>
        <div className="nxl-brand">NexaCorp <b>Recon Lab</b></div>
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
        {/* kept mounted so the browser keeps its page while you switch to the toolkit */}
        <div hidden={top !== "site"}><Browser /></div>

        {top === "toolkit" && (
          <section>
            <LabTabs
              className="nxl-subtabs"
              btnClass="nxl-sub-btn"
              value={sub}
              onChange={pick}
              tabs={[
                { key: "whois", label: "WHOIS Lookup" },
                { key: "dns", label: "DNS Zone" },
                { key: "jobs", label: "Job Seeking Portal" },
                { key: "network", label: "Professional Network" },
                { key: "leaks", label: "Public Paste Archive" },
              ]}
            />
            <div className="nxl-panel" key={sub + visit}>
              {sub === "whois" && (
                <LookupTool path="/whois" title="WHOIS Lookup" button="Lookup"
                  hint="Query public domain registration records. No connection is made to the target - this reads registry data only." />
              )}
              {sub === "dns" && (
                <LookupTool path="/dns" title="DNS Zone Lookup" button="Query"
                  hint={<>Enumerate DNS records for a domain, similar to <code>dig ANY</code>.</>} />
              )}
              {sub === "jobs" && <Jobs />}
              {sub === "network" && <Network />}
              {sub === "leaks" && <Pastes />}
            </div>
          </section>
        )}
      </main>
    </ChallengeFrame>
  );
}
