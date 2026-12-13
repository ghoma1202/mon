"use client";

import { createContext, useContext } from "react";

export interface SessionUser {
  id: string;
  email: string | null;
}

const UserContext = createContext<SessionUser | null>(null);

export function UserProvider({
  user,
  children,
}: {
  user: SessionUser;
  children: React.ReactNode;
}) {
  return <UserContext.Provider value={user}>{children}</UserContext.Provider>;
}

export function useSessionUser(): SessionUser {
  const ctx = useContext(UserContext);
  if (!ctx) {
    throw new Error("useSessionUser는 UserProvider 하위에서만 사용할 수 있습니다.");
  }
  return ctx;
}
