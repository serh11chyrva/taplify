"use client";

import { Eye, EyeOff } from "lucide-react";
import Link from "next/link";
import { useEffect, useId, useState, type FormEvent, type KeyboardEvent, type PointerEvent } from "react";
import { Button } from "@/components/ui/button";
import { authClient } from "@/lib/auth-client";
import { authDestination } from "@/lib/dashboard-destination";
import {
  isValidPublicName, isValidUsername, maxPublicNameLength, maxUsernameLength,
  publicNameError, usernameFormatError, usernameTakenError,
} from "@/lib/registration";
import styles from "./auth.module.css";

type AuthMethod = "password" | "google";
type PasswordName = "password" | "confirmPassword";
type AuthField = "name" | "username" | PasswordName;
type AuthError = { method: AuthMethod; message: string; field?: AuthField };

const googleError = "Unable to continue with Google. Please try again.";
const connectionError = "Unable to connect. Please try again.";
const minPasswordLength = 8;
const maxPasswordLength = 128;
const passwordLengthError = `Use ${minPasswordLength} to ${maxPasswordLength} characters for your password.`;

function passwordErrorDetails(signUp: boolean, error?: { code?: string; status: number }): Omit<AuthError, "method"> {
  if (error?.status === 429) return { message: "Too many attempts. Please wait and try again." };
  switch (error?.code) {
    case "INVALID_PUBLIC_NAME":
      return { field: "name", message: publicNameError };
    case "INVALID_USERNAME":
    case "USERNAME_TOO_SHORT":
    case "USERNAME_TOO_LONG":
      return signUp
        ? { field: "username", message: usernameFormatError }
        : { message: "Enter a valid email address or username." };
    case "USERNAME_TAKEN":
      return { field: "username", message: usernameTakenError };
    case "INVALID_EMAIL":
      return { message: signUp ? "Enter a valid email address." : "Enter a valid email address or username." };
    case "INVALID_EMAIL_OR_PASSWORD":
    case "INVALID_USERNAME_OR_PASSWORD":
      return { message: "The email, username, or password is incorrect." };
    case "PASSWORD_TOO_SHORT":
    case "PASSWORD_TOO_LONG":
      return { message: passwordLengthError };
    case "USER_ALREADY_EXISTS_USE_ANOTHER_EMAIL":
      return { message: "Try signing in or use a different email address." };
    default:
      return { message: signUp ? "Unable to create your account. Please try again." : "Unable to sign in. Please try again." };
  }
}

function AccountTerms({ id, signUp }: { id: string; signUp: boolean }) {
  return (
    <p className={styles.note} id={id}>
      {signUp ? "By creating an account, you agree to the " : "If you create an account with Google, you agree to the "}
      <Link className={styles.inlineLink} href="/terms-of-service">Terms of Service</Link>
      {" and acknowledge the "}
      <Link className={styles.inlineLink} href="/privacy-policy">Privacy Policy</Link>.
    </p>
  );
}

function PasswordField({
  id, name, label, autoComplete, disabled, maxLength, error, visible,
  revealLabel, revealedInputIds, onRevealChange, onChange,
}: {
  id: string;
  name: PasswordName;
  label: string;
  autoComplete: "current-password" | "new-password";
  disabled: boolean;
  maxLength?: number;
  error?: string;
  visible: boolean;
  revealLabel: string;
  revealedInputIds: string;
  onRevealChange: (field: PasswordName, reveal: boolean) => void;
  onChange: (field: PasswordName) => void;
}) {
  const VisibilityIcon = visible ? EyeOff : Eye;
  const errorId = error ? `${id}-error` : undefined;

  function revealWithPointer(event: PointerEvent<HTMLButtonElement>) {
    if (!event.isPrimary || event.button !== 0) return;
    event.currentTarget.setPointerCapture(event.pointerId);
    onRevealChange(name, true);
  }

  function revealWithKeyboard(event: KeyboardEvent<HTMLButtonElement>) {
    if (event.key !== " " && event.key !== "Enter") return;
    event.preventDefault();
    if (!event.repeat) onRevealChange(name, event.type === "keydown");
  }

  function hidePassword() {
    onRevealChange(name, false);
  }

  return (
    <div className={styles.field}>
      <label htmlFor={id}>{label}</label>
      <div className={styles.passwordControl}>
        <input
          id={id}
          name={name}
          type={visible ? "text" : "password"}
          placeholder="••••••••••••"
          autoComplete={autoComplete}
          autoCapitalize="none"
          spellCheck={false}
          maxLength={maxLength}
          aria-describedby={errorId}
          aria-invalid={error ? true : undefined}
          required
          disabled={disabled}
          onChange={() => onChange(name)}
        />
        <button
          className={styles.passwordToggle}
          type="button"
          aria-label={revealLabel}
          aria-controls={revealedInputIds}
          title={revealLabel}
          disabled={disabled}
          onPointerDown={revealWithPointer}
          onPointerUp={hidePassword}
          onPointerCancel={hidePassword}
          onLostPointerCapture={hidePassword}
          onKeyDown={revealWithKeyboard}
          onKeyUp={revealWithKeyboard}
          onBlur={hidePassword}
          onContextMenu={(event) => event.preventDefault()}
        >
          <VisibilityIcon size={18} aria-hidden="true" />
        </button>
      </div>
      {error && <p id={errorId} role="alert" className={styles.error}>{error}</p>}
    </div>
  );
}

export function AuthForm({ signUp, passwordEnabled, googleEnabled, googleCallbackFailed, destination }: {
  signUp: boolean;
  passwordEnabled: boolean;
  googleEnabled: boolean;
  googleCallbackFailed: boolean;
  destination: string;
}) {
  const id = useId();
  const termsId = `${id}-terms`;
  const publicNameId = `${id}-name`;
  const usernameId = `${id}-username`;
  const loginId = `${id}-login`;
  const loginName = signUp ? "email" : "identifier";
  const passwordId = `${id}-password`;
  const confirmationId = `${id}-confirm-password`;
  const [pending, setPending] = useState<AuthMethod>();
  const [revealedBy, setRevealedBy] = useState<PasswordName>();
  const [error, setError] = useState<AuthError | undefined>(
    googleCallbackFailed ? { method: "google", message: googleError } : undefined,
  );
  const nameError = error?.field === "name" ? error.message : undefined;
  const usernameError = error?.field === "username" ? error.message : undefined;
  const passwordAction = signUp ? "Create account" : "Sign in";
  const passwordPending = signUp ? "Creating account…" : "Signing in…";

  useEffect(() => {
    const hidePasswords = () => setRevealedBy(undefined);
    window.addEventListener("blur", hidePasswords);
    document.addEventListener("visibilitychange", hidePasswords);
    return () => {
      window.removeEventListener("blur", hidePasswords);
      document.removeEventListener("visibilitychange", hidePasswords);
    };
  }, []);

  function changePasswordVisibility(field: PasswordName, reveal: boolean) {
    if (reveal) {
      setRevealedBy(field);
    } else {
      setRevealedBy((current) => current === field ? undefined : current);
    }
  }

  function clearFieldError(field: AuthField) {
    if (error?.field === field || (field === "password" && error?.field === "confirmPassword")) setError(undefined);
  }

  const passwordFieldProps = {
    visible: revealedBy !== undefined,
    revealLabel: signUp ? "Hold to show passwords" : "Hold to show password",
    revealedInputIds: signUp ? `${passwordId} ${confirmationId}` : passwordId,
    onRevealChange: changePasswordVisibility,
    onChange: clearFieldError,
    disabled: !passwordEnabled,
  };

  async function submitPassword(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!passwordEnabled || pending) return;

    const fields = new FormData(event.currentTarget);
    const name = String(fields.get("name") ?? "").trim();
    const username = String(fields.get("username") ?? "");
    const identifier = String(fields.get(loginName) ?? "").trim();
    const password = String(fields.get("password") ?? "");
    if (signUp && !isValidPublicName(name)) {
      setError({ method: "password", field: "name", message: publicNameError });
      document.getElementById(publicNameId)?.focus();
      return;
    }
    if (signUp && !isValidUsername(username)) {
      setError({ method: "password", field: "username", message: usernameFormatError });
      document.getElementById(usernameId)?.focus();
      return;
    }
    if (signUp && (password.length < minPasswordLength || password.length > maxPasswordLength)) {
      setError({ method: "password", field: "password", message: passwordLengthError });
      document.getElementById(passwordId)?.focus();
      return;
    }
    if (signUp && password !== fields.get("confirmPassword")) {
      setError({ method: "password", field: "confirmPassword", message: "Passwords do not match." });
      document.getElementById(confirmationId)?.focus();
      return;
    }
    setPending("password");
    setError(undefined);

    try {
      const result = await (signUp
        ? authClient.signUp.email({ email: identifier, password, name, username })
        : identifier.includes("@")
          ? authClient.signIn.email({ email: identifier, password })
          : authClient.signIn.username({ username: identifier, password }));

      if (result.data?.token) {
        window.location.replace(destination);
        return;
      }
      setError({ method: "password", ...passwordErrorDetails(signUp, result.error ?? undefined) });
    } catch {
      setError({ method: "password", message: connectionError });
    }
    setPending(undefined);
  }

  async function continueWithGoogle() {
    if (!googleEnabled || pending) return;
    setPending("google");
    setError(undefined);

    try {
      const { data } = await authClient.signIn.social({
        provider: "google",
        callbackURL: destination,
        errorCallbackURL: authDestination(signUp ? "/sign-up" : "/sign-in", destination),
      });
      if (data?.redirect && data.url) return;
      setError({ method: "google", message: googleError });
    } catch {
      setError({ method: "google", message: connectionError });
    }
    setPending(undefined);
  }

  return (
    <>
      <form className={styles.method} method="post" onSubmit={submitPassword}>
        {signUp && (
          <>
            <div className={styles.field}>
              <label htmlFor={publicNameId}>Public name</label>
              <input
                id={publicNameId}
                name="name"
                placeholder="Alex Morgan"
                autoComplete="nickname"
                maxLength={maxPublicNameLength}
                aria-describedby={nameError ? `${publicNameId}-error` : undefined}
                aria-invalid={nameError ? true : undefined}
                required
                disabled={!passwordEnabled}
                onChange={() => clearFieldError("name")}
              />
              {nameError && <p id={`${publicNameId}-error`} role="alert" className={styles.error}>{nameError}</p>}
            </div>
            <div className={styles.field}>
              <label htmlFor={usernameId}>Username</label>
              <input
                id={usernameId}
                name="username"
                placeholder="alex_42"
                autoComplete="off"
                autoCapitalize="none"
                spellCheck={false}
                maxLength={maxUsernameLength}
                aria-describedby={usernameError ? `${usernameId}-error` : undefined}
                aria-invalid={usernameError ? true : undefined}
                required
                disabled={!passwordEnabled}
                onChange={() => clearFieldError("username")}
              />
              {usernameError && <p id={`${usernameId}-error`} role="alert" className={styles.error}>{usernameError}</p>}
            </div>
          </>
        )}
        <div className={styles.field}>
          <label htmlFor={loginId}>{signUp ? "Email" : "Email or username"}</label>
          <input
            id={loginId}
            name={loginName}
            type={signUp ? "email" : "text"}
            placeholder={signUp ? "you@example.com" : "alex@example.com or alex_42"}
            autoComplete="username"
            autoCapitalize="none"
            spellCheck={false}
            required
            disabled={!passwordEnabled}
          />
        </div>
        <PasswordField
          {...passwordFieldProps}
          id={passwordId}
          name="password"
          label="Password"
          autoComplete={signUp ? "new-password" : "current-password"}
          maxLength={signUp ? undefined : maxPasswordLength}
          error={error?.field === "password" ? error.message : undefined}
        />
        {signUp && (
          <PasswordField
            {...passwordFieldProps}
            id={confirmationId}
            name="confirmPassword"
            label="Confirm password"
            autoComplete="new-password"
            error={error?.field === "confirmPassword" ? error.message : undefined}
          />
        )}
        {signUp && <AccountTerms id={termsId} signUp />}
        {error?.method === "password" && !error.field && <p role="alert" className={styles.error}>{error.message}</p>}
        <Button className={styles.primaryAction} type="submit" disabled={!passwordEnabled || Boolean(pending)} aria-describedby={signUp ? termsId : undefined}>
          {pending === "password" ? passwordPending : passwordAction}
        </Button>
      </form>
      <p className={styles.divider}>or</p>
      <div className={styles.method}>
        <Button
          className={styles.googleAction}
          type="button"
          variant="outline"
          disabled={!googleEnabled || Boolean(pending)}
          onClick={continueWithGoogle}
          aria-describedby={termsId}
        >
          <svg className="shrink-0" width="20" height="20" viewBox="-1 -1 26 26" fill="currentColor" aria-hidden="true">
            <path d="M12.48 10.92v3.28h7.84c-.24 1.84-.853 3.187-1.787 4.133-1.147 1.147-2.933 2.4-6.053 2.4-4.827 0-8.6-3.893-8.6-8.72s3.773-8.72 8.6-8.72c2.6 0 4.507 1.027 5.907 2.347l2.307-2.307C18.747 1.44 16.133 0 12.48 0 5.867 0 .307 5.387.307 12s5.56 12 12.173 12c3.573 0 6.267-1.173 8.373-3.36 2.16-2.16 2.84-5.213 2.84-7.667 0-.76-.053-1.467-.173-2.053H12.48z" />
          </svg>
          {pending === "google" ? "Connecting…" : "Continue with Google"}
        </Button>
        {!signUp && <AccountTerms id={termsId} signUp={false} />}
        {passwordEnabled && !googleEnabled && <p className={styles.note}>Google sign-in is unavailable.</p>}
        {error?.method === "google" && <p role="alert" className={styles.error}>{error.message}</p>}
      </div>
    </>
  );
}
