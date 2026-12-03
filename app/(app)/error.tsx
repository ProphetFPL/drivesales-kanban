"use client";

import { AlertTriangleIcon } from "lucide-react";
import { Button } from "@/components/ui/button";

export default function AppError({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return (
    <main className="flex flex-1 items-center justify-center p-6">
      <div className="max-w-md text-center">
        <AlertTriangleIcon className="mx-auto mb-3 size-8 text-amber-500" />
        <h1 className="text-lg font-semibold">This page couldn&apos;t load</h1>
        <p className="mt-1 text-sm text-muted-foreground">
          Something went wrong on our side. Try again, and if it keeps happening, tell a workspace administrator.
          {error.digest && <span className="mt-2 block font-mono text-xs">Reference: {error.digest}</span>}
        </p>
        <Button className="mt-4" onClick={reset}>
          Try again
        </Button>
      </div>
    </main>
  );
}
