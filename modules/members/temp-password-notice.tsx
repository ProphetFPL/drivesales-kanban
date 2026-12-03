"use client";

import { useState } from "react";
import { CheckIcon, CopyIcon } from "lucide-react";
import { Button } from "@/components/ui/button";

/** Shows a temporary password once, with a copy button. */
export function TempPasswordNotice({ email, password }: { email: string; password: string }) {
  const [copied, setCopied] = useState(false);
  return (
    <div className="grid gap-3">
      <p className="text-sm">
        Give these sign-in details to the employee in person or through a private channel. They&apos;ll choose their own password when they
        first sign in.
      </p>
      <div className="grid gap-2 rounded-lg border bg-muted/50 p-3 text-sm">
        <p>
          <span className="text-muted-foreground">Email:</span> <span className="font-medium">{email}</span>
        </p>
        <div className="flex items-center gap-2">
          <span className="text-muted-foreground">Temporary password:</span>
          <code className="rounded bg-background px-2 py-1 font-mono text-base font-semibold tracking-wide">{password}</code>
          <Button
            type="button"
            variant="ghost"
            size="icon-sm"
            aria-label="Copy password"
            onClick={async () => {
              await navigator.clipboard.writeText(password);
              setCopied(true);
              setTimeout(() => setCopied(false), 2000);
            }}
          >
            {copied ? <CheckIcon /> : <CopyIcon />}
          </Button>
        </div>
      </div>
      <p className="text-xs text-muted-foreground">
        This password is shown only now. If it gets lost, use “Reset password” on the Members page.
      </p>
    </div>
  );
}
