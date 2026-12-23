"use client";

import { useEffect, useMemo, useSyncExternalStore } from "react";
import { useRouter } from "next/navigation";
import { parseSessionUser, SESSION_CHANGE_EVENT } from "./api";

export type StaffUser = {
  id: number;
  name: string;
  email: string;
  role_id: number;
};

const staffHome: Partial<Record<number, string>> = {
  2: "/pedidos",
  3: "/caja",
  4: "/cocina",
};

function subscribeToSession(onChange: () => void) {
  window.addEventListener("storage", onChange);
  window.addEventListener(SESSION_CHANGE_EVENT, onChange);
  return () => {
    window.removeEventListener("storage", onChange);
    window.removeEventListener(SESSION_CHANGE_EVENT, onChange);
  };
}

function getSessionSnapshot() {
  return window.localStorage.getItem("user");
}

function getServerSessionSnapshot() {
  return undefined;
}

export function useStaffUser(allowedRoles: readonly number[]): StaffUser | null {
  const router = useRouter();
  const snapshot = useSyncExternalStore(subscribeToSession, getSessionSnapshot, getServerSessionSnapshot);
  const user = useMemo(() => parseSessionUser<StaffUser>(snapshot ?? null), [snapshot]);
  const hasAccess = user !== null && allowedRoles.includes(user.role_id);

  useEffect(() => {
    if (snapshot !== undefined && !hasAccess) {
      router.replace(staffHome[user?.role_id ?? 0] ?? "/login");
    }
  }, [hasAccess, router, snapshot, user?.role_id]);

  return hasAccess ? user : null;
}
