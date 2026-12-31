export const DISMISS_KEY = "mycarwash.update.skipped";
export const CHECK_INTERVAL_MS = 3 * 60 * 1000;
export const MIN_CHECK_GAP_MS = 10 * 1000;

export function shouldPromptUpdate(running: string | null, deployed: unknown, dismissed: string | null): deployed is string {
  if (!running || typeof deployed !== "string" || !deployed) return false;
  return running !== deployed && dismissed !== deployed;
}

type StorageLike = {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
};

type FetchLike = (
  url: string,
  init: { cache: "no-store"; credentials: "same-origin"; headers: Record<string, string> },
) => Promise<{ ok: boolean; json(): Promise<unknown> }>;

/** One lightweight check reads only the deployed build; it never reads Firestore or history. */
export function createUpdateChecker(options: {
  running: string;
  fetch: FetchLike;
  storage: () => StorageLike;
  onChange: (build: string | null) => void;
  now?: () => number;
}) {
  const now = options.now ?? Date.now;
  let lastCheck: number | null = null;
  let inFlight = false;
  let available: string | null = null;
  let memoryDismissed: string | null = null;
  let stopped = false;

  function dismissed(): string | null {
    try {
      return options.storage().getItem(DISMISS_KEY) ?? memoryDismissed;
    } catch {
      return memoryDismissed;
    }
  }

  function setAvailable(next: string | null) {
    if (available === next) return;
    available = next;
    if (!stopped) options.onChange(next);
  }

  return {
    async check(force = false): Promise<void> {
      if (stopped || !options.running || inFlight) return;
      const time = now();
      if (!force && lastCheck !== null && time - lastCheck < MIN_CHECK_GAP_MS) return;
      inFlight = true;
      lastCheck = time;
      try {
        const res = await options.fetch(`/api/version?_v=${time}`, {
          cache: "no-store",
          credentials: "same-origin",
          headers: { Accept: "application/json" },
        });
        if (!res.ok || stopped) return;
        const data = await res.json();
        if (stopped || !data || typeof data !== "object") return;
        const deployed = (data as { build?: unknown }).build;
        if (typeof deployed !== "string" || !deployed) return;
        setAvailable(shouldPromptUpdate(options.running, deployed, dismissed()) ? deployed : null);
      } catch {
        // Offline or an unexpected response: stay quiet and try again later.
      } finally {
        inFlight = false;
      }
    },
    skip(): void {
      if (!available) return;
      memoryDismissed = available;
      try {
        options.storage().setItem(DISMISS_KEY, available);
      } catch {
        // Storage blocked: remember the choice for this page view.
      }
      setAvailable(null);
    },
    stop(): void {
      stopped = true;
    },
  };
}
