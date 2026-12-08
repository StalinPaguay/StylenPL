import { useEffect, useState } from "react";
import { authService } from "../services/authService";

const VALID_ROLES = new Set(["user", "admin"]);

export function useAuthenticatedUser(token) {
  const [session, setSession] = useState(null);
  const [revision, setRevision] = useState(0);

  useEffect(() => {
    if (!token) {
      return;
    }

    let active = true;
    const controller = new AbortController();

    async function validateSession() {
      try {
        const user = await authService.me(
          token,
          controller.signal
        );

        if (!active || controller.signal.aborted) {
          return;
        }

        if (
          !user ||
          typeof user.id !== "string" ||
          !user.id.trim() ||
          typeof user.name !== "string" ||
          typeof user.email !== "string"
        ) {
          throw new Error(
            "No se pudo verificar la identidad del usuario."
          );
        }

        if (user.is_active !== true) {
          throw new Error(
            "La cuenta no se encuentra activa."
          );
        }

        if (!VALID_ROLES.has(user.role)) {
          throw new Error(
            "La cuenta tiene un rol no autorizado."
          );
        }

        setSession({
          token,
          revision,
          user,
          error: "",
        });
      } catch (err) {
        if (
          !active ||
          controller.signal.aborted ||
          err.name === "AbortError"
        ) {
          return;
        }

        setSession({
          token,
          revision,
          user: null,
          error:
            err.message ||
            "No se pudo verificar la sesi\u00f3n.",
        });
      }
    }

    validateSession();

    return () => {
      active = false;
      controller.abort();
    };
  }, [token, revision]);

  const currentSession =
    token &&
    session?.token === token &&
    session?.revision === revision
      ? session
      : null;

  const user = currentSession?.user || null;
  const error = currentSession?.error || "";

  const loading = Boolean(
    token && !currentSession
  );

  const isAuthenticated = Boolean(
    token && user && !loading && !error
  );

  function retry() {
    setRevision((value) => value + 1);
  }

  return {
    user,
    role: user?.role || null,
    loading,
    error,
    isAuthenticated,
    isAdmin:
      isAuthenticated && user.role === "admin",
    isStandardUser:
      isAuthenticated && user.role === "user",
    retry,
  };
}
