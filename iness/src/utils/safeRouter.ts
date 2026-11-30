import {
  router as nativeRouter,
  type ImperativeRouter,
} from "expo-router";

const NAVIGATION_LOCK_MS = 750;

let nextAllowedNavigationAt = 0;

function sanitizeRouteArg<T>(arg: T): T {
  if (typeof arg === "string") {
    return arg.replace("/(tabs)/", "/").replace("/(tabs)", "") as unknown as T;
  }
  if (arg && typeof arg === "object" && "pathname" in (arg as any)) {
    const obj = arg as any;
    if (typeof obj.pathname === "string") {
      return {
        ...obj,
        pathname: obj.pathname.replace("/(tabs)/", "/").replace("/(tabs)", ""),
      } as unknown as T;
    }
  }
  return arg;
}

function runGuarded(action: () => void): boolean {
  const now = Date.now();
  if (now < nextAllowedNavigationAt) {
    return false;
  }

  nextAllowedNavigationAt = now + NAVIGATION_LOCK_MS;
  try {
    action();
    return true;
  } catch (error) {
    nextAllowedNavigationAt = 0;
    console.warn("safeRouter navigation error:", error);
    return false;
  }
}

type NavigateArgs = Parameters<ImperativeRouter["navigate"]>;
type PushArgs = Parameters<ImperativeRouter["push"]>;
type ReplaceArgs = Parameters<ImperativeRouter["replace"]>;

/**
 * Shared navigation gate for all press-driven navigation.
 *
 * Normal screen changes should use `navigate`, which reuses the currently
 * focused route. `push` remains available only for flows that intentionally
 * need another instance of a route. Both paths, plus back/replace, ignore
 * rapid follow-up actions while the current transition starts.
 */
export const safeRouter = {
  navigate: (...args: NavigateArgs) => {
    const sanitizedArgs = args.map(sanitizeRouteArg) as NavigateArgs;
    return runGuarded(() => nativeRouter.navigate(...sanitizedArgs));
  },

  push: (...args: PushArgs) => {
    const sanitizedArgs = args.map(sanitizeRouteArg) as PushArgs;
    return runGuarded(() => nativeRouter.push(...sanitizedArgs));
  },

  replace: (...args: ReplaceArgs) => {
    const sanitizedArgs = args.map(sanitizeRouteArg) as ReplaceArgs;
    return runGuarded(() => nativeRouter.replace(...sanitizedArgs));
  },

  back: () => runGuarded(() => nativeRouter.back()),

  canGoBack: () => nativeRouter.canGoBack(),
};

