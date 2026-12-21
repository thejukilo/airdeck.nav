import { useState } from "react";
import { AUTH_AVAILABLE } from "../auth/supabase";
import { useAuth } from "../auth/useAuth";
import { useChartsEntitlement } from "../auth/useChartsEntitlement";

/** Airdeck account + charts-subscription status, shown on the dashboard. */
export function Account() {
  const { user, loading, signIn, signOut } = useAuth();
  const { entitled, loading: entLoading } = useChartsEntitlement(user?.id);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  if (!AUTH_AVAILABLE) return null;

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setErr(null);
    const { error } = await signIn(email.trim(), password);
    if (error) setErr(error);
    setBusy(false);
  };

  if (loading) return null;

  return (
    <section className="acct panel">
      {!user ? (
        <form className="acct-form" onSubmit={submit}>
          <h2 className="dash-card-title" style={{ margin: 0 }}>Airdeck account</h2>
          <p className="acct-hint">Sign in to access your club's downloadable charts.</p>
          <input
            className="aps-input"
            type="email"
            placeholder="Email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            autoComplete="username"
          />
          <input
            className="aps-input"
            type="password"
            placeholder="Password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            autoComplete="current-password"
          />
          {err && <div className="acct-err">{err}</div>}
          <button className="dash-secondary" disabled={busy || !email || !password}>
            {busy ? "Signing in…" : "Sign in"}
          </button>
        </form>
      ) : (
        <div className="acct-in">
          <div className="acct-row">
            <div>
              <div className="acct-email">{user.email}</div>
              <div className="acct-sub">
                {entLoading
                  ? "Checking subscription…"
                  : entitled
                    ? "Charts subscription active"
                    : "No charts subscription"}
              </div>
            </div>
            <span className={`acct-badge ${entitled ? "on" : ""}`}>
              {entitled ? "CHARTS" : "FREE"}
            </span>
          </div>
          {!entLoading && !entitled && (
            <p className="acct-hint">
              Ask your club admin to enable the Charts module in Airdeck to unlock
              downloadable airport charts.
            </p>
          )}
          <button className="acct-signout" onClick={signOut}>
            Sign out
          </button>
        </div>
      )}
    </section>
  );
}
