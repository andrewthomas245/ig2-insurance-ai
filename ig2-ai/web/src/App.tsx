import { useEffect, useState, type ReactNode } from "react";
import { Navigate, NavLink, Route, Routes, useLocation, useNavigate } from "react-router-dom";
import { useAuth } from "./auth/AuthContext";
import type { Role } from "./api/types";
import About from "./pages/About";
import Admin from "./pages/Admin";
import ApplicationProcedure from "./pages/ApplicationProcedure";
import ClaimSuccess from "./pages/ClaimSuccess";
import Claims from "./pages/Claims";
import Contact from "./pages/Contact";
import Faqs from "./pages/Faqs";
import Home from "./pages/Home";
import Login from "./pages/Login";
import NewQuote from "./pages/NewQuote";
import Policies from "./pages/Policies";
import PolicyDetail from "./pages/PolicyDetail";
import PremiumCalculator from "./pages/PremiumCalculator";
import Product from "./pages/Product";
import QuoteDetail from "./pages/QuoteDetail";
import Quotes from "./pages/Quotes";
import Register from "./pages/Register";

function Protected({ children, role }: { children: ReactNode; role: Role }) {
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
  if (user.role !== role) {
    return <Navigate to={user.role === "ADMIN" ? "/admin" : "/quotes"} replace />;
  }
  return <>{children}</>;
}

function PublicOnly({ children }: { children: ReactNode }) {
  const { user, ready } = useAuth();
  if (!ready) {
    return (
      <div className="container page">
        <p className="muted">Loading…</p>
      </div>
    );
  }
  if (user) {
    return <Navigate to={user.role === "ADMIN" ? "/admin" : "/quotes"} replace />;
  }
  return <>{children}</>;
}

function NavBar() {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const [menuOpen, setMenuOpen] = useState(false);

  useEffect(() => {
    setMenuOpen(false);
  }, [location.pathname]);

  return (
    <header className="app-nav">
      <div className="container nav-inner">
        <NavLink to="/" className="brand">
          IG2<span>.</span> Insurance
        </NavLink>
        <button
          className="nav-toggle"
          type="button"
          aria-label={menuOpen ? "Close navigation" : "Open navigation"}
          aria-controls="primary-navigation"
          aria-expanded={menuOpen}
          onClick={() => setMenuOpen((open) => !open)}
        >
          <span />
          <span />
          <span />
        </button>
        <div
          className={`nav-menu${menuOpen ? " open" : ""}`}
          id="primary-navigation"
        >
          <nav className="nav-links">
            <NavLink to="/" end>
              Home
            </NavLink>
            <NavLink to="/about">About</NavLink>
            <NavLink to="/product">Product</NavLink>
            <NavLink to="/faqs">FAQs</NavLink>
            <NavLink to="/application-procedure">Application</NavLink>
            <NavLink to="/claims" end>
              Claims
            </NavLink>
            <NavLink to="/contact">Contact</NavLink>
            <NavLink to="/premium-calculator">Calculator</NavLink>
            {user?.role === "CUSTOMER" && (
              <>
                <NavLink to="/quotes">Quotes</NavLink>
                <NavLink to="/policies">Policies</NavLink>
              </>
            )}
            {user?.role === "ADMIN" && <NavLink to="/admin">Admin</NavLink>}
          </nav>
          <div className="nav-user">
            {user ? (
              <>
                <span className="muted">
                  {user.username}
                  {user.role === "ADMIN" ? " · Admin" : ""}
                </span>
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
          <Route path="/about" element={<About />} />
          <Route path="/product" element={<Product />} />
          <Route path="/faqs" element={<Faqs />} />
          <Route path="/application-procedure" element={<ApplicationProcedure />} />
          <Route path="/claims" element={<Claims />} />
          <Route path="/contact" element={<Contact />} />
          <Route path="/premium-calculator" element={<PremiumCalculator />} />
          <Route
            path="/login"
            element={
              <PublicOnly>
                <Login />
              </PublicOnly>
            }
          />
          <Route
            path="/register"
            element={
              <PublicOnly>
                <Register />
              </PublicOnly>
            }
          />
          <Route
            path="/admin"
            element={
              <Protected role="ADMIN">
                <Admin />
              </Protected>
            }
          />
          <Route
            path="/quotes"
            element={
              <Protected role="CUSTOMER">
                <Quotes />
              </Protected>
            }
          />
          <Route
            path="/quotes/:id"
            element={
              <Protected role="CUSTOMER">
                <QuoteDetail />
              </Protected>
            }
          />
          <Route
            path="/quotes/new"
            element={
              <Protected role="CUSTOMER">
                <NewQuote />
              </Protected>
            }
          />
          <Route
            path="/quotes/:id/edit"
            element={
              <Protected role="CUSTOMER">
                <NewQuote />
              </Protected>
            }
          />
          <Route
            path="/policies"
            element={
              <Protected role="CUSTOMER">
                <Policies />
              </Protected>
            }
          />
          <Route
            path="/policies/:id"
            element={
              <Protected role="CUSTOMER">
                <PolicyDetail />
              </Protected>
            }
          />
          <Route path="/claims/success" element={<Navigate to="/policies" replace />} />
          <Route
            path="/claims/success/:policyId"
            element={
              <Protected role="CUSTOMER">
                <ClaimSuccess />
              </Protected>
            }
          />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </main>
    </>
  );
}
