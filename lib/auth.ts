import "server-only";
import { cache } from "react";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import type { Profile } from "@/types/domain";

/**
 * Data Access Layer for the signed-in user. getClaims() verifies the JWT;
 * the profile row tells us role and whether the account is active.
 * Cached per request.
 */
export const getCurrentUser = cache(async (): Promise<Profile | null> => {
  const supabase = await createClient();
  const { data: claimsData, error } = await supabase.auth.getClaims();
  const userId = claimsData?.claims?.sub;
  if (error || !userId) return null;

  const { data: profile } = await supabase
    .from("profiles")
    .select("id, full_name, email, avatar_url, role, is_active, must_change_password, created_at, updated_at")
    .eq("id", userId)
    .maybeSingle<Profile>();

  // RLS hides profiles from deactivated users, so a missing row = no access.
  if (!profile || !profile.is_active) return null;
  return profile;
});

/**
 * For pages: redirect to /login when there is no active user, and to
 * /set-password while the account still has a temporary password.
 */
export async function requirePageUser(): Promise<Profile> {
  const user = await getCurrentUser();
  if (!user) redirect("/login?error=no_access");
  if (user.must_change_password) redirect("/set-password");
  return user;
}

export class AuthError extends Error {}

/** For server actions: throws when there is no active user. */
export async function requireActionUser(): Promise<Profile> {
  const user = await getCurrentUser();
  if (!user) throw new AuthError("Your session has ended. Please sign in again.");
  return user;
}

export async function requireWorkspaceAdmin(): Promise<Profile> {
  const user = await requireActionUser();
  if (user.role !== "workspace_admin") {
    throw new AuthError("Only workspace administrators can do that.");
  }
  return user;
}
