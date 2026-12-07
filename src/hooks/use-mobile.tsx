import { useCallback, useSyncExternalStore } from "react";

const MOBILE_BREAKPOINT = 768;

export function useIsMobile(breakpoint = MOBILE_BREAKPOINT) {
  const subscribe = useCallback((onChange: () => void) => {
    const query = window.matchMedia(`(max-width: ${breakpoint - 1}px)`);
    query.addEventListener("change", onChange);
    return () => query.removeEventListener("change", onChange);
  }, [breakpoint]);

  return useSyncExternalStore(subscribe, () => window.innerWidth < breakpoint, () => false);
}
