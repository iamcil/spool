import { useCallback, useEffect, useRef, useState } from "react";
import { AppShell } from "./components/AppShell";
import { AuthView } from "./components/AuthView";
import {
  ContextMenu,
  type ContextNavActions,
} from "./components/ContextMenu";
import { TitleBar } from "./components/TitleBar";
import {
  clearClientSession,
  clearLegacyClientAuthStorage,
  getAuthToken,
  restoreSession,
  signOut,
  type AuthSession,
  type AuthUser,
} from "./lib/auth";
import { ZOOM_STEP } from "./lib/constants";
import {
  applyTheme,
  clampZoom,
  getInitialTheme,
  getInitialZoom,
  saveZoomLevel,
  type ThemeMode,
} from "./lib/storage";

export function App() {
  const [session, setSession] = useState<AuthSession | null>(null);
  const [restoringSession, setRestoringSession] = useState<boolean>(() =>
    Boolean(getAuthToken()),
  );
  const [theme, setTheme] = useState<ThemeMode>(() => getInitialTheme());
  const [zoomLevel, setZoomLevel] = useState<number>(() => getInitialZoom());
  const navActionsRef = useRef<ContextNavActions | null>(null);

  const registerNavActions = useCallback((actions: ContextNavActions | null) => {
    navActionsRef.current = actions;
  }, []);

  const getNavActions = useCallback(() => navActionsRef.current, []);

  useEffect(() => {
    clearLegacyClientAuthStorage();
    if (!getAuthToken()) {
      setRestoringSession(false);
      return;
    }

    let cancelled = false;
    void restoreSession()
      .then((restored) => {
        if (!cancelled && restored) {
          setSession(restored);
        }
      })
      .finally(() => {
        if (!cancelled) {
          setRestoringSession(false);
        }
      });

    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    applyTheme(theme);
  }, [theme]);

  useEffect(() => {
    document.documentElement.style.zoom = "";
    saveZoomLevel(zoomLevel);
  }, [zoomLevel]);

  function handleZoomIn() {
    setZoomLevel((prev) => clampZoom(prev + ZOOM_STEP));
  }

  function handleZoomOut() {
    setZoomLevel((prev) => clampZoom(prev - ZOOM_STEP));
  }

  function handleResetZoom() {
    setZoomLevel(1);
  }

  useEffect(() => {
    function handleKeyDown(e: KeyboardEvent) {
      if (!e.ctrlKey || e.metaKey || e.altKey) return;

      const isZoomIn =
        e.key === "+" ||
        e.key === "=" ||
        e.code === "Equal" ||
        e.code === "NumpadAdd";
      const isZoomOut =
        e.key === "-" ||
        e.key === "_" ||
        e.code === "Minus" ||
        e.code === "NumpadSubtract";
      const isZoomReset =
        e.key === "0" || e.code === "Digit0" || e.code === "Numpad0";

      if (isZoomIn) {
        e.preventDefault();
        e.stopPropagation();
        setZoomLevel((prev) => clampZoom(prev + ZOOM_STEP));
      } else if (isZoomOut) {
        e.preventDefault();
        e.stopPropagation();
        setZoomLevel((prev) => clampZoom(prev - ZOOM_STEP));
      } else if (isZoomReset) {
        e.preventDefault();
        e.stopPropagation();
        setZoomLevel(1);
      }
    }

    window.addEventListener("keydown", handleKeyDown, { capture: true });
    return () =>
      window.removeEventListener("keydown", handleKeyDown, { capture: true });
  }, []);

  function handleToggleTheme() {
    setTheme((prev) => (prev === "dark" ? "light" : "dark"));
  }

  function handleLogOut() {
    void signOut();
    setSession(null);
  }

  function handleUpdateUser(nextUser: AuthUser) {
    setSession((prev) => (prev ? { ...prev, user: nextUser } : prev));
  }

  function handleAccountDeleted() {
    clearClientSession();
    setSession(null);
  }

  const scaleStyle =
    zoomLevel === 1
      ? { width: "100%", height: "100%" }
      : {
          width: `${100 / zoomLevel}%`,
          height: `${100 / zoomLevel}%`,
          transform: `scale(${zoomLevel})`,
          transformOrigin: "top left",
        };

  return (
    <div className="h-screen w-screen overflow-hidden bg-canvas">
      <div style={scaleStyle}>
        {restoringSession ? (
          <div className="h-full w-full overflow-hidden flex flex-col bg-canvas text-ink">
            <TitleBar />
            <div className="flex-1 flex items-center justify-center p-6">
              <div className="h-5 w-5 rounded-full border-2 border-line-strong border-t-ink-strong animate-spin" />
            </div>
          </div>
        ) : !session ? (
          <div className="h-full w-full overflow-hidden flex flex-col bg-canvas text-ink">
            <TitleBar />
            <AuthView
              onAuthenticated={(nextSession) => setSession(nextSession)}
            />
          </div>
        ) : (
          <AppShell
            session={session}
            theme={theme}
            zoomLevel={zoomLevel}
            onZoomIn={handleZoomIn}
            onZoomOut={handleZoomOut}
            onResetZoom={handleResetZoom}
            onToggleTheme={handleToggleTheme}
            onUpdateUser={handleUpdateUser}
            onAccountDeleted={handleAccountDeleted}
            onRegisterNavActions={registerNavActions}
            onLogOut={handleLogOut}
          />
        )}
      </div>

      <ContextMenu getNavActions={getNavActions} />
    </div>
  );
}

export default App;
