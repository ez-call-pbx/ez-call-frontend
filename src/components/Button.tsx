"use client";

import * as React from "react";
import { Slot } from "@radix-ui/react-slot";
import { cva, type VariantProps } from "class-variance-authority";
import { Save } from "lucide-react";
import { cn } from "@/lib/utils";
import { Tooltip } from "@/components/Tooltip";

const buttonVariants = cva(
  "inline-flex items-center justify-center gap-2 rounded-lg text-sm font-bold transition-all duration-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 disabled:pointer-events-none disabled:opacity-50 [&_svg]:pointer-events-none [&_svg]:shrink-0",
  {
    variants: {
      variant: {
        primary:
          "bg-primary relative text-white shadow-[0_2px_8px_rgba(79,70,229,0.15)] hover:shadow-[0_4px_12px_rgba(79,70,229,0.25)] hover:bg-primary/90 hover:-translate-y-0.5 dark:bg-primary dark:shadow-[0_2px_12px_rgba(79,70,229,0.2)] dark:hover:shadow-[0_4px_16px_rgba(79,70,229,0.35)] dark:hover:bg-primary/80",
        secondary:
          "bg-card relative border border-border text-foreground hover:bg-secondary dark:bg-secondary dark:border-border dark:text-foreground dark:hover:bg-card",
        ghost:
          "text-muted-foreground relative hover:text-primary hover:bg-transparent dark:text-muted-foreground dark:hover:text-primary",
        destructive:
          "bg-red-50 relative text-red-600 border border-red-100 hover:bg-red-100 dark:bg-red-900/20 dark:text-red-400 dark:border-red-800 dark:hover:bg-red-900/30",
        outline:
          "border border-input relative bg-transparent text-foreground hover:bg-secondary dark:border-border dark:text-muted-foreground dark:hover:bg-accent",
        link: "text-primary relative hover:underline underline-offset-4 dark:text-primary",
        toggle:
          "text-muted-foreground relative hover:text-foreground dark:text-muted-foreground dark:hover:text-foreground bg-transparent",
        "toggle-active":
          "bg-card relative text-foreground shadow-sm dark:bg-secondary dark:text-foreground",
      },
      size: {
        sm: "h-8 px-3 text-xs",
        md: "h-10 px-4 py-2",
        lg: "h-10 px-6 py-2.5",
        icon: "h-10 w-10 p-2",
        "icon-sm": "h-8 w-8 p-1.5",
        "icon-lg": "h-10 w-10 p-2.5",
      },
    },
    defaultVariants: {
      variant: "primary",
      size: "md",
    },
  },
);

export interface ButtonProps
  extends
    React.ButtonHTMLAttributes<HTMLButtonElement>,
    VariantProps<typeof buttonVariants> {
  asChild?: boolean;
  active?: boolean;
  altText?: string;
}

const Button = React.forwardRef<HTMLButtonElement, ButtonProps>(
  (
    { className, variant, size, active, disabled, altText, asChild, ...props },
    ref,
  ) => {
    // Se for toggle e estiver ativo, usa variant toggle-active
    const finalVariant =
      variant === "toggle" && active ? "toggle-active" : variant;

    // Adiciona efeito shine ao botão primary
    const shineClass = finalVariant === "primary" ? "btn-shine" : "";

    // Quando `asChild`, o Slot encaminha as props para o filho (ex.: <a>,
    // <Link>). Isso evita o warning "React does not recognize the `asChild`
    // prop on a DOM element" e permite que o conteúdo seja um link real.
    const Comp = asChild ? Slot : "button";

    const buttonEl = (
      <Comp
        className={cn(
          buttonVariants({ variant: finalVariant, size, className }),
          shineClass,
        )}
        ref={ref as React.Ref<HTMLButtonElement>}
        disabled={asChild ? undefined : disabled}
        data-active={active ? "true" : undefined}
        aria-label={altText || props["aria-label"]}
        {...props}
      />
    );

    if (altText || props["aria-label"]) {
      return (
        <Tooltip content={altText || props["aria-label"]}>{buttonEl}</Tooltip>
      );
    }

    return buttonEl;
  },
);

Button.displayName = "Button";

/** Props do CancelButton (padrão: secondary, "Cancelar") */
export interface CancelButtonProps extends Omit<
  ButtonProps,
  "variant" | "size"
> {
  variant?: ButtonProps["variant"];
  size?: ButtonProps["size"];
  children?: React.ReactNode;
}

/** Botão padrão para cancelar/fechar (modais, formulários). */
const CancelButton = React.forwardRef<HTMLButtonElement, CancelButtonProps>(
  (
    { variant = "secondary", size = "md", children = "Cancelar", ...props },
    ref,
  ) => (
    <Button ref={ref} variant={variant} size={size} type="button" {...props}>
      {children}
    </Button>
  ),
);
CancelButton.displayName = "CancelButton";

/** Props do SaveButton (padrão: primary, ícone Save, suporte a loading). */
export interface SaveButtonProps extends Omit<ButtonProps, "variant" | "size"> {
  variant?: ButtonProps["variant"];
  size?: ButtonProps["size"];
  /** Quando true, exibe "Salvando…" e desabilita o botão */
  loading?: boolean;
  /** Texto quando não está loading (padrão: "Salvar") */
  children?: React.ReactNode;
  /** Tamanho do ícone Save (padrão: 18) */
  iconSize?: number;
}

/** Botão padrão para salvar/criar/atualizar (formulários, modais). */
const SaveButton = React.forwardRef<HTMLButtonElement, SaveButtonProps>(
  (
    {
      variant = "primary",
      size = "md",
      loading = false,
      children = "Salvar",
      iconSize = 18,
      disabled,
      ...props
    },
    ref,
  ) => (
    <Button
      ref={ref}
      variant={variant}
      size={size}
      type="submit"
      disabled={disabled ?? loading}
      {...props}
    >
      <Save size={iconSize} />
      {loading ? "Salvando…" : children}
    </Button>
  ),
);
SaveButton.displayName = "SaveButton";

export { Button, buttonVariants, CancelButton, SaveButton };
