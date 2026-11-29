import { useEffect, useRef, useState } from "react";

declare global {
  interface Window {
    turnstile?: {
      render: (el: HTMLElement, opts: any) => string;
      reset: (id: string) => void;
      remove: (id: string) => void;
    };
  }
}

type Props = {
  onVerify: (token: string) => void;
  onError?: (error: Error) => void;
  action?: string;
};

const siteKey = import.meta.env.VITE_TURNSTILE_SITE_KEY;
const turnstileEnabled = !!siteKey && import.meta.env.MODE === "production";

export const TurnstileWidget = ({ onVerify, onError, action }: Props) => {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const widgetId = useRef<string | null>(null);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    if (!turnstileEnabled) return;
    if (!siteKey) return;
    if (window.turnstile) {
      setReady(true);
      return;
    }
    const script = document.createElement("script");
    script.src = "https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit";
    script.async = true;
    script.defer = true;
    script.onload = () => setReady(true);
    script.onerror = () => onError?.(new Error("Failed to load Turnstile"));
    document.body.appendChild(script);
    return () => {
      script.onload = null;
      script.onerror = null;
    };
  }, [onError]);

  useEffect(() => {
    if (!turnstileEnabled || !siteKey || !ready || !containerRef.current || !window.turnstile) return;
    if (widgetId.current) {
      window.turnstile.reset(widgetId.current);
    } else {
      widgetId.current = window.turnstile.render(containerRef.current, {
        sitekey: siteKey,
        action: action || "form",
        callback: (token: string) => onVerify(token),
        "error-callback": () => onError?.(new Error("Turnstile verification failed")),
      });
    }
    return () => {
      if (widgetId.current && window.turnstile?.remove) {
        window.turnstile.remove(widgetId.current);
        widgetId.current = null;
      }
    };
  }, [ready, action, onVerify, onError]);

  if (!turnstileEnabled) return null;

  return (
    <div className="rounded-md border bg-card/60 p-2">
      <div ref={containerRef} className="turnstile-widget" />
    </div>
  );
};
