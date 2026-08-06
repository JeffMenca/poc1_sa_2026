import type { ButtonHTMLAttributes } from "react";

type ButtonProps = ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: "filled" | "text";
};

export function Button({ variant = "filled", className = "", ...props }: ButtonProps) {
  const base =
    "rounded-full px-6 py-2.5 text-sm font-medium transition-colors disabled:opacity-50 disabled:pointer-events-none";
  const styles =
    variant === "filled"
      ? "bg-primary text-surface hover:bg-primary-hover"
      : "text-primary hover:bg-primary-container";

  return <button className={`${base} ${styles} ${className}`} {...props} />;
}
