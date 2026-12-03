import { cn } from "@/lib/utils";

export function Card({ className, ...props }: React.ComponentProps<"section">) {
  return <section className={cn("rounded-xl border bg-background p-5 shadow-xs", className)} {...props} />;
}

export function CardHeader({ title, description, className }: { title: string; description?: React.ReactNode; className?: string }) {
  return (
    <div className={cn("mb-4", className)}>
      <h2 className="font-semibold">{title}</h2>
      {description && <p className="mt-0.5 text-sm text-muted-foreground">{description}</p>}
    </div>
  );
}
