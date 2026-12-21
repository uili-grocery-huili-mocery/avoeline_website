"use client";

import { useFormStatus } from "react-dom";
import React from "react";

type SubmitButtonProps = React.ButtonHTMLAttributes<HTMLButtonElement> & {
  /** Label shown while the enclosing form's action is running. */
  pendingText?: string;
  /**
   * Pending state from the caller. Required when the button sits outside its
   * form (`form="id"`, e.g. a Modal footer): `useFormStatus` only sees an
   * enclosing form, so without this the button never disables and a double
   * click submits twice. Pass the third value of `useActionState`.
   */
  pending?: boolean;
};

/**
 * Submit button for a server-action `<form action={...}>`. It reads the
 * enclosing form's pending state via `useFormStatus` and disables itself while
 * the action runs, preventing duplicate submissions. Render it inside the form,
 * or pass `pending` when it submits a form by id from outside.
 */
export function SubmitButton({
  children,
  pendingText,
  disabled,
  pending: pendingProp,
  ...props
}: SubmitButtonProps) {
  const pending = useFormStatus().pending || Boolean(pendingProp);
  return (
    <button type="submit" {...props} disabled={pending || disabled} aria-busy={pending}>
      {pending ? (pendingText ?? "Processing…") : children}
    </button>
  );
}

export default SubmitButton;
