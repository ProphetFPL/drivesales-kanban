import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { KeyRoundIcon } from "lucide-react";
import { getCurrentUser } from "@/lib/auth";
import { SetPasswordForm } from "@/modules/auth/set-password-form";

export const metadata: Metadata = { title: "Choose your password" };

export default async function SetPasswordPage() {
  const user = await getCurrentUser();
  if (!user) redirect("/login");
  if (!user.must_change_password) redirect("/");

  return (
    <main className="flex min-h-svh items-center justify-center bg-board p-4">
      <div className="w-full max-w-sm rounded-2xl border bg-background p-8 shadow-sm">
        <div className="mb-6 flex flex-col items-center text-center">
          <div className="mb-3 flex size-12 items-center justify-center rounded-xl bg-primary text-primary-foreground">
            <KeyRoundIcon className="size-6" />
          </div>
          <h1 className="text-xl font-semibold">Choose your password</h1>
          <p className="mt-1 text-sm text-muted-foreground">
            Welcome, {user.full_name.split(" ")[0]}. Replace the temporary password with one only you know.
          </p>
        </div>
        <SetPasswordForm redirectTo="/" submitLabel="Save and continue" />
      </div>
    </main>
  );
}
