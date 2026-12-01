"use client";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Icon } from "@/components/Icon";
import { CountUp } from "@/components/leaderboard/RankParts";
import {
  CertApiError,
  certificateKindText,
  downloadCertificatePdf,
  fetchOverview,
  formatIssued,
  linkedInAddUrl,
  verifyUrl,
  type Certificate,
} from "@/lib/certificates";
import { eventHref, fetchEvents, type ArenaEvent } from "@/lib/arena";
import "@/components/leaderboard/leaderboard.css";
import "@/components/certificates/certs.css";

// /certificates: the learner's CTF Arena event certificates, events whose
// certificate score they reached but haven't claimed yet, and
// verify-by-serial. (Certification-track certificates aren't shown here.)

function Toast({ text, onDone }: { text: string; onDone: () => void }) {
  useEffect(() => {
    const t = setTimeout(onDone, 3200);
    return () => clearTimeout(t);
  }, [text, onDone]);
  return (
    <div className="set-toast" role="status">
      <Icon name="ic-check" size={16} />
      {text}
    </div>
  );
}

/** Download / share helpers shared by the showcase and the gallery */
function useCertActions(cert: Certificate, onToast: (t: string) => void) {
  const [busy, setBusy] = useState(false);
  const download = async () => {
    setBusy(true);
    try {
      await downloadCertificatePdf(cert.serial);
    } catch (e) {
      onToast(e instanceof Error ? e.message : "Couldn't download the certificate");
    } finally {
      setBusy(false);
    }
  };
  const share = async () => {
    const url = verifyUrl(cert.serial);
    const text = `I ${certificateKindText(cert).share} "${cert.trackTitle}" on CyberThulir.`;
    try {
      if (navigator.share) {
        await navigator.share({ title: cert.trackTitle, text, url });
        return;
      }
      await navigator.clipboard.writeText(url);
      onToast("Verification link copied");
    } catch {
      // share sheet dismissed
    }
  };
  return { busy, download, share };
}

/* ───────────── the latest certificate, drawn as paper ───────────── */
function Showcase({ cert, onToast }: { cert: Certificate; onToast: (t: string) => void }) {
  const { busy, download, share } = useCertActions(cert, onToast);
  const paper = useRef<HTMLDivElement>(null);

  // Gentle 3D tilt and a shine that follows the cursor
  const onMove = (e: React.MouseEvent<HTMLDivElement>) => {
    const el = paper.current;
    if (!el) return;
    const r = el.getBoundingClientRect();
    const x = (e.clientX - r.left) / r.width;
    const y = (e.clientY - r.top) / r.height;
    el.style.setProperty("--rx", `${(0.5 - y) * 8}deg`);
    el.style.setProperty("--ry", `${(x - 0.5) * 10}deg`);
    el.style.setProperty("--sx", `${x * 100}%`);
    el.style.setProperty("--sy", `${y * 100}%`);
  };
  const onLeave = () => {
    const el = paper.current;
    if (!el) return;
    el.style.setProperty("--rx", "0deg");
    el.style.setProperty("--ry", "0deg");
  };

  return (
    <section className="crt-show">
      <div className="crt-stage" onMouseMove={onMove} onMouseLeave={onLeave}>
        <div className="crt-paper" ref={paper}>
          <span className="crt-shine" aria-hidden="true" />
          <div className="crt-frame">
            <div className="crt-paper-top">
              <div className="crt-brand">
                <img src="/logo.png" alt="" />
                <span className="disp">CyberThulir</span>
              </div>
              <span className="crt-kind">CTF Arena</span>
            </div>
            <div className="crt-certifies">This certifies that</div>
            <div className="crt-holder disp">{cert.holderName}</div>
            <div className="crt-achieved">{certificateKindText(cert).achieved}</div>
            <div className="crt-title disp">{cert.trackTitle}</div>
            <div className="crt-paper-foot">
              <div><small>Serial</small><span className="mono">{cert.serial}</span></div>
              <div><small>Issued</small><span>{formatIssued(cert.issuedAt)}</span></div>
              {cert.score !== undefined && <div><small>Score</small><span>{cert.score} pts</span></div>}
            </div>
            <span className="crt-seal" aria-hidden="true">
              <span className="crt-seal-rays" />
              <Icon name="ic-award" size={26} />
            </span>
          </div>
        </div>
      </div>

      <div className="crt-show-side">
        <div className="crt-show-eyebrow"><Icon name="ic-star" size={14} />Latest certificate</div>
        <h2 className="disp">{cert.trackTitle}</h2>
        <p>Issued to <b>{cert.holderName}</b> on {formatIssued(cert.issuedAt)}{cert.score !== undefined ? ` with ${cert.score} points` : ""}. Anyone can check it with the serial on the verification page.</p>
        <div className="crt-show-btns">
          <button type="button" className="btn btn-v" onClick={download} disabled={busy}><Icon name="ic-download" size={15} />{busy ? "Preparing…" : "Download PDF"}</button>
          <button type="button" className="btn btn-g" onClick={share}>Share</button>
          <a className="btn btn-g" href={linkedInAddUrl(cert)} target="_blank" rel="noopener noreferrer">Add to LinkedIn</a>
        </div>
        <Link href={`/verify?serial=${encodeURIComponent(cert.serial)}`} className="crt-verify-link"><Icon name="ic-shield" size={14} />Open the verification page <Icon name="ic-arrow" size={13} /></Link>
      </div>
    </section>
  );
}

function EmptyShowcase() {
  return (
    <section className="crt-show empty">
      <div className="crt-stage">
        <div className="crt-paper ghost">
          <div className="crt-frame">
            <div className="crt-ghost-lines" aria-hidden="true"><i /><i /><i className="w" /><i /></div>
            <span className="crt-seal" aria-hidden="true"><span className="crt-seal-rays" /><Icon name="ic-lock" size={24} /></span>
          </div>
        </div>
      </div>
      <div className="crt-show-side">
        <div className="crt-show-eyebrow"><Icon name="ic-award" size={14} />No certificates yet</div>
        <h2 className="disp">Your first CTF certificate will appear here</h2>
        <p>Reach the certificate score in a CTF Arena event, then claim your certificate on the event page.</p>
        <div className="crt-show-btns">
          <Link href="/ctf" className="btn btn-v"><Icon name="ic-swords" size={15} />CTF events</Link>
        </div>
      </div>
    </section>
  );
}

/* ───────────── one certificate in the collection ───────────── */
function CertTile({ cert, index, onToast }: { cert: Certificate; index: number; onToast: (t: string) => void }) {
  const { busy, download, share } = useCertActions(cert, onToast);
  const revoked = cert.status === "revoked";
  return (
    <article className={`crt-tile event${revoked ? " revoked" : ""}`} style={{ ["--i" as string]: Math.min(index, 10) }}>
      <div className="crt-tile-top">
        <span className="crt-tile-ribbon"><Icon name="ic-flag" size={18} /></span>
        <span className={`crt-chip ${revoked ? "no" : "info"}`}>{revoked ? "Revoked" : "CTF event"}</span>
      </div>
      <h3 className="disp">{cert.trackTitle}</h3>
      <div className="crt-tile-meta">
        <span className="mono">{cert.serial}</span>
        <span>{formatIssued(cert.issuedAt)}{cert.score !== undefined ? ` · ${cert.score} pts` : ""}</span>
      </div>
      {!revoked && (
        <div className="crt-tile-btns">
          <button type="button" className="btn btn-v btn-s" onClick={download} disabled={busy}><Icon name="ic-download" size={13} />{busy ? "…" : "PDF"}</button>
          <Link className="btn btn-g btn-s" href={`/verify?serial=${encodeURIComponent(cert.serial)}`}>Verify</Link>
          <button type="button" className="crt-icon-btn" onClick={share} aria-label="Share"><Icon name="ic-arrow" size={14} /></button>
        </div>
      )}
    </article>
  );
}

function Skeleton() {
  return (
    <div className="crt-skel" aria-busy="true" aria-label="Loading certificates">
      <i className="big" />
      <div><i /><i /><i /></div>
    </div>
  );
}

/* ───────────── page ───────────── */
export default function CertificatesScreen() {
  const router = useRouter();
  const [certs, setCerts] = useState<Certificate[] | null>(null);
  const [events, setEvents] = useState<ArenaEvent[]>([]);
  const [error, setError] = useState<CertApiError | null>(null);
  const [toast, setToast] = useState("");
  const [serial, setSerial] = useState("");

  const load = useCallback(async () => {
    setError(null);
    try {
      const overview = await fetchOverview();
      setCerts([...(overview.events || [])].sort((a, b) => b.issuedAt.localeCompare(a.issuedAt)));
    } catch (e) {
      setError(e instanceof CertApiError ? e : new CertApiError(0, "Something went wrong"));
    }
    // Events whose certificate score was reached but not claimed (best effort)
    fetchEvents().then(setEvents).catch(() => setEvents([]));
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const clearToast = useCallback(() => setToast(""), []);

  const valid = useMemo(() => (certs || []).filter((c) => c.status === "valid"), [certs]);
  const featured = valid[0] || null;
  const claimable = events.filter((e) => e.reachedMinScore && !e.certificate);
  const bestScore = valid.reduce((m, c) => Math.max(m, c.score || 0), 0);

  const submitVerify = (e: React.FormEvent) => {
    e.preventDefault();
    if (serial.trim()) router.push(`/verify?serial=${encodeURIComponent(serial.trim().toUpperCase())}`);
  };

  return (
    <div data-screen className="crt">
      {/* ─── hero ─── */}
      <header className="lb-hero crt-hero">
        <div className="lb-hero-bg" aria-hidden="true">
          <i className="o1" /><i className="o2" /><i className="o3" />
          <span className="lb-hero-grid" />
          {Array.from({ length: 12 }, (_, i) => (
            <b key={i} style={{ ["--x" as string]: `${(i * 41 + 9) % 100}%`, ["--y" as string]: `${(i * 57 + 13) % 100}%`, ["--t" as string]: `${(i % 5) * 0.6}s` }} />
          ))}
        </div>
        <div className="lb-hero-copy">
          <div className="lb-hero-eyebrow"><Icon name="ic-award" size={14} /><span>CTF Arena</span></div>
          <h1 className="disp">Certifi<span>cates</span></h1>
          <p>Verifiable certificates from CTF Arena events. Anyone can check a serial at <Link href="/verify" className="crt-hero-link">/verify</Link>.</p>
        </div>
        <div className="lb-hero-stats">
          <div><span className="disp"><CountUp value={valid.length} /></span><small>earned</small></div>
          <div><span className="disp"><CountUp value={bestScore} /></span><small>best score</small></div>
          <div className={claimable.length ? "mine" : ""}><span className="disp"><CountUp value={claimable.length} /></span><small>ready to claim</small></div>
        </div>
      </header>

      {error ? (
        <div className="crt-error" role="alert">
          <Icon name="ic-x" size={18} />
          <p>{error.message}</p>
          {error.status === 401
            ? <Link className="btn btn-v btn-s" href="/login">Sign in</Link>
            : <button className="btn btn-v btn-s" onClick={load}>Try again</button>}
        </div>
      ) : !certs ? (
        <Skeleton />
      ) : (
        <>
          {featured ? <Showcase cert={featured} onToast={setToast} /> : <EmptyShowcase />}

          <div className="crt-grid">
            <div className="crt-main">
              {/* unclaimed */}
              {claimable.length > 0 && (
                <section className="crt-sec">
                  <div className="crt-sec-h"><h2 className="disp">Ready to claim</h2><span className="crt-sec-sub">You reached the certificate score</span></div>
                  <div className="crt-claims">
                    {claimable.map((e, i) => (
                      <Link key={e.id} href={eventHref(e.id)} className="crt-claim" style={{ ["--i" as string]: i }}>
                        <span className="crt-claim-ic"><Icon name="ic-award" size={20} /></span>
                        <span className="crt-claim-t">
                          <b className="disp">{e.title}</b>
                          <small>{e.myScore} pts · certificate at {e.minScore}</small>
                        </span>
                        <span className="btn btn-v btn-s">Claim <Icon name="ic-arrow" size={13} /></span>
                      </Link>
                    ))}
                  </div>
                </section>
              )}

              {/* collection */}
              {certs.length > 0 && (
                <section className="crt-sec">
                  <div className="crt-sec-h"><h2 className="disp">Your CTF certificates</h2><span className="crt-sec-sub">{certs.length} certificate{certs.length === 1 ? "" : "s"}</span></div>
                  <div className="crt-gallery">
                    {certs.map((c, i) => <CertTile key={c.serial} cert={c} index={i} onToast={setToast} />)}
                  </div>
                </section>
              )}
            </div>

            <aside className="crt-rail">
              <form className="card crt-card crt-verify" onSubmit={submitVerify}>
                <span className="crt-verify-ic"><Icon name="ic-shield" size={20} /></span>
                <label htmlFor="verify-serial" className="disp">Verify a certificate</label>
                <p>Enter a serial to confirm it was issued by CyberThulir.</p>
                <div className="crt-verify-row">
                  <input id="verify-serial" className="in mono" placeholder="CT-XXXX-XXXX" value={serial} onChange={(e) => setSerial(e.target.value)} maxLength={30} />
                  <button className="btn btn-v btn-s" disabled={!serial.trim()} aria-label="Verify"><Icon name="ic-search" size={15} /></button>
                </div>
              </form>

              <div className="card crt-card">
                <div className="eyebrow">How it works</div>
                <ol className="crt-steps">
                  {[
                    { icon: "ic-swords", t: "Compete in an event", d: "Reach the event's certificate score before it ends." },
                    { icon: "ic-award", t: "Claim it", d: "Enter your name on the event page. We issue a serial." },
                    { icon: "ic-download", t: "Download & share", d: "Get the PDF, share the link or add it to LinkedIn." },
                    { icon: "ic-shield", t: "Anyone can verify", d: "The serial proves it's genuine, online, any time." },
                  ].map((st, i) => (
                    <li key={st.t} style={{ ["--i" as string]: i }}>
                      <span className="crt-step-ic"><Icon name={st.icon} size={15} /></span>
                      <div><b>{st.t}</b><span>{st.d}</span></div>
                    </li>
                  ))}
                </ol>
              </div>
            </aside>
          </div>
        </>
      )}

      {toast && <Toast text={toast} onDone={clearToast} />}
    </div>
  );
}
