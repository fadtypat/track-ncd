import { createContext, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { api, setAuthBridge } from "../api/client";
import type { UserRole } from "../api/types";

export interface AuthSession {
  idToken: string;
  /** ใช้ต่ออายุ idToken อัตโนมัติ — session เก่าที่ไม่มีค่านี้จะต่ออายุไม่ได้ ต้อง login ใหม่เมื่อหมดอายุ */
  refreshToken?: string;
  userId: string;
  email: string;
  /** ใช้ซ่อนเมนูของผู้ดูแลระบบเท่านั้น (สิทธิ์จริงบังคับที่ backend) — session เก่าที่ไม่มีค่านี้ถือเป็นไม่ใช่ admin */
  userRole?: UserRole;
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
  // ค่าล่าสุดของ session สำหรับ api client (อ่านนอก render ได้ทันทีหลัง refresh โดยไม่รอ re-render)
  const sessionRef = useRef<AuthSession | null>(auth);
  sessionRef.current = auth;

  useEffect(() => {
    const store = (session: AuthSession | null) => {
      sessionRef.current = session;
      if (session) localStorage.setItem(STORAGE_KEY, JSON.stringify(session));
      else localStorage.removeItem(STORAGE_KEY);
      setAuth(session);
    };
    let inflight: Promise<string | null> | null = null;

    setAuthBridge({
      getIdToken: () => sessionRef.current?.idToken ?? null,
      // single-flight: หลาย request ที่ได้ 401 พร้อมกันใช้การต่ออายุครั้งเดียวกัน (refresh token อาจถูกหมุนเปลี่ยนค่า)
      refresh: () => {
        const current = sessionRef.current;
        if (!current?.refreshToken) return Promise.resolve(null);
        inflight ??= api
          .refreshToken(current.refreshToken)
          .then((r) => {
            store({ ...current, idToken: r.idToken, refreshToken: r.refreshToken });
            return r.idToken;
          })
          .catch((err: unknown) => {
            // refresh token ใช้ไม่ได้จริง (401) -> ออกจากระบบ; ถ้าแค่เชื่อมต่อไม่ได้ให้คง session ไว้ลองใหม่ภายหลัง
            if (err instanceof Error && "status" in err && (err as { status: number }).status === 401) store(null);
            return null;
          })
          .finally(() => {
            inflight = null;
          });
        return inflight;
      },
    });
    return () => setAuthBridge(null);
  }, []);

  const value = useMemo<AuthContextValue>(
    () => ({
      auth,
      login: (session) => {
        sessionRef.current = session;
        localStorage.setItem(STORAGE_KEY, JSON.stringify(session));
        setAuth(session);
      },
      logout: () => {
        sessionRef.current = null;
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
