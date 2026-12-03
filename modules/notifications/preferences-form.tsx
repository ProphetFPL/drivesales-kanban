"use client";

import { useState, useTransition } from "react";
import { toast } from "sonner";
import { Switch } from "@/components/ui/switch";
import { NOTIFICATION_LABELS } from "@/lib/notification-labels";
import { NOTIFICATION_TYPES, type NotificationPreference, type NotificationType } from "@/types/domain";
import { setNotificationPreference } from "./actions";

type PrefState = Record<NotificationType, { inApp: boolean; email: boolean }>;

export function NotificationPreferencesForm({ initial }: { initial: NotificationPreference[] }) {
  const [prefs, setPrefs] = useState<PrefState>(() => {
    const state = {} as PrefState;
    for (const t of NOTIFICATION_TYPES) {
      const row = initial.find((p) => p.notification_type === t);
      state[t] = { inApp: row?.in_app_enabled ?? true, email: row?.email_enabled ?? NOTIFICATION_LABELS[t].emailDefault };
    }
    return state;
  });
  const [, startTransition] = useTransition();

  function update(type: NotificationType, patch: Partial<{ inApp: boolean; email: boolean }>) {
    const next = { ...prefs[type], ...patch };
    const previous = prefs[type];
    setPrefs((p) => ({ ...p, [type]: next }));
    startTransition(async () => {
      const res = await setNotificationPreference({ type, inApp: next.inApp, email: next.email });
      if (!res.ok) {
        toast.error(res.error);
        setPrefs((p) => ({ ...p, [type]: previous }));
      }
    });
  }

  return (
    <div className="overflow-x-auto">
      <table className="w-full text-sm">
        <thead>
          <tr className="text-left text-xs uppercase tracking-wide text-muted-foreground">
            <th className="pb-2 font-medium">Event</th>
            <th className="w-20 pb-2 text-center font-medium">In app</th>
            <th className="w-20 pb-2 text-center font-medium">Email</th>
          </tr>
        </thead>
        <tbody className="divide-y">
          {NOTIFICATION_TYPES.filter((t) => t !== "account_created").map((t) => (
            <tr key={t}>
              <td className="py-3 pr-4">
                <p className="font-medium">{NOTIFICATION_LABELS[t].label}</p>
                <p className="text-xs text-muted-foreground">{NOTIFICATION_LABELS[t].description}</p>
              </td>
              <td className="py-3 text-center">
                <Switch
                  checked={prefs[t].inApp}
                  onCheckedChange={(v) => update(t, { inApp: v })}
                  aria-label={`${NOTIFICATION_LABELS[t].label}: in app`}
                />
              </td>
              <td className="py-3 text-center">
                <Switch
                  checked={prefs[t].email}
                  onCheckedChange={(v) => update(t, { email: v })}
                  aria-label={`${NOTIFICATION_LABELS[t].label}: email`}
                />
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
