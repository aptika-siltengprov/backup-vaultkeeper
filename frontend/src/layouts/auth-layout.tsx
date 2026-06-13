import { Navigate, Outlet } from "react-router-dom";
import { useSession } from "@/lib/auth-client";
import { Flame } from "lucide-react";

export function AuthLayout() {
  const { data: session, isPending } = useSession();

  if (isPending) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-background">
        <div className="flex flex-col items-center gap-4">
          <Flame className="h-10 w-10 animate-bounce text-orange-500" />
          <p className="text-sm text-muted-foreground">Checking session...</p>
        </div>
      </div>
    );
  }

  return session ? <Outlet /> : <Navigate to="/login" replace />;
}
