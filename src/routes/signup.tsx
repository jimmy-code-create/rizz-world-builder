import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useState, useEffect } from "react";
import { Check, Loader2, X } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { randomDefaultAvatar } from "@/lib/default-avatars";
import { AuthCard } from "@/components/AuthCard";
import { SegmentedControl } from "@/components/ui/segmented-control";
import { AuthErrorBanner, classifyAuthError, type AuthErrorKind } from "@/components/AuthErrorBanner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { toast } from "@/lib/toast";
import { useAuth } from "@/lib/auth";
import { getPendingInvitePath, getPostAuthPath } from "@/lib/onboarding";
import { turnstileEnabled } from "@/lib/turnstile";
import { SocialAuthButtons } from "@/components/SocialAuthButtons";
import { TurnstileWidget } from "@/components/TurnstileWidget";
import { PasswordField } from "@/components/auth/PasswordField";
import { SecuredByCloudflare } from "@/components/auth/SecuredByCloudflare";
import {
  checkUsernameAvailable,
  passwordStrength,
  USERNAME_PATTERN,
  type UsernameState,
} from "@/lib/auth-fields";

export const Route = createFileRoute("/signup")({
  component: SignupPage,
  head: () => ({ meta: [{ title: "Join RIZZ" }] }),
});

function SignupPage() {
  const nav = useNavigate();
  const { user, profile, loading: authLoading, profileError } = useAuth();
  const [username, setUsername] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [mode, setMode] = useState<"password" | "otp">("password");
  const [otp, setOtp] = useState("");
  const [otpSent, setOtpSent] = useState(false);
  const [loading, setLoading] = useState(false);
  const [errKind, setErrKind] = useState<AuthErrorKind | null>(null);
  const [errMsg, setErrMsg] = useState<string>("");
  const [captchaToken, setCaptchaToken] = useState("");
  const [captchaAttempt, setCaptchaAttempt] = useState(0);
  const [usernameState, setUsernameState] = useState<UsernameState>("idle");
  const [checkingUsername, setCheckingUsername] = useState(false);
  const botCheckPending = turnstileEnabled && !captchaToken;
  const captchaOptions = turnstileEnabled ? { captchaToken } : undefined;
  const strength = passwordStrength(password);
  const usernameBlocked = usernameState === "taken" && username.trim() !== "";

  useEffect(() => {
    if (!user || authLoading || profileError) return;
    // New members meet Rizzy first, even when they arrived from an invite
    // link. The tour keeps the invite pending and hands them back afterwards.
    if (profile?.username && !profile.tutorial_seen) {
      nav({ to: "/tutorial", search: { replay: false } });
      return;
    }
    // An existing account created from an invite link joins it straight away.
    const pendingInvite = getPendingInvitePath();
    if (pendingInvite) {
      window.location.replace(pendingInvite);
      return;
    }
    nav({ to: getPostAuthPath(profile) });
  }, [user, profile, authLoading, profileError, nav]);

  // Live username check: 400ms pause while typing, then look it up.
  // The lookup result can never block a real sign-up — the database
  // unique rule is the safety net (see auth-fields.ts).
  useEffect(() => {
    const raw = username.trim();
    if (!raw) {
      setUsernameState("idle");
      setCheckingUsername(false);
      return;
    }
    if (!USERNAME_PATTERN.test(raw)) {
      setUsernameState("invalid");
      setCheckingUsername(false);
      return;
    }
    setCheckingUsername(true);
    const timer = setTimeout(async () => {
      const result = await checkUsernameAvailable(raw);
      setUsernameState(result.state);
      setCheckingUsername(false);
    }, 400);
    return () => clearTimeout(timer);
  }, [username]);

  const onSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (mode === "password" && botCheckPending) return toast.error("One quick bot check first, then create your account.");
    if (mode === "otp" && !otpSent && botCheckPending) return toast.error("One quick bot check first, then send your code.");
    if (!USERNAME_PATTERN.test(username)) return toast.error("Username: 3–20 chars, letters/numbers/underscore");
    // Re-check right before sending, so a taken name fails here with a
    // clear message instead of a silent bad account.
    const check = await checkUsernameAvailable(username);
    if (check.state === "taken") {
      setUsernameState("taken");
      return toast.error("That username is taken — try another one");
    }
    if (mode === "password" && !passwordStrength(password).ok) {
      return toast.error("Make your password stronger — 12+ characters is best.");
    }
    setLoading(true);
    setErrKind(null);
    const { error } = mode === "otp"
      ? await supabase.auth.signInWithOtp({
          email,
          options: {
            shouldCreateUser: true,
            captchaToken: captchaOptions?.captchaToken,
            data: { username, display_name: username, avatar_url: randomDefaultAvatar(username) },
          },
        })
      : await supabase.auth.signUp({
        email, password,
        options: {
          emailRedirectTo: window.location.origin + "/tutorial",
          captchaToken: captchaOptions?.captchaToken,
          data: { username, display_name: username, avatar_url: randomDefaultAvatar(username) },
        },
      });
    setLoading(false);
    if (error) {
      // Each bot-check token works once. A failed try needs a fresh one.
      setCaptchaToken("");
      setCaptchaAttempt((n) => n + 1);
      const kind = classifyAuthError(error.message);
      setErrKind(kind);
      setErrMsg(error.message);
      if (kind !== "network" && kind !== "rate_limit") toast.error(error.message);
      return;
    }
    if (mode === "otp") {
      setOtpSent(true);
      toast.success("Code sent — check your email");
      return;
    }
    toast.success("You're in. Welcome to RIZZ.");
    nav({ to: "/" });
  };

  const verifyOtp = async () => {
    if (!email || !otp.trim()) return toast.error("Enter the code from your email");
    setLoading(true);
    const { error } = await supabase.auth.verifyOtp({ email, token: otp.trim(), type: "email" });
    setLoading(false);
    if (error) return toast.error(error.message);
    toast.success("You're in. Welcome to RIZZ.");
    nav({ to: "/" });
  };

  return (
    <AuthCard
      title="Claim your @"
      subtitle="Pick a username, add an email and a password. That's the whole sign-up."
      footer={<>Already have an account? <Link to="/login" className="font-medium text-primary hover:underline">Log in</Link></>}
    >
      {errKind && (
        <AuthErrorBanner
          kind={errKind}
          rawMessage={errMsg}
          onRetry={() => { setErrKind(null); void onSubmit(new Event("submit") as unknown as React.FormEvent); }}
          retryLabel="Try creating account again"
        />
      )}
      <SocialAuthButtons
        disabled={loading}
        onError={(message) => {
          setErrKind("unknown");
          setErrMsg(message);
        }}
      />
      <form onSubmit={onSubmit} className="space-y-4">
        <div className="space-y-2">
          <Label htmlFor="username">Username</Label>
          <div className="relative">
            <span className="absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground">@</span>
            <Input
              id="username"
              required
              minLength={3}
              maxLength={20}
              autoComplete="username"
              value={username}
              onChange={(e) => setUsername(e.target.value)}
              className="h-11 border-divider bg-secondary pl-7 pr-11"
              placeholder="yourname"
              aria-describedby="username-status"
            />
            {checkingUsername && (
              <Loader2 className="absolute right-3 top-1/2 h-4 w-4 -translate-y-1/2 animate-spin text-muted-foreground" aria-hidden />
            )}
            {!checkingUsername && usernameState === "free" && username.trim() && (
              <Check className="absolute right-3 top-1/2 h-4 w-4 -translate-y-1/2 text-primary" aria-hidden />
            )}
            {!checkingUsername && usernameState === "taken" && (
              <X className="absolute right-3 top-1/2 h-4 w-4 -translate-y-1/2 text-destructive" aria-hidden />
            )}
          </div>
          <p id="username-status" role="status" aria-live="polite" className="text-xs">
            {checkingUsername && <span className="text-muted-foreground">Checking availability…</span>}
            {!checkingUsername && usernameState === "free" && username.trim() && (
              <span className="font-medium text-primary">@{username.trim().toLowerCase()} is available</span>
            )}
            {!checkingUsername && usernameState === "taken" && (
              <span className="font-medium text-destructive">That username is taken — try another one</span>
            )}
            {!checkingUsername && usernameState === "invalid" && username.trim() && (
              <span className="text-muted-foreground">3–20 chars, letters/numbers/underscore</span>
            )}
          </p>
        </div>
        <div className="space-y-2"><Label htmlFor="email">Email</Label><Input id="email" type="email" required value={email} onChange={(e) => setEmail(e.target.value)} className="h-11 border-divider bg-secondary" /></div>
        <SegmentedControl
          label="Sign-up method"
          value={mode}
          options={[
            { value: "password" as const, label: "Password" },
            { value: "otp" as const, label: "Email code" },
          ]}
          onChange={(next) => {
            setMode(next);
            if (next === "password") setOtpSent(false);
          }}
        />
        {mode === "password" ? (
          <PasswordField
            id="password"
            value={password}
            onChange={setPassword}
            minLength={8}
            autoComplete="new-password"
            strength={strength}
          />
        ) : otpSent ? (
          <div className="space-y-2"><Label htmlFor="otp">Email code</Label><Input id="otp" inputMode="numeric" autoComplete="one-time-code" value={otp} onChange={(e) => setOtp(e.target.value.slice(0, 8))} className="h-11 border-divider bg-secondary tracking-[0.3em]" placeholder="123456" /></div>
        ) : null}
        <TurnstileWidget
          key={captchaAttempt}
          onToken={setCaptchaToken}
          onExpire={() => setCaptchaToken("")}
          onError={() => setCaptchaToken("")}
        />
        <Button type={mode === "otp" && otpSent ? "button" : "submit"} onClick={mode === "otp" && otpSent ? verifyOtp : undefined} disabled={loading || usernameBlocked || (mode === "otp" && otpSent ? false : botCheckPending)} className="h-11 w-full rounded-[6px] font-semibold">
          {loading ? "Please wait…" : botCheckPending && !(mode === "otp" && otpSent) ? "Bot check first…" : mode === "otp" ? (otpSent ? "Verify code" : "Send email code") : "Create account"}
        </Button>
        <SecuredByCloudflare />
      </form>
    </AuthCard>
  );
}