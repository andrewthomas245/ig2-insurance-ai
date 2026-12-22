import type { ReactNode } from "react";
import { Navigate, NavLink, Route, Routes, useNavigate } from "react-router-dom";
import { useAuth } from "./auth/AuthContext";
import Home from "./pages/Home";
import Login from "./pages/Login";
import NewQuote from "./pages/NewQuote";
import Policies from "./pages/Policies";
import Quotes from "./pages/Quotes";
import Register from "./pages/Register";

function Protected({ children }: { children: ReactNode }) {
  const { user, ready } = useAuth();
  if (!ready) {
    return (
      <div className="container page">
        <p className="muted">Loading…</p>
      </div>
    );
  }
  if (!user) {
    return <Navigate to="/login" replace />;
  }
  return <>{children}</>;
}

function NavBar() {
  const { user, logout } = useAuth();
  const navigate = useNavigate();

  return (
    <header className="app-nav">
      <div className="container nav-inner">
        <NavLink to="/" className="brand">
          IG2<span>.</span> Insurance
        </NavLink>
        <nav className="nav-links">
          <NavLink to="/" end>
            Home
          </NavLink>
          {user && <NavLink to="/quotes">Quotes</NavLink>}
          {user && <NavLink to="/policies">Policies</NavLink>}
        </nav>
        <div className="nav-user">
          {user ? (
            <>
              <span className="muted">{user.username}</span>
              <button
                className="btn btn-ghost"
                type="button"
                onClick={() => {
                  logout();
                  navigate("/");
                }}
              >
                Sign out
              </button>
            </>
          ) : (
            <>
              <NavLink className="btn btn-ghost" to="/login">
                Sign in
              </NavLink>
              <NavLink className="btn btn-primary" to="/register">
                Get started
              </NavLink>
            </>
          )}
        </div>
      </div>
    </header>
  );
}

export default function App() {
  return (
    <>
      <NavBar />
      <main>
        <Routes>
          <Route path="/" element={<Home />} />
          <Route path="/login" element={<Login />} />
          <Route path="/register" element={<Register />} />
          <Route
            path="/quotes"
            element={
              <Protected>
                <Quotes />
              </Protected>
            }
          />
          <Route
            path="/quotes/new"
            element={
              <Protected>
                <NewQuote />
              </Protected>
            }
          />
          <Route
            path="/quotes/:id/edit"
            element={
              <Protected>
                <NewQuote />
              </Protected>
            }
          />
          <Route
            path="/policies"
            element={
              <Protected>
                <Policies />
              </Protected>
            }
          />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </main>
    </>
  );
}
