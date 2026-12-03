"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { action } from "@/lib/action";
import { fail, friendlyError, ok } from "@/lib/action-result";
import { requireActionUser } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { NOTIFICATION_TYPES } from "@/types/domain";

export const markNotificationRead = action(z.object({ notificationId: z.uuid() }), async ({ notificationId }) => {
  const me = await requireActionUser();
  const supabase = await createClient();
  const { error } = await supabase.from("notifications").update({ is_read: true }).eq("id", notificationId).eq("user_id", me.id);
  if (error) return fail(friendlyError(error));
  revalidatePath("/notifications");
  return ok();
});

export const markAllNotificationsRead = action(z.object({}), async () => {
  const me = await requireActionUser();
  const supabase = await createClient();
  const { error } = await supabase.from("notifications").update({ is_read: true }).eq("user_id", me.id).eq("is_read", false);
  if (error) return fail(friendlyError(error));
  revalidatePath("/notifications");
  revalidatePath("/");
  return ok();
});

export const setNotificationPreference = action(
  z.object({
    type: z.enum(NOTIFICATION_TYPES as [string, ...string[]]),
    inApp: z.boolean(),
    email: z.boolean(),
  }),
  async ({ type, inApp, email }) => {
    const me = await requireActionUser();
    const supabase = await createClient();
    const { error } = await supabase
      .from("notification_preferences")
      .upsert(
        { user_id: me.id, notification_type: type, in_app_enabled: inApp, email_enabled: email },
        { onConflict: "user_id,notification_type" },
      );
    if (error) return fail(friendlyError(error, "Couldn't save your preference."));
    return ok();
  },
);
