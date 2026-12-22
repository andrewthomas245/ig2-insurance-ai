import { useQueryClient } from "@tanstack/react-query";
import {
  createContext,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode
} from "react";
import { api, hasToken, setToken } from "../api/client";
import type { User } from "../api/types";

interface AuthValue {
  user: User | null;
  ready: boolean;
  login: (username: string, password: string) => Promise<User>;
  register: (username: string, email: string, password: string) => Promise<User>;
  logout: () => void;
}

const AuthContext = createContext<AuthValue | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const queryClient = useQueryClient();
  const [user, setUser] = useState<User | null>(null);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    if (!hasToken()) {
      setReady(true);
      return;
    }

    let cancelled = false;
    api
      .me()
      .then((me) => {
        if (!cancelled) {
          setUser(me);
        }
      })
      .catch(() => {
        setToken(null);
        queryClient.clear();
      })
      .finally(() => {
        if (!cancelled) {
          setReady(true);
        }
      });

    return () => {
      cancelled = true;
    };
  }, [queryClient]);

  const value = useMemo<AuthValue>(
    () => ({
      user,
      ready,
      login: async (username, password) => {
        const response = await api.login({ username, password });
        setToken(response.token);
        queryClient.clear();
        setUser(response.user);
        return response.user;
      },
      register: async (username, email, password) => {
        const response = await api.register({ username, email, password });
        setToken(response.token);
        queryClient.clear();
        setUser(response.user);
        return response.user;
      },
      logout: () => {
        setToken(null);
        setUser(null);
        queryClient.clear();
      }
    }),
    [user, ready, queryClient]
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthValue {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error("useAuth must be used inside AuthProvider");
  }
  return context;
}
