import { adminConfigured } from "@/lib/auth";
import { login } from "@/app/admin/actions";

const errors: Record<string, string> = {
  bad: "That password did not match.",
  wait: "Too many attempts. Please wait a few minutes.",
  setup: "Admin is not set up yet. Add ADMIN_PASSWORD and SESSION_SECRET to your environment variables.",
};

export default function AdminLogin({ error, next = "/admin", title = "Sign in" }: { error?: string; next?: string; title?: string }) {
  return (
    <div className="narrow" style={{ maxWidth: 480 }}>
      <p className="eyebrow">Admin</p>
      <h1>{title}</h1>
      {!adminConfigured() && (
        <div className="notice">
          Admin is not set up yet. Add <span className="mono">ADMIN_PASSWORD</span> and{" "}
          <span className="mono">SESSION_SECRET</span> to your environment variables, then restart.
        </div>
      )}
      {error && errors[error] && (
        <div className="notice" role="alert" style={{ borderColor: "var(--danger)" }}>
          {errors[error]}
        </div>
      )}
      <form action={login}>
        <input type="hidden" name="next" value={next} />
        <div className="field">
          <label htmlFor="pw">Password</label>
          <input id="pw" name="password" type="password" autoComplete="current-password" required />
        </div>
        <div className="field">
          <label className="check-label">
            <input type="checkbox" name="remember" defaultChecked={next === "/admin/dashboard"} />
            Keep me signed in on this device for 30 days
          </label>
        </div>
        <button className="btn" type="submit">
          Sign in
        </button>
      </form>
    </div>
  );
}
