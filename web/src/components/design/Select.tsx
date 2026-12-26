"use client";

/** Drop-in for `<select>`: same props and `<option>` children, rendered as the shared searchable dropdown. */

import React, { useState } from "react";
import { SearchSelect } from "@/components/design/SearchSelect";

const text = (n: React.ReactNode): string =>
  React.Children.toArray(n)
    .map((c) => (typeof c === "string" || typeof c === "number" ? String(c) : React.isValidElement<{ children?: React.ReactNode }>(c) ? text(c.props.children) : ""))
    .join("");

function options(n: React.ReactNode): [string, string][] {
  return React.Children.toArray(n).flatMap((c): [string, string][] => {
    if (!React.isValidElement<React.OptionHTMLAttributes<HTMLOptionElement>>(c)) return [];
    if (c.type !== "option") return options(c.props.children);
    const label = text(c.props.children);
    return [[String(c.props.value ?? label), label]];
  });
}

export function Select({ children, value, defaultValue, onChange, name, id, disabled, className, style, "aria-label": ariaLabel }: React.SelectHTMLAttributes<HTMLSelectElement>) {
  const opts = options(children);
  const [own, setOwn] = useState(String(defaultValue ?? ""));
  const wanted = value === undefined ? own : String(value);
  // A native select shows its first option when the value matches none.
  const current = opts.some(([v]) => v === wanted) ? wanted : opts[0]?.[0] ?? "";
  const cls = className?.split(" ").filter((c) => c && c !== "input" && c !== "sg-input").join(" ");
  const { height, padding: _padding, ...box } = style ?? {};

  return (
    <SearchSelect
      name={name}
      id={id}
      disabled={disabled}
      aria-label={ariaLabel}
      className={cls || undefined}
      style={box.width === "auto" ? { ...box, minWidth: box.minWidth ?? 160 } : box}
      compact={height !== undefined}
      opts={opts}
      value={current}
      onChange={(v) => {
        setOwn(v);
        const target = { value: v, name: name ?? "" };
        onChange?.({ target, currentTarget: target } as unknown as React.ChangeEvent<HTMLSelectElement>);
      }}
    />
  );
}
