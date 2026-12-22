import { useEffect, useRef, useState, type ReactNode } from "react";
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

interface NavItem {
  to: string;
  label: string;
  end?: boolean;
}

const PUBLIC_NAV_GROUPS: { label: string; links: NavItem[] }[] = [
  {
    label: "Insurance",
    links: [
      { to: "/product", label: "Product" },
      { to: "/premium-calculator", label: "Premium Calculator" },
      { to: "/application-procedure", label: "Application Procedures" }
    ]
  },
  {
    label: "Resources",
    links: [
      { to: "/about", label: "About" },
      { to: "/faqs", label: "FAQs" },
      { to: "/claims", label: "Claim Procedures", end: true },
      { to: "/contact", label: "Contact" }
    ]
  }
];

function isActivePath(pathname: string, to: string, end?: boolean): boolean {
  return pathname === to || (!end && pathname.startsWith(`${to}/`));
}

function NavGroup({ label, links }: { label: string; links: NavItem[] }) {
  const [open, setOpen] = useState(false);
  const groupRef = useRef<HTMLDivElement>(null);
  const location = useLocation();
  const dropdownId = `nav-group-${label.toLowerCase().replace(/\s+/g, "-")}`;
  const groupActive = links.some((link) => isActivePath(location.pathname, link.to, link.end));

  useEffect(() => {
    setOpen(false);
  }, [location.pathname]);

  useEffect(() => {
    if (!open) {
      return;
    }

    function handlePointerDown(event: MouseEvent) {
      if (groupRef.current && !groupRef.current.contains(event.target as Node)) {
        setOpen(false);
      }
    }

    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") {
        setOpen(false);
        groupRef.current?.querySelector<HTMLButtonElement>(".nav-group-toggle")?.focus();
      }
    }

    document.addEventListener("mousedown", handlePointerDown);
    document.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("mousedown", handlePointerDown);
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, [open]);

  return (
    <div className={`nav-group${open ? " open" : ""}`} ref={groupRef}>
      <button
        type="button"
        className={`nav-group-toggle${groupActive ? " active" : ""}`}
        aria-expanded={open}
        aria-controls={dropdownId}
        onClick={() => setOpen((current) => !current)}
      >
        {label}
        <span className="nav-caret" aria-hidden="true">
          ▾
        </span>
      </button>
      {open && (
        <div className="nav-dropdown" id={dropdownId}>
          {links.map((link) => (
            <NavLink key={link.to} to={link.to} end={link.end} onClick={() => setOpen(false)}>
              {link.label}
            </NavLink>
          ))}
        </div>
      )}
    </div>
  );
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
            {PUBLIC_NAV_GROUPS.map((group) => (
              <NavGroup key={group.label} label={group.label} links={group.links} />
            ))}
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
