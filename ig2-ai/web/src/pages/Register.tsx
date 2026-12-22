import { useState, type FormEvent } from "react";
import { Link, useNavigate } from "react-router-dom";
import { useAuth } from "../auth/AuthContext";
import { errorMessage } from "../lib/format";

export default function Register() {
  const { register } = useAuth();
  const navigate = useNavigate();
  const [username, setUsername] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (password !== confirmPassword) {
      setError("Password and Confirm Password must match.");
      return;
    }
    setBusy(true);
    setError(null);
    try {
      await register(username.trim(), email.trim(), password);
      navigate("/quotes");
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="container narrow page">
      <div className="card auth-card">
        <h1>Create your account</h1>
        <p className="muted">
          Save quotes, manage policies and submit claims online. It only takes a minute.
        </p>
        <form onSubmit={submit} className="stack">
          <label className="field">
            <span>Username</span>
            <input
              value={username}
              onChange={(event) => setUsername(event.target.value)}
              autoComplete="username"
              autoFocus
              pattern="[A-Za-z0-9_]{3,30}"
              title="3–30 characters: letters, numbers or underscore"
              minLength={3}
              maxLength={30}
              aria-describedby="register-username-hint"
              required
            />
            <span className="field-hint" id="register-username-hint">
              3–30 characters: letters, numbers or underscore.
            </span>
          </label>
          <label className="field">
            <span>Email</span>
            <input
              type="email"
              value={email}
              onChange={(event) => setEmail(event.target.value)}
              autoComplete="email"
              maxLength={255}
              aria-describedby="register-email-hint"
              required
            />
            <span className="field-hint" id="register-email-hint">
              Add a valid email address for your account.
            </span>
          </label>
          <label className="field">
            <span>Password</span>
            <input
              type="password"
              value={password}
              onChange={(event) => setPassword(event.target.value)}
              autoComplete="new-password"
              pattern="(?=.*[A-Za-z])(?=.*[0-9]).{8,72}"
              title="8–72 characters with at least one letter and one number"
              minLength={8}
              maxLength={72}
              aria-describedby="register-password-hint"
              required
            />
            <span className="field-hint" id="register-password-hint">
              At least 8 characters, including a letter and a number.
            </span>
          </label>
          <label className="field">
            <span>Confirm password</span>
            <input
              type="password"
              value={confirmPassword}
              onChange={(event) => setConfirmPassword(event.target.value)}
              autoComplete="new-password"
              minLength={8}
              maxLength={72}
              required
            />
          </label>
          {error && <div className="alert alert-error">{error}</div>}
          <button className="btn btn-primary" type="submit" disabled={busy}>
            {busy ? "Creating…" : "Create account"}
          </button>
        </form>
        <p className="muted small">
          Already registered? <Link to="/login">Sign in</Link>
        </p>
      </div>
    </div>
  );
}
