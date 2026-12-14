import { useState, type FormEvent } from "react";
import { ArrowLeft, Eye, EyeOff, Shield } from "lucide-react";
import { signIn, signInAdmin, signUp, type AuthSession } from "../lib/auth";
import { AlertBanner, Button } from "./ui";

type AuthMode = "signin" | "signup" | "admin";

interface AuthViewProps {
  onAuthenticated: (session: AuthSession) => void;
}

export function AuthView({ onAuthenticated }: AuthViewProps) {
  const [mode, setMode] = useState<AuthMode>("signin");
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  function switchMode(nextMode: AuthMode) {
    if (nextMode === mode) return;
    setMode(nextMode);
    setError(null);
    setUsername("");
    setPassword("");
    setConfirmPassword("");
    setShowPassword(false);
    setShowConfirmPassword(false);
  }

  async function handleSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (submitting) return;
    setError(null);
    setSubmitting(true);

    try {
      const result =
        mode === "signin"
          ? await signIn(username, password)
          : mode === "signup"
            ? await signUp(username, password, confirmPassword)
            : await signInAdmin(password);

      if (!result.ok) {
        setError(result.error);
        return;
      }

      onAuthenticated(result.session);
    } finally {
      setSubmitting(false);
    }
  }

  const isSignUp = mode === "signup";
  const isAdmin = mode === "admin";

  const inputClass =
    "w-full h-10 px-3.5 rounded-[var(--radius-lg)] text-sm bg-surface dark:bg-muted border border-line text-ink placeholder:text-ink-faint focus:outline-none focus:border-line-focus transition-colors";

  const passwordInputClass =
    "w-full h-10 pl-3.5 pr-10 rounded-[var(--radius-lg)] text-sm bg-surface dark:bg-muted border border-line text-ink placeholder:text-ink-faint focus:outline-none focus:border-line-focus transition-colors";

  return (
    <main className="flex-1 min-h-0 overflow-y-auto flex items-center justify-center p-6 bg-canvas">
      <div className="w-full max-w-[400px] rounded-[var(--radius-xl)] border border-line bg-surface p-7 sm:p-8">
        {!isAdmin && (
          <div
            role="tablist"
            aria-label="Authentication mode"
            className="grid grid-cols-2 gap-1 p-1 mb-6 rounded-[var(--radius-lg)] bg-muted border border-line-subtle"
          >
            <button
              type="button"
              role="tab"
              aria-selected={mode === "signin"}
              onClick={() => switchMode("signin")}
              className={`py-1.5 px-3 rounded-[var(--radius-md)] text-xs font-medium transition-colors whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-line-strong ${
                mode === "signin"
                  ? "bg-elevated text-ink-strong border border-line-subtle"
                  : "text-ink-subtle hover:text-ink border border-transparent"
              }`}
            >
              Sign In
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={mode === "signup"}
              onClick={() => switchMode("signup")}
              className={`py-1.5 px-3 rounded-[var(--radius-md)] text-xs font-medium transition-colors whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-line-strong ${
                mode === "signup"
                  ? "bg-elevated text-ink-strong border border-line-subtle"
                  : "text-ink-subtle hover:text-ink border border-transparent"
              }`}
            >
              Create Account
            </button>
          </div>
        )}

        <div className="mb-6">
          <h1 className="font-display text-2xl font-semibold tracking-tight text-ink-strong">
            {isAdmin
              ? "Admin sign in"
              : isSignUp
                ? "Create account"
                : "Sign in"}
          </h1>
        </div>

        <form onSubmit={handleSubmit} noValidate className="space-y-4">
          <div>
            <label
              htmlFor="auth-username"
              className="block text-xs font-medium text-ink-secondary mb-1.5"
            >
              Username
            </label>
            {isAdmin ? (
              <input
                id="auth-username"
                name="username"
                type="text"
                value="admin"
                readOnly
                aria-readonly="true"
                className="w-full h-10 px-3.5 rounded-[var(--radius-lg)] text-sm bg-subtle border border-line text-ink-subtle cursor-not-allowed select-none focus:outline-none"
              />
            ) : (
              <input
                id="auth-username"
                name="username"
                type="text"
                autoComplete="username"
                autoCapitalize="none"
                autoCorrect="off"
                spellCheck={false}
                value={username}
                onChange={(e) => {
                  setUsername(e.target.value);
                  if (error) setError(null);
                }}
                placeholder="Enter your username"
                className={inputClass}
              />
            )}
          </div>

          <div>
            <label
              htmlFor="auth-password"
              className="block text-xs font-medium text-ink-secondary mb-1.5"
            >
              Password
            </label>
            <div className="relative">
              <input
                id="auth-password"
                name="password"
                type={showPassword ? "text" : "password"}
                autoComplete={isSignUp ? "new-password" : "current-password"}
                value={password}
                onChange={(e) => {
                  setPassword(e.target.value);
                  if (error) setError(null);
                }}
                placeholder={
                  isSignUp ? "At least 6 characters" : "Enter your password"
                }
                className={passwordInputClass}
              />
              <button
                type="button"
                onClick={() => setShowPassword((prev) => !prev)}
                aria-label={showPassword ? "Hide password" : "Show password"}
                className="absolute right-1.5 top-1/2 -translate-y-1/2 h-7 w-7 rounded-[var(--radius-md)] flex items-center justify-center text-ink-faint hover:bg-hover hover:text-ink-secondary transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-line-strong"
              >
                {showPassword ? (
                  <EyeOff className="w-4 h-4" strokeWidth={1.75} />
                ) : (
                  <Eye className="w-4 h-4" strokeWidth={1.75} />
                )}
              </button>
            </div>
          </div>

          {isSignUp && (
            <div>
              <label
                htmlFor="auth-confirm-password"
                className="block text-xs font-medium text-ink-secondary mb-1.5"
              >
                Confirm password
              </label>
              <div className="relative">
                <input
                  id="auth-confirm-password"
                  name="confirmPassword"
                  type={showConfirmPassword ? "text" : "password"}
                  autoComplete="new-password"
                  value={confirmPassword}
                  onChange={(e) => {
                    setConfirmPassword(e.target.value);
                    if (error) setError(null);
                  }}
                  placeholder="Re-enter your password"
                  className={passwordInputClass}
                />
                <button
                  type="button"
                  onClick={() => setShowConfirmPassword((prev) => !prev)}
                  aria-label={
                    showConfirmPassword
                      ? "Hide confirmation password"
                      : "Show confirmation password"
                  }
                  className="absolute right-1.5 top-1/2 -translate-y-1/2 h-7 w-7 rounded-[var(--radius-md)] flex items-center justify-center text-ink-faint hover:bg-hover hover:text-ink-secondary transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-line-strong"
                >
                  {showConfirmPassword ? (
                    <EyeOff className="w-4 h-4" strokeWidth={1.75} />
                  ) : (
                    <Eye className="w-4 h-4" strokeWidth={1.75} />
                  )}
                </button>
              </div>
            </div>
          )}

          {error && <AlertBanner message={error} tone="danger" />}

          <Button
            type="submit"
            variant="primary"
            size="lg"
            disabled={submitting}
            className="w-full mt-2"
          >
            {submitting
              ? "Signing in..."
              : isAdmin
                ? "Sign In as Admin"
                : isSignUp
                  ? "Create Account"
                  : "Sign In"}
          </Button>
        </form>

        <div className="mt-6 pt-5 border-t border-line-subtle space-y-3">
          {!isAdmin ? (
            <>
              <p className="text-center text-xs text-ink-subtle">
                {isSignUp ? "Already have an account?" : "Need an account?"}{" "}
                <button
                  type="button"
                  onClick={() => switchMode(isSignUp ? "signin" : "signup")}
                  className="font-medium text-ink-strong hover:underline underline-offset-4 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-line-strong rounded-[var(--radius-xs)]"
                >
                  {isSignUp ? "Sign In" : "Create Account"}
                </button>
              </p>

              <Button
                variant="outline"
                size="sm"
                onClick={() => switchMode("admin")}
                className="w-full"
              >
                <Shield className="w-3.5 h-3.5 shrink-0" strokeWidth={1.75} />
                <span>Admin Login</span>
              </Button>
            </>
          ) : (
            <Button
              variant="outline"
              size="sm"
              onClick={() => switchMode("signin")}
              className="w-full"
            >
              <ArrowLeft className="w-3.5 h-3.5 shrink-0" strokeWidth={1.75} />
              <span>Back to user sign in</span>
            </Button>
          )}
        </div>
      </div>
    </main>
  );
}
