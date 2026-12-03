import { z } from "zod";

/**
 * Public configuration (safe in the browser). Values are inlined at build time,
 * so each one is read with a literal `process.env.NAME` expression.
 */
const publicSchema = z.object({
  NEXT_PUBLIC_SUPABASE_URL: z.url(),
  NEXT_PUBLIC_SUPABASE_ANON_KEY: z.string().min(1),
  NEXT_PUBLIC_SITE_URL: z.url().default("http://localhost:3000"),
});

export const publicEnv = publicSchema.parse({
  NEXT_PUBLIC_SUPABASE_URL: process.env.NEXT_PUBLIC_SUPABASE_URL ?? "http://localhost:54321",
  NEXT_PUBLIC_SUPABASE_ANON_KEY: process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ?? "missing-anon-key",
  NEXT_PUBLIC_SITE_URL: process.env.NEXT_PUBLIC_SITE_URL || undefined,
});

export const MIN_PASSWORD_LENGTH = 10;

export const ATTACHMENT_BUCKET = "card-attachments";
export const MAX_ATTACHMENT_BYTES = 25 * 1024 * 1024;
