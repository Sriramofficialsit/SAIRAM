"use client";

import { useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import OtpInput, { OTP_LENGTH } from "@/components/OtpInput";
import { apiFetch, UNREACHABLE_MESSAGE } from "@/lib/auth";
import { setStoredAdmin } from "@/lib/admin";
import { s } from "@/lib/style";

// /admin/login: password, then the 6-digit code emailed to the admin
// (POST /api/admin/login, then /api/admin/verify-login-otp, which sets the
// httpOnly admin session cookie). Returns to ?next= (an /admin page).

const safeNext = (next: string | null) => (next && /^\/admin(\/|$)/.test(next) && !next.startsWith("//") ? next : "/admin/ctf");

export default function AdminLoginScreen() {
  const router = useRouter();
  const next = safeNext(useSearchParams().get("next"));
  const [step, setStep] = useState<"credentials" | "otp">("credentials");
  const [emailOrUsername, setEmailOrUsername] = useState("");
  const [password, setPassword] = useState("");
  const [loginToken, setLoginToken] = useState("");
  const [otp, setOtp] = useState<string[]>(Array(OTP_LENGTH).fill(""));
  const [error, setError] = useState("");
  const [info, setInfo] = useState("");
  const [busy, setBusy] = useState(false);

  const post = async (path: string, body: unknown) => {
    const res = await apiFetch(path, { method: "POST", body: JSON.stringify(body) });
    return { ok: res.ok, data: await res.json().catch(() => ({})) };
  };

  const submitPassword = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    setBusy(true);
    try {
      const { ok, data } = await post("/api/admin/login", { emailOrUsername: emailOrUsername.trim(), password });
      if (!ok) return setError(data.message || "Sign-in failed");
      setLoginToken(data.loginToken);
      setOtp(Array(OTP_LENGTH).fill(""));
      setInfo(data.message || "A code was sent to your email.");
      setStep("otp");
    } catch {
      setError(UNREACHABLE_MESSAGE);
    } finally {
      setBusy(false);
    }
  };

  const submitOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    if (otp.some((d) => !d)) return setError("Enter the 6-digit code");
    setError("");
    setBusy(true);
    try {
      const { ok, data } = await post("/api/admin/verify-login-otp", { loginToken, otp: otp.join("") });
      if (!ok) return setError(data.message || "That code didn't work");
      setStoredAdmin(data.admin);
      router.push(next);
    } catch {
      setError(UNREACHABLE_MESSAGE);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div style={s(`min-height:100vh;display:flex;align-items:center;justify-content:center;padding:24px;background:linear-gradient(180deg,#1b1030,#150f23)`)}>
      <div style={s(`width:100%;max-width:400px;padding:28px;background:#fff;border-radius:18px;box-shadow:0 30px 80px -30px rgba(0,0,0,.6)`)}>
        <div style={s(`display:flex;align-items:center;gap:10px;margin-bottom:18px`)}>
          <img src="/logo.png" alt="CyberThulir logo" style={s(`width:34px;height:34px;object-fit:contain`)} />
          <div>
            <div className="disp" style={s(`font-weight:700;font-size:15px`)}>CyberThulir</div>
            <div style={s(`font-size:9px;font-weight:700;letter-spacing:.5px;color:#7c3aed`)}>ADMIN PORTAL</div>
          </div>
        </div>

        {step === "credentials" ? (
          <form onSubmit={submitPassword} style={s(`display:flex;flex-direction:column;gap:12px`)}>
            <h1 className="disp" style={s(`font-size:20px;font-weight:600`)}>Admin sign-in</h1>
            <label style={s(`font-size:12px;font-weight:600;color:#4a3d6b`)}>
              Email or username
              <input className="in" style={s(`margin-top:6px`)} value={emailOrUsername} onChange={(e) => setEmailOrUsername(e.target.value)} autoComplete="username" required />
            </label>
            <label style={s(`font-size:12px;font-weight:600;color:#4a3d6b`)}>
              Password
              <input className="in" style={s(`margin-top:6px`)} type="password" value={password} onChange={(e) => setPassword(e.target.value)} autoComplete="current-password" required />
            </label>
            {error && <p role="alert" style={s(`font-size:12.5px;color:#b4323a`)}>{error}</p>}
            <button className="btn btn-v" type="submit" disabled={busy}>{busy ? "Checking…" : "Continue"}</button>
          </form>
        ) : (
          <form onSubmit={submitOtp} style={s(`display:flex;flex-direction:column;gap:12px`)}>
            <h1 className="disp" style={s(`font-size:20px;font-weight:600`)}>Enter your code</h1>
            <p style={s(`font-size:12.5px;color:#6a6480`)}>{info}</p>
            <OtpInput value={otp} onChange={setOtp} invalid={Boolean(error)} />
            {error && <p role="alert" style={s(`font-size:12.5px;color:#b4323a`)}>{error}</p>}
            <button className="btn btn-v" type="submit" disabled={busy}>{busy ? "Verifying…" : "Sign in"}</button>
            <button type="button" className="btn btn-g btn-s" onClick={() => { setStep("credentials"); setError(""); }}>Back</button>
          </form>
        )}
      </div>
    </div>
  );
}
