import { createContext, useContext, useMemo, useState, type ReactNode } from "react";

export interface AuthSession {
  idToken: string;
  userId: string;
  email: string;
}

interface AuthContextValue {
  auth: AuthSession | null;
  login: (session: AuthSession) => void;
  logout: () => void;
}

const STORAGE_KEY = "trackncd.auth";

const AuthContext = createContext<AuthContextValue | null>(null);

function readStoredAuth(): AuthSession | null {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    return raw ? (JSON.parse(raw) as AuthSession) : null;
  } catch {
    return null;
  }
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [auth, setAuth] = useState<AuthSession | null>(() => readStoredAuth());

  const value = useMemo<AuthContextValue>(
    () => ({
      auth,
      login: (session) => {
        localStorage.setItem(STORAGE_KEY, JSON.stringify(session));
        setAuth(session);
      },
      logout: () => {
        localStorage.removeItem(STORAGE_KEY);
        setAuth(null);
      },
    }),
    [auth]
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error("useAuth ต้องถูกเรียกภายใน AuthProvider เท่านั้น");
  return ctx;
}
