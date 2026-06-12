import { useEffect } from "react";

const BASE_TITLE = "ShiroScout";

/**
 * Hook to set the document title for a page.
 *
 * @param title - The page-specific title (e.g., "Dashboard", "Services")
 * @param options - Optional configuration
 * @param options.baseTitle - Override the base title (default: "ShiroScout")
 *
 * @example
 * ```tsx
 * usePageTitle("Dashboard");
 * // Sets document.title to "ShiroScout — Dashboard"
 * ```
 */
export function usePageTitle(
  title: string,
  options?: { baseTitle?: string },
): void {
  useEffect(() => {
    const base = options?.baseTitle ?? BASE_TITLE;
    document.title = title ? `${base} — ${title}` : base;

    return () => {
      document.title = base;
    };
  }, [title, options?.baseTitle]);
}

export default usePageTitle;
