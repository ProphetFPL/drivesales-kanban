// Supabase Edge Function: send-emails
//
// Drains public.email_outbox and delivers each email through Resend.
// Triggered every minute by Supabase Cron (see supabase/sql/schedule-email-worker.sql).
// Runs server-side only; the Resend key never reaches the browser.
//
// Secrets (supabase secrets set ...):
//   RESEND_API_KEY        Resend API key
//   EMAIL_FROM            e.g. "DriveSales Kanban <kanban@drivesales.com>" (verified domain)
//   APP_URL               e.g. https://kanban.drivesales.com (links in emails)
//   EMAIL_WORKER_SECRET   shared secret the cron job sends in the Authorization header
//   EMAIL_DEV_REDIRECT    optional: send EVERY email to this address (testing before go-live)
// Provided automatically: SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY

import { createClient } from "npm:@supabase/supabase-js@2";

interface OutboxRow {
  id: string;
  to_email: string;
  type: string;
  subject: string;
  attempts: number;
  payload: {
    title?: string;
    message?: string;
    card_id?: string | null;
    board_id?: string | null;
    recipient_name?: string;
  };
}

const MAX_ATTEMPTS = 5;

function escapeHtml(s: string): string {
  return s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);
}

function render(row: OutboxRow, appUrl: string) {
  const p = row.payload ?? {};
  const link = p.card_id && p.board_id ? `${appUrl}/boards/${p.board_id}?card=${p.card_id}` : appUrl;
  const cta = row.type === "account_created" ? "Sign in" : "Open the card";
  const greeting = p.recipient_name ? `Hi ${escapeHtml(p.recipient_name.split(" ")[0])},` : "Hi,";
  const html = `<!doctype html><html><body style="margin:0;background:#f4f6fa;font-family:-apple-system,Segoe UI,Roboto,Helvetica,Arial,sans-serif;color:#1f2937">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr><td align="center" style="padding:32px 16px">
<table role="presentation" width="100%" style="max-width:520px;background:#ffffff;border-radius:12px;border:1px solid #e5e7eb" cellpadding="0" cellspacing="0">
<tr><td style="padding:28px 28px 8px"><div style="font-size:13px;font-weight:600;color:#1d64d8">DriveSales Kanban</div>
<h1 style="font-size:18px;margin:12px 0 8px">${escapeHtml(p.title ?? row.subject)}</h1>
<p style="margin:0 0 4px;font-size:14px">${greeting}</p>
<p style="margin:0;font-size:14px;line-height:1.5;color:#374151">${escapeHtml(p.message ?? "")}</p></td></tr>
<tr><td style="padding:20px 28px 28px"><a href="${link}" style="display:inline-block;background:#1d64d8;color:#ffffff;text-decoration:none;font-size:14px;font-weight:600;padding:10px 18px;border-radius:8px">${cta}</a></td></tr>
</table>
<p style="font-size:12px;color:#6b7280;margin:16px 0 0">You can choose which emails you get under Settings → Notifications.</p>
</td></tr></table></body></html>`;
  const text = `${p.title ?? row.subject}\n\n${greeting}\n${p.message ?? ""}\n\n${cta}: ${link}\n\nChoose which emails you get under Settings → Notifications.`;
  return { html, text };
}

Deno.serve(async (req) => {
  const secret = Deno.env.get("EMAIL_WORKER_SECRET");
  if (!secret || req.headers.get("Authorization") !== `Bearer ${secret}`) {
    return new Response("Unauthorized", { status: 401 });
  }

  const resendKey = Deno.env.get("RESEND_API_KEY");
  const from = Deno.env.get("EMAIL_FROM");
  const appUrl = (Deno.env.get("APP_URL") ?? "").replace(/\/$/, "");
  const devRedirect = Deno.env.get("EMAIL_DEV_REDIRECT");
  if (!resendKey || !from || !appUrl) {
    return new Response("Missing RESEND_API_KEY, EMAIL_FROM or APP_URL", { status: 500 });
  }

  const supabase = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, {
    auth: { persistSession: false, autoRefreshToken: false },
  });

  const { data: batch, error } = await supabase.rpc("claim_email_batch", { p_limit: 25 });
  if (error) return new Response(`claim failed: ${error.message}`, { status: 500 });

  let sent = 0;
  let failed = 0;
  for (const row of (batch ?? []) as OutboxRow[]) {
    const { html, text } = render(row, appUrl);
    try {
      const res = await fetch("https://api.resend.com/emails", {
        method: "POST",
        headers: {
          Authorization: `Bearer ${resendKey}`,
          "Content-Type": "application/json",
          // Same outbox row => same idempotency key => never delivered twice.
          "Idempotency-Key": `outbox-${row.id}`,
        },
        body: JSON.stringify({ from, to: [devRedirect || row.to_email], subject: row.subject, html, text }),
      });
      if (!res.ok) throw new Error(`Resend ${res.status}: ${(await res.text()).slice(0, 300)}`);
      await supabase.from("email_outbox").update({ status: "sent", sent_at: new Date().toISOString(), last_error: null }).eq("id", row.id);
      sent++;
    } catch (e) {
      failed++;
      const giveUp = row.attempts >= MAX_ATTEMPTS;
      const backoffMinutes = 2 ** row.attempts; // 2, 4, 8, 16 minutes
      await supabase
        .from("email_outbox")
        .update({
          status: giveUp ? "failed" : "pending",
          last_error: String(e).slice(0, 500),
          next_attempt_at: new Date(Date.now() + backoffMinutes * 60_000).toISOString(),
        })
        .eq("id", row.id);
    }
  }

  return Response.json({ claimed: batch?.length ?? 0, sent, failed });
});
