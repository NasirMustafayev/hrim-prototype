import { useEffect, useState } from "react";

/**
 * The current time, updated as each minute turns over.
 *
 * A clock that reads `new Date()` during render only moves when something else
 * re-renders the page, which on an idle kiosk is almost never: the attendance
 * query refetches every 30 seconds but re-renders only when its data changes.
 * The clock app's time sat frozen at whenever the page last changed.
 */
export function useNow(): Date {
  const [now, setNow] = useState(() => new Date());

  useEffect(() => {
    let timer: ReturnType<typeof setTimeout>;

    // Re-aligned to the minute boundary every tick rather than a fixed
    // setInterval, which drifts and would flip the display late.
    const schedule = () => {
      const msToNextMinute = 60_000 - (Date.now() % 60_000);
      timer = setTimeout(() => {
        setNow(new Date());
        schedule();
      }, msToNextMinute + 50);
    };
    schedule();

    // Browsers throttle timers in background tabs; a tablet waking from sleep
    // should show the right time straight away, not after the next tick.
    const onVisible = () => {
      if (document.visibilityState === "visible") setNow(new Date());
    };
    document.addEventListener("visibilitychange", onVisible);

    return () => {
      clearTimeout(timer);
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, []);

  return now;
}
