import {
  Badge as BadgeUI,
  BadgeProps as BadgePropsUI,
} from "@/components/ui/badge";
import { Sparkles, Flame, Tag } from "lucide-react";
import { cn } from "@/lib/utils";
type BadgeType = "quantity" | "new" | "hot" | "tag" | null | "";
type BadgeVariant =
  | "default"
  | "primary"
  | "secondary"
  | "destructive"
  | null
  | "";
type BadgePosition =
  | "top-right"
  | "top-left"
  | "bottom-right"
  | "bottom-left"
  | null
  | "";

const OUTLINE_CLASSES: Record<
  "default" | "primary" | "secondary" | "destructive",
  string
> = {
  default: "border-primary text-primary",
  primary: "border-primary text-primary",
  secondary: "border-secondary text-secondary",
  destructive: "border-destructive text-destructive",
};

interface BadgeProps extends Omit<BadgePropsUI, "variant"> {
  type?: BadgeType;
  variant?: BadgeVariant;
  outline?: boolean;
  position?: BadgePosition;
}

const Badge = ({
  children,
  type,
  variant,
  outline,
  position,
  ...props
}: BadgeProps) => {
  const hasPosition = position && position.length > 0;

  const badgeClassName = cn(
    hasPosition && "absolute",
    hasPosition && position === "top-right" && "-top-1 -right-1 z-20",
    hasPosition && position === "top-left" && "-top-1 -left-1 z-20",
    hasPosition && position === "bottom-right" && "-bottom-1 -right-1 z-20",
    hasPosition && position === "bottom-left" && "-bottom-1 -left-1 z-20",
  );
  const className = cn(badgeClassName, props.className);
  const resolvedVariant = (
    variant && variant.length > 0 ? variant : "default"
  ) as "default" | "primary" | "secondary" | "destructive";

  if (type === "quantity") {
    return (
      <BadgeUI
        variant="destructive"
        className={cn(
          className,
          "h-5 min-w-5 px-1.5 flex items-center justify-center text-[10px]",
        )}
      >
        {children}
      </BadgeUI>
    );
  }

  if (type === "new") {
    return (
      <BadgeUI
        variant="secondary"
        className={cn(
          className,
          "bg-primary/10 text-primary border-primary/30",
        )}
      >
        <Sparkles size={12} className="mr-1" />
        {children}
      </BadgeUI>
    );
  }

  if (type === "hot") {
    return (
      <BadgeUI
        variant="secondary"
        className={cn(
          className,
          "bg-amber-500/15 text-amber-700 dark:text-amber-400 border-amber-300 dark:border-amber-600",
        )}
      >
        <Flame size={12} className="mr-1" />
        {children}
      </BadgeUI>
    );
  }
  if (type === "tag") {
    return (
      <BadgeUI
        variant="secondary"
        className={cn(
          className,
          "bg-muted/10 text-muted-foreground border-muted",
        )}
      >
        <Tag size={12} className="mr-1" />
        {children}
      </BadgeUI>
    );
  }
  const uiVariant = outline
    ? "outline"
    : resolvedVariant === "primary"
      ? "default"
      : resolvedVariant;
  const outlineClassName = outline
    ? OUTLINE_CLASSES[resolvedVariant]
    : undefined;

  return (
    <BadgeUI
      {...props}
      variant={uiVariant}
      className={cn(className, outlineClassName, props.className)}
    >
      {children}
    </BadgeUI>
  );
};

Badge.displayName = "Badge";
export { Badge };
