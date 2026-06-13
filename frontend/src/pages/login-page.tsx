import { useState, useEffect, useTransition } from "react";
import { useNavigate } from "react-router-dom";
import { useSession, authClient } from "@/lib/auth-client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Flame } from "lucide-react";

export function LoginPage() {
  const { data: session, isPending: isSessionPending } = useSession();
  const [mode, setMode] = useState<"password" | "full" | null>(null);
  const [usernameOrEmail, setUsernameOrEmail] = useState("");
  const [password, setPassword] = useState("");
  const [errorMsg, setErrorMsg] = useState("");
  const [isLoggingIn, startTransition] = useTransition();
  const navigate = useNavigate();

  // Redirect if already authenticated
  useEffect(() => {
    if (session) {
      navigate("/");
    }
  }, [session, navigate]);

  // Fetch auth mode configuration on mount
  useEffect(() => {
    let active = true;
    async function fetchConfig() {
      try {
        const res = await fetch("/api/auth/config");
        if (res.ok) {
          const data = (await res.json()) as { mode: "password" | "full" };
          if (active) {
            setMode(data.mode);
          }
        } else {
          if (active) {
            setMode("password");
          }
        }
      } catch (err) {
        if (active) {
          setMode("password");
        }
      }
    }
    fetchConfig();
    return () => {
      active = false;
    };
  }, []);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!password) return;
    if (mode === "full" && !usernameOrEmail) return;

    startTransition(async () => {
      setErrorMsg("");
      try {
        let result;
        if (mode === "password") {
          result = await authClient.signIn.email({
            email: "owner@mail.local",
            password,
          });
        } else {
          // If input contains '@', treat it as email, otherwise treat as username
          if (usernameOrEmail.includes("@")) {
            result = await authClient.signIn.email({
              email: usernameOrEmail,
              password,
            });
          } else {
            result = await authClient.signIn.username({
              username: usernameOrEmail,
              password,
            });
          }
        }

        const { error } = result;

        if (error) {
          setErrorMsg(error.message || "Failed to sign in. Please check your credentials.");
        } else {
          navigate("/");
        }
      } catch (err) {
        setErrorMsg("An unexpected error occurred. Please try again.");
      }
    });
  };

  const isLoading = isSessionPending || mode === null;

  if (isLoading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-background">
        <div className="flex flex-col items-center gap-4">
          <Flame className="h-10 w-10 animate-bounce text-orange-500" />
          <p className="text-sm text-muted-foreground">
            {isSessionPending ? "Checking session..." : "Loading configuration..."}
          </p>
        </div>
      </div>
    );
  }

  // If already authenticated and navigating away, don't show login form
  if (session) {
    return null;
  }

  return (
    <div className="grid min-h-screen grid-cols-1 lg:grid-cols-2">
      {/* Form Side */}
      <div className="flex flex-col justify-between p-8 lg:p-12 bg-background">
        <div className="flex items-center gap-2 font-bold text-xl">
          <Flame className="h-6 w-6 text-orange-500" />
          <span>Grill on Scaffolding</span>
        </div>
        <div className="mx-auto flex w-full max-w-sm flex-col gap-6 justify-center my-auto">
          <div className="flex flex-col gap-2 text-center">
            <h1 className="text-3xl font-bold tracking-tight font-serif">Welcome Back</h1>
            <p className="text-sm text-muted-foreground">
              {mode === "password"
                ? "Enter the owner password to access your dashboard."
                : "Sign in with your email or username."}
            </p>
          </div>
          
          <form onSubmit={handleSubmit} className="flex flex-col gap-4">
            {mode === "full" ? (
              <div className="grid gap-2">
                <Label htmlFor="usernameOrEmail">Email or Username</Label>
                <Input
                  id="usernameOrEmail"
                  type="text"
                  placeholder="name@example.com or username"
                  required
                  value={usernameOrEmail}
                  onChange={(e) => setUsernameOrEmail(e.target.value)}
                  disabled={isLoggingIn}
                  autoFocus
                />
              </div>
            ) : null}

            <div className="grid gap-2">
              <div className="flex items-center justify-between">
                <Label htmlFor="password">Password</Label>
              </div>
              <Input
                id="password"
                type="password"
                placeholder="••••••••"
                required
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                disabled={isLoggingIn}
                autoFocus={mode === "password"}
              />
            </div>

            {errorMsg ? (
              <div className="rounded-md bg-destructive/15 p-3 text-sm text-destructive font-medium border border-destructive/20 animate-in fade-in slide-in-from-top-1 duration-200">
                {errorMsg}
              </div>
            ) : null}

            <Button type="submit" className="w-full cursor-pointer" disabled={isLoggingIn}>
              {isLoggingIn ? "Signing in..." : "Sign in"}
            </Button>
          </form>
        </div>
        <div className="text-center text-xs text-muted-foreground">
          Secure authentication powered by Better Auth
        </div>
      </div>

      {/* Hero Graphic Side (login-05 style) */}
      <div className="relative hidden lg:flex flex-col justify-between p-12 text-white bg-zinc-950">
        <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_center,var(--color-orange-500)_0%,transparent_60%)] opacity-15" />
        <div className="relative z-20 flex items-center gap-2 text-lg font-medium">
          <Flame className="h-6 w-6 text-orange-500" />
          <span>Mee At Work</span>
        </div>
        <div className="relative z-20 my-auto flex flex-col gap-4 max-w-md">
          <h2 className="text-4xl font-bold tracking-tight leading-tight">
            Manage your personal dashboard with confidence.
          </h2>
          <p className="text-zinc-400 text-lg">
            A secure full-stack workbench for tracking progress, running services, and orchestrating tools.
          </p>
        </div>
        <div className="relative z-20 text-sm text-zinc-500">
          © {new Date().getFullYear()} Mee At Work. All rights reserved.
        </div>
      </div>
    </div>
  );
}
