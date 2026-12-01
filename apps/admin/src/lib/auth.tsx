/**
 * Signed-in admin state.
 *
 * The JWT lives in localStorage; the admin's profile is loaded from
 * `/api/auth/me` with React Query, so any page can read it with `useAuth()`.
 */
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import { api, setUnauthorizedHandler, tokenStore } from "./api";
import type { Admin, AuthResponse } from "./types";

interface AuthContextValue {
  admin: Admin | null;
  /** True while the stored token is being checked on first load. */
  loading: boolean;
  login(email: string, password: string): Promise<void>;
  register(input: { businessName: string; name: string; email: string; password: string }): Promise<void>;
  /** Opens the shared public demo business (only when the API has DEMO_MODE on). */
  startDemo(): Promise<void>;
  logout(): void;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const queryClient = useQueryClient();
  const [token, setToken] = useState(tokenStore.get);

  const me = useQuery({
    queryKey: ["me", token],
    queryFn: () => api<{ admin: Admin }>("/api/auth/me").then((r) => r.admin),
    enabled: !!token,
    retry: false,
    staleTime: 60_000,
  });

  const signIn = useCallback(
    (result: AuthResponse) => {
      tokenStore.set(result.token);
      queryClient.setQueryData(["me", result.token], result.admin);
      setToken(result.token);
    },
    [queryClient],
  );

  const logout = useCallback(() => {
    tokenStore.set(null);
    setToken(null);
    queryClient.clear();
  }, [queryClient]);

  useEffect(() => {
    setUnauthorizedHandler(logout);
  }, [logout]);

  const value = useMemo<AuthContextValue>(
    () => ({
      admin: token ? (me.data ?? null) : null,
      loading: !!token && me.isPending,
      login: async (email, password) => {
        signIn(await api<AuthResponse>("/api/auth/login", { method: "POST", body: { email, password } }));
      },
      register: async (input) => {
        signIn(await api<AuthResponse>("/api/auth/register", { method: "POST", body: { ...input } }));
      },
      startDemo: async () => {
        signIn(await api<AuthResponse>("/api/auth/demo", { method: "POST" }));
      },
      logout,
    }),
    [token, me.data, me.isPending, signIn, logout],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextValue {
  const context = useContext(AuthContext);
  if (!context) throw new Error("useAuth must be used inside <AuthProvider>");
  return context;
}

/** The signed-in admin. Only use on pages behind the login guard. */
export function useAdmin(): Admin {
  const { admin } = useAuth();
  if (!admin) throw new Error("useAdmin called without a signed-in admin");
  return admin;
}
