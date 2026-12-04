import { cn } from "@/lib/utils";

function Skeleton({ className, ...props }: React.HTMLAttributes<HTMLDivElement>) {
  return (
    <div
      className={cn(
        "relative overflow-hidden rounded-md bg-skeleton before:absolute before:inset-0 before:-translate-x-full before:animate-[shimmer-sweep_1.4s_infinite] before:bg-gradient-to-r before:from-transparent before:via-foreground/[0.08] before:to-transparent motion-reduce:before:hidden",
        className,
      )}
      {...props}
    />
  );
}

export { Skeleton };
