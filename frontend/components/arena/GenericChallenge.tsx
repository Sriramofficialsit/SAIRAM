"use client";

import { useState } from "react";
import { apiFetch } from "@/lib/auth";
import { ChallengeFrame, type ChallengeMeta } from "./ChallengeFrame";

// Downloads go through apiFetch (session cookie + API base URL), then are
// saved from a blob, so a plain link to the API is never needed.
function Downloads({ meta }: { meta: ChallengeMeta }) {
  const [busy, setBusy] = useState("");
  const [error, setError] = useState("");

  const download = async (file: { name: string; url: string }) => {
    setBusy(file.name);
    setError("");
    try {
      const res = await apiFetch(file.url);
      if (!res.ok) throw new Error(`Could not download ${file.name}.`);
      const href = URL.createObjectURL(await res.blob());
      const a = document.createElement("a");
      a.href = href;
      a.download = file.name;
      a.click();
      URL.revokeObjectURL(href);
    } catch (e: any) {
      setError(e instanceof TypeError ? "Could not reach the arena server." : e.message);
    } finally {
      setBusy("");
    }
  };

  return (
    <div className="card" style={{ padding: 20 }}>
      <div className="eyebrow" style={{ marginBottom: 8 }}>Challenge files</div>
      {meta.files.length === 0 ? (
        <p style={{ fontSize: 13 }}>
          {meta.type === "simulated"
            ? "This challenge's interactive target isn't available in the browser yet."
            : "No files for this challenge: everything you need is in the description."}
        </p>
      ) : (
        <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
          {meta.files.map((f) => (
            <button key={f.name} type="button" className="nxl-btn" disabled={busy === f.name} onClick={() => download(f)}>
              {busy === f.name ? "Downloading…" : `Download ${f.name}`}
            </button>
          ))}
        </div>
      )}
      {error && <p style={{ color: "#b4323a", fontSize: 12.5, marginTop: 8 }}>{error}</p>}
    </div>
  );
}

/** Any challenge without its own screen in registry.ts. */
export function GenericChallenge({ slug }: { slug: string }) {
  return <ChallengeFrame slug={slug}>{(meta) => <Downloads meta={meta} />}</ChallengeFrame>;
}
