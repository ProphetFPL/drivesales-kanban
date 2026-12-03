import Link from "next/link";

export default function NotFound() {
  return (
    <main className="flex min-h-svh items-center justify-center p-6">
      <div className="text-center">
        <p className="text-sm font-medium text-primary">404</p>
        <h1 className="mt-1 text-xl font-semibold">Not found</h1>
        <p className="mt-1 text-sm text-muted-foreground">This page or item doesn&apos;t exist, or it was deleted.</p>
        <Link href="/" className="mt-4 inline-block text-sm text-primary hover:underline">
          Back to Home
        </Link>
      </div>
    </main>
  );
}
