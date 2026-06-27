import { useToastContext } from "./ToastProvider";

/**
 * Hook to show toast notifications.
 *
 * @example
 * ```tsx
 * const toast = useToast();
 * toast.success("Operation completed successfully");
 * toast.error("Something went wrong");
 * toast.warning("This action cannot be undone");
 * toast.info("Processing your request...");
 * ```
 */
export function useToast() {
  const ctx = useToastContext();

  return {
    show: ctx.toast,
    success: ctx.success,
    error: ctx.error,
    warning: ctx.warning,
    info: ctx.info,
    remove: () => {}, // no-op: ToastProvider auto-dismisses
  };
}

export default useToast;
