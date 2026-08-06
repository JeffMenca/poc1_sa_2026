"use client";

import { useId, useState, type InputHTMLAttributes } from "react";

type InputProps = InputHTMLAttributes<HTMLInputElement> & {
  label: string;
  error?: string;
};

export function Input({ label, error, id, className = "", ...props }: InputProps) {
  const generatedId = useId();
  const inputId = id ?? generatedId;
  const [focused, setFocused] = useState(false);
  const hasValue = Boolean(props.value ?? props.defaultValue);
  const floating = focused || hasValue;

  return (
    <div className={className}>
      <div className="relative">
        <input
          id={inputId}
          {...props}
          onFocus={(e) => {
            setFocused(true);
            props.onFocus?.(e);
          }}
          onBlur={(e) => {
            setFocused(false);
            props.onBlur?.(e);
          }}
          placeholder=""
          className={`peer w-full rounded-lg border bg-transparent px-4 pt-5 pb-2 text-sm text-on-surface outline-none transition-colors ${
            error
              ? "border-error"
              : "border-outline focus:border-primary"
          }`}
        />
        <label
          htmlFor={inputId}
          className={`pointer-events-none absolute left-4 origin-left transition-all ${
            floating
              ? "top-1.5 text-xs"
              : "top-1/2 -translate-y-1/2 text-sm"
          } ${error ? "text-error" : focused ? "text-primary" : "text-on-surface-variant"}`}
        >
          {label}
        </label>
      </div>
      {error && <p className="mt-1.5 px-1 text-xs text-error">{error}</p>}
    </div>
  );
}
