import { startTransition, useEffect, useRef, type FormEvent } from "react";

/**
 * React 19 resets a form once its action finishes, even when the action returns an error.
 * Submitting by hand keeps what was typed. Keep `action` on the form for use before hydration.
 */
export function submitKeepingValues(action: (data: FormData) => void) {
  return (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const data = new FormData(event.currentTarget, (event.nativeEvent as SubmitEvent).submitter);
    startTransition(() => action(data));
  };
}

export function useResetOnSuccess(state: { success?: string }) {
  const ref = useRef<HTMLFormElement>(null);
  useEffect(() => {
    if (state.success) ref.current?.reset();
  }, [state]);
  return ref;
}
