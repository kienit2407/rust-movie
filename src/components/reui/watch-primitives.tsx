// Adapted from ReUI's Radix/Mira button and Badge (MIT). See docs/watch-player-review.md.
import type { ComponentProps } from "react";
import { cva, type VariantProps } from "class-variance-authority";

const buttonVariants = cva(
  "watch-button group/button inline-flex shrink-0 items-center justify-center whitespace-nowrap select-none disabled:pointer-events-none disabled:opacity-40 [&_svg]:pointer-events-none [&_svg]:shrink-0",
  {
    variants: {
      variant: { default: "watch-button-primary", secondary: "watch-button-secondary", ghost: "watch-button-ghost" },
      size: { default: "watch-button-label", icon: "watch-control", transport: "watch-transport-button" },
    },
    defaultVariants: { variant: "ghost", size: "default" },
  },
);

export function Button({
  className, variant = "ghost", size = "default", type = "button", ...props
}: ComponentProps<"button"> & VariantProps<typeof buttonVariants>) {
  return <button type={type} data-slot="button" data-variant={variant} data-size={size}
    className={buttonVariants({ variant, size, className })} {...props} />;
}

const badgeVariants = cva(
  "relative inline-flex shrink-0 items-center justify-center w-fit border border-transparent font-medium whitespace-nowrap",
  {
    variants: {
      variant: { default: "bg-white/[0.08] text-white/80", info: "bg-[#e85d3a]/15 text-[#ffae95]", outline: "border-white/20 text-white/80" },
      size: { sm: "min-h-5 px-1.5 py-0.5 text-[11px] leading-none gap-1", default: "min-h-6 px-2 py-0.5 text-xs leading-none gap-1" },
      radius: { default: "rounded-sm", full: "rounded-full" },
    },
    defaultVariants: { variant: "default", size: "sm", radius: "default" },
  },
);

export function Badge({ className, variant, size, radius, ...props }: ComponentProps<"span"> & VariantProps<typeof badgeVariants>) {
  return <span data-slot="badge" className={badgeVariants({ variant, size, radius, className })} {...props} />;
}


// A field group may provide the visible focus ring instead of drawing two rings.
export function Input({ className = "", type = "text", ...props }: ComponentProps<"input">) {
  return <input type={type} data-slot="input" className={`min-w-0 font-inherit text-base ${className}`} {...props} />;
}
