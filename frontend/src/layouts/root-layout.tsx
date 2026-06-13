import { useState, useEffect } from "react";
import { Outlet, Link, useLocation } from "react-router-dom";
import { Flame, Moon, Sun, LogOut, LogIn } from "lucide-react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { useSession, authClient } from "@/lib/auth-client";

export function RootLayout() {
  const { data: session, isPending: isSessionPending } = useSession();
  const [dark, setDark] = useState(() => {
    if (typeof window === "undefined") return false;
    return (
      localStorage.getItem("theme") === "dark" ||
      (!localStorage.getItem("theme") && window.matchMedia("(prefers-color-scheme: dark)").matches)
    );
  });

  const location = useLocation();

  useEffect(() => {
    const root = document.documentElement;
    root.classList.toggle("dark", dark);
    localStorage.setItem("theme", dark ? "dark" : "light");
  }, [dark]);

  const navLinks = [
    { to: "/", label: "Home" },
    { to: "/about", label: "About" },
  ];

  const handleSignOut = async () => {
    await authClient.signOut();
  };

  return (
    <div className="flex min-h-screen flex-col">
      <header className="sticky top-0 z-50 w-full border-b bg-background/95 backdrop-blur supports-[backdrop-filter]:bg-background/60">
        <div className="container mx-auto flex h-16 items-center justify-between px-4">
          <Link to="/" className="flex items-center gap-2 font-bold text-xl hover:opacity-80">
            <Flame className="h-6 w-6 text-orange-500" />
            Grill on Scaffolding
          </Link>
          <nav className="flex items-center gap-1">
            {navLinks.map(({ to, label }) => (
              <Link
                key={to}
                to={to}
                className={cn(
                  "rounded-md px-3 py-2 text-sm font-medium transition-colors hover:bg-accent hover:text-accent-foreground",
                  location.pathname === to
                    ? "bg-accent text-accent-foreground"
                    : "text-muted-foreground"
                )}
              >
                {label}
              </Link>
            ))}

            {!isSessionPending && (
              <>
                {session ? (
                  <Button
                    variant="ghost"
                    size="sm"
                    className="gap-2 cursor-pointer text-muted-foreground hover:text-foreground"
                    onClick={handleSignOut}
                  >
                    <LogOut className="h-4 w-4" />
                    <span className="hidden sm:inline">Sign Out</span>
                  </Button>
                ) : (
                  <Link
                    to="/login"
                    className={cn(
                      "rounded-md px-3 py-2 text-sm font-medium transition-colors hover:bg-accent hover:text-accent-foreground flex items-center gap-2",
                      location.pathname === "/login"
                        ? "bg-accent text-accent-foreground"
                        : "text-muted-foreground"
                    )}
                  >
                    <LogIn className="h-4 w-4" />
                    <span className="hidden sm:inline">Sign In</span>
                  </Link>
                )}
              </>
            )}

            <Button
              variant="ghost"
              size="icon"
              onClick={() => setDark((prev) => !prev)}
              aria-label="Toggle dark mode"
              className="cursor-pointer"
            >
              {dark ? <Sun className="h-5 w-5" /> : <Moon className="h-5 w-5" />}
            </Button>
          </nav>
        </div>
      </header>
      <main className="flex-1">
        <div className="container mx-auto px-4 py-8">
          <Outlet />
        </div>
      </main>
      <footer className="border-t py-6">
        <div className="container mx-auto px-4 text-center text-sm text-muted-foreground">
          Built with Express, React, TailwindCSS, and shadcn/ui
        </div>
      </footer>
    </div>
  );
}
