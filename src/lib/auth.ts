import { SESSION_TOKEN_STORAGE_KEY } from "./constants";

export type UserRole = "user" | "admin";

export interface AuthUser {
  id: string;
  username: string;
  role: UserRole;
  activity_logging_enabled?: boolean;
}

export interface AuthSession {
  token: string;
  user: AuthUser;
}

export type AuthResult =
  | { ok: true; session: AuthSession }
  | { ok: false; error: string };

export { clearLegacyClientAuthStorage } from "./storage";

function readSessionToken(): string | null {
  try {
    return typeof window !== "undefined"
      ? window.sessionStorage.getItem(SESSION_TOKEN_STORAGE_KEY)
      : null;
  } catch {
    return null;
  }
}

function writeSessionToken(token: string | null): void {
  try {
    if (typeof window === "undefined") return;
    if (token) {
      window.sessionStorage.setItem(SESSION_TOKEN_STORAGE_KEY, token);
    } else {
      window.sessionStorage.removeItem(SESSION_TOKEN_STORAGE_KEY);
    }
  } catch {
    // Ignore storage access errors
  }
}

let inMemoryToken: string | null = readSessionToken();

function setAuthToken(token: string | null): void {
  inMemoryToken = token;
  writeSessionToken(token);
}

export function getAuthToken(): string | null {
  return inMemoryToken;
}

export function clearClientSession(): void {
  setAuthToken(null);
}

export async function restoreSession(): Promise<AuthSession | null> {
  const token = getAuthToken();
  if (!token) return null;

  try {
    const response = await fetch("/api/auth/me", {
      headers: {
        Authorization: `Bearer ${token}`,
      },
    });

    if (!response.ok) {
      if (response.status === 401 || response.status === 403) {
        clearClientSession();
      }
      return null;
    }

    const data = (await response.json().catch(() => ({}))) as {
      user?: AuthUser;
    };
    if (!data.user) {
      clearClientSession();
      return null;
    }

    return { token, user: data.user };
  } catch {
    return null;
  }
}

async function postJson<T>(
  url: string,
  body: Record<string, unknown>,
): Promise<{ status: number; data: T & { error?: string } }> {
  const headers: Record<string, string> = {
    "Content-Type": "application/json",
  };
  if (inMemoryToken) {
    headers.Authorization = `Bearer ${inMemoryToken}`;
  }

  const response = await fetch(url, {
    method: "POST",
    headers,
    body: JSON.stringify(body),
  });

  const data = (await response.json().catch(() => ({}))) as T & {
    error?: string;
  };
  return { status: response.status, data };
}

export async function signUp(
  username: string,
  password: string,
  confirmPassword: string,
): Promise<AuthResult> {
  try {
    const { status, data } = await postJson<{
      token?: string;
      user?: AuthUser;
    }>("/api/auth/signup", {
      username,
      password,
      confirmPassword,
    });

    if (status >= 400 || !data.token || !data.user) {
      return {
        ok: false,
        error: data.error ?? "Unable to create account.",
      };
    }

    setAuthToken(data.token);
    return {
      ok: true,
      session: { token: data.token, user: data.user },
    };
  } catch {
    return {
      ok: false,
      error: "Unable to reach the server. Please try again.",
    };
  }
}

export async function signIn(
  username: string,
  password: string,
): Promise<AuthResult> {
  try {
    const { status, data } = await postJson<{
      token?: string;
      user?: AuthUser;
    }>("/api/auth/login", {
      username,
      password,
    });

    if (status >= 400 || !data.token || !data.user) {
      return {
        ok: false,
        error: data.error ?? "Invalid username or password.",
      };
    }

    setAuthToken(data.token);
    return {
      ok: true,
      session: { token: data.token, user: data.user },
    };
  } catch {
    return {
      ok: false,
      error: "Unable to reach the server. Please try again.",
    };
  }
}

export async function signInAdmin(password: string): Promise<AuthResult> {
  try {
    const { status, data } = await postJson<{
      token?: string;
      user?: AuthUser;
    }>("/api/auth/admin/login", {
      username: "admin",
      password,
    });

    if (status >= 400 || !data.token || !data.user) {
      return {
        ok: false,
        error: data.error ?? "Invalid administrator credentials.",
      };
    }

    setAuthToken(data.token);
    return {
      ok: true,
      session: { token: data.token, user: data.user },
    };
  } catch {
    return {
      ok: false,
      error: "Unable to reach the server. Please try again.",
    };
  }
}

export async function signOut(): Promise<void> {
  const token = inMemoryToken;
  setAuthToken(null);
  if (!token) return;

  try {
    await fetch("/api/auth/logout", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${token}`,
      },
    });
  } catch {
    // Token is already cleared from memory
  }
}
