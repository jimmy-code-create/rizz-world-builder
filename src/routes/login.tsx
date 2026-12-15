import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useState, useEffect } from "react";
import { supabase } from "@/integrations/supabase/client";
import { AuthCard } from "@/components/AuthCard";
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
import { Link as LinkIcon } from "lucide-react";

export const Route = createFileRoute("/login")({
  component: LoginPage,
  head: () => ({ meta: [{ title: "Log in — RIZZ" }] }),
});

function LoginPage() {
  const nav = useNavigate();
  const { user, profile, loading: authLoading, profileError } = useAuth();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const [errKind, setErrKind] = useState<AuthErrorKind | null>(null);
  const [errMsg, setErrMsg] = useState<string>("");
  const [captchaToken, setCaptchaToken] = useState("");
  const [captchaAttempt, setCaptchaAttempt] = useState(0);
  const botCheckPending = turnstileEnabled && !captchaToken;

  useEffect(() => {
    if (!user || authLoading || profileError) return;
    // New members see the welcome tour before anything else — including a
    // pending invite. Finishing the tour lands them on the invite, so the link
    // is not lost, it just does not skip onboarding.
    if (profile?.username && !profile.tutorial_seen) {
      nav({ to: "/tutorial", search: { replay: false } });
      return;
    }
    // Someone who followed an invite link finishes joining instead of landing
    // on the feed. Group and realm invites are both handled here.
    const pendingInvite = getPendingInvitePath();
    if (pendingInvite) {
      window.location.replace(pendingInvite);
      return;
    }
    nav({ to: getPostAuthPath(profile) });
  }, [user, profile, authLoading, profileError, nav]);

  const onEmail = async (e: React.FormEvent) => {
    e.preventDefault();
    if (botCheckPending) {
      toast.error("One quick bot check first, then log in.");
      return;
    }
    setLoading(true);
    setErrKind(null);
    const { error } = await supabase.auth.signInWithPassword({
      email,
      password,
      options: turnstileEnabled ? { captchaToken } : undefined,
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
    toast.success("Welcome back");
  };

  return (
    <AuthCard
      title="Log in"
      subtitle="Back to your feed, your realms and whoever is in voice."
      footer={
        <>
          New here? <Link to="/signup" className="font-medium text-primary hover:underline">Create an account</Link>
        </>
      }
    >
      {errKind && (
        <AuthErrorBanner
          kind={errKind}
          rawMessage={errMsg}
          onRetry={() => { setErrKind(null); void onEmail(new Event("submit") as unknown as React.FormEvent); }}
          retryLabel="Try logging in again"
        />
      )}
      <SocialAuthButtons
        disabled={loading}
        onError={(message) => {
          setErrKind("unknown");
          setErrMsg(message);
        }}
      />
      <form onSubmit={onEmail} className="space-y-4">
        <div className="space-y-2">
          <Label htmlFor="email">Email</Label>
          <Input id="email" type="email" required value={email} onChange={(e) => setEmail(e.target.value)} className="h-11 border-divider bg-secondary" />
        </div>
        <PasswordField
          id="password"
          value={password}
          onChange={setPassword}
          autoComplete="current-password"
          rightSlot={
            <Link to="/reset-password" className="text-xs text-muted-foreground hover:text-foreground">Forgot?</Link>
          }
        />
        <p className="flex items-center gap-1.5 text-xs text-muted-foreground">
          <LinkIcon className="h-3.5 w-3.5 shrink-0" aria-hidden />
          Signed up with Google or Discord? Use the button above — those logins have no password here.
        </p>
        <TurnstileWidget
          key={captchaAttempt}
          onToken={setCaptchaToken}
          onExpire={() => setCaptchaToken("")}
          onError={() => setCaptchaToken("")}
        />
        <Button type="submit" disabled={loading || botCheckPending} className="h-11 w-full rounded-[6px] font-semibold">
          {loading ? "Logging in…" : botCheckPending ? "Bot check first…" : "Log in"}
        </Button>
        <SecuredByCloudflare />
      </form>
    </AuthCard>
  );
}