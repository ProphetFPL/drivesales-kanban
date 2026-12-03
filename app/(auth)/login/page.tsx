import type { Metadata } from "next";
import { SquareKanbanIcon } from "lucide-react";
import { LoginForm } from "@/modules/auth/login-form";

export const metadata: Metadata = { title: "Sign in" };

const ERRORS: Record<string, string> = {
  no_access: "Your account is not active. Ask a workspace administrator for access.",
};

export default async function LoginPage({ searchParams }: { searchParams: Promise<{ error?: string; next?: string }> }) {
  const { error, next } = await searchParams;
  return (
    <main className="flex min-h-svh items-center justify-center bg-board p-4">
      <div className="w-full max-w-sm rounded-2xl border bg-background p-8 shadow-sm">
        <div className="mb-6 flex flex-col items-center text-center">
          <div className="mb-3 flex size-12 items-center justify-center rounded-xl bg-primary text-primary-foreground">
            <SquareKanbanIcon className="size-6" />
          </div>
          <h1 className="text-xl font-semibold">DriveSales Kanban</h1>
          <p className="mt-1 text-sm text-muted-foreground">Sign in with your work email</p>
        </div>
        {error && ERRORS[error] && (
          <div role="alert" className="mb-4 rounded-md bg-destructive/10 px-3 py-2 text-sm text-destructive">
            {ERRORS[error]}
            <form action="/auth/signout" method="post" className="mt-1">
              <button type="submit" className="text-sm underline underline-offset-4">
                Sign out and use a different account
              </button>
            </form>
          </div>
        )}
        <LoginForm next={next && next.startsWith("/") && !next.startsWith("//") ? next : "/"} />
        <p className="mt-6 text-center text-xs text-muted-foreground">
          Accounts are created by workspace administrators. Forgot your password? Ask an administrator to reset it.
        </p>
      </div>
    </main>
  );
}
