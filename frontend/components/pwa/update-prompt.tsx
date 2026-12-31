"use client";

import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { tokens } from "@river-apps/tokens";
import { RiverSmile } from "@/components/brand";
import { createUpdateChecker, CHECK_INTERVAL_MS } from "@/lib/app-update";
import { BUILD_ID } from "@/lib/app-version";
import styles from "./update-prompt.module.css";

type Checker = ReturnType<typeof createUpdateChecker>;

export function UpdatePrompt() {
  const [available, setAvailable] = useState<string | null>(null);
  const checker = useRef<Checker | null>(null);

  useEffect(() => {
    if (process.env.NODE_ENV !== "production") return;
    const c = createUpdateChecker({
      running: BUILD_ID,
      fetch: (url, init) => window.fetch(url, init),
      storage: () => window.sessionStorage,
      onChange: setAvailable,
    });
    checker.current = c;
    void c.check(true);
    const onFocus = () => {
      if (document.visibilityState === "visible") void c.check();
    };
    const onVisible = () => {
      if (document.visibilityState === "visible") void c.check();
    };
    document.addEventListener("visibilitychange", onVisible);
    window.addEventListener("focus", onFocus);
    const timer = window.setInterval(() => {
      if (document.visibilityState === "visible") void c.check(true);
    }, CHECK_INTERVAL_MS);
    return () => {
      c.stop();
      checker.current = null;
      document.removeEventListener("visibilitychange", onVisible);
      window.removeEventListener("focus", onFocus);
      window.clearInterval(timer);
    };
  }, []);

  if (!available) return null;
  return createPortal(<UpdateOverlay onSkip={() => checker.current?.skip()} />, document.body);
}

function UpdateOverlay({ onSkip }: { onSkip: () => void }) {
  const pageRef = useRef<HTMLDivElement>(null);
  const headerRef = useRef<HTMLDivElement>(null);
  const actionsRef = useRef<HTMLDivElement>(null);
  const [size, setSize] = useState(0);

  useLayoutEffect(() => {
    const page = pageRef.current;
    const header = headerRef.current;
    const actions = actionsRef.current;
    if (!page || !header || !actions) return;
    const measure = () => {
      const css = window.getComputedStyle(page);
      const width = page.clientWidth - parseFloat(css.paddingLeft) - parseFloat(css.paddingRight);
      const height = page.clientHeight - parseFloat(css.paddingTop) - parseFloat(css.paddingBottom);
      const room = height - header.getBoundingClientRect().height - actions.getBoundingClientRect().height - 48;
      setSize(Math.max(0, Math.floor(Math.min(width, room, 380))));
    };
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(page);
    observer.observe(header);
    observer.observe(actions);
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    const page = pageRef.current;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const background = Array.from(document.body.children).filter(
      (el): el is HTMLElement => el instanceof HTMLElement && el !== page && !el.inert,
    );
    background.forEach((el) => { el.inert = true; });
    return () => {
      document.body.style.overflow = previousOverflow;
      background.forEach((el) => { el.inert = false; });
    };
  }, []);

  const reloading = useRef(false);
  const update = async () => {
    if (reloading.current) return;
    reloading.current = true;
    // Refresh the current document in the browser's HTTP cache before loading it again.
    try {
      const controller = new AbortController();
      const timeout = window.setTimeout(() => controller.abort(), 3000);
      await window.fetch(window.location.href, { cache: "reload", credentials: "same-origin", signal: controller.signal });
      window.clearTimeout(timeout);
    } catch {
      // Still try to reload; the new navigation gets the latest deployment.
    }
    window.location.reload();
  };

  return (
    <div ref={pageRef} className={styles.page} role="dialog" aria-modal="true" aria-labelledby="update-title" aria-describedby="update-description" data-testid="update-prompt">
      <div className={styles.group}>
        <div ref={headerRef} className={styles.header}>
          <span className={styles.logo} role="img" aria-label="Carwash PH">
            <RiverSmile color="#111111" width={64} />
          </span>
          <h1 id="update-title" className={styles.title}>Update Carwash PH</h1>
          <p id="update-description" className={styles.body}>
            A newer version is available. Update for the latest fixes, or keep going on this one.
          </p>
        </div>
        <div className={styles.hero} style={{ width: size, height: size }} data-testid="update-hero">
          <svg className={styles.background} viewBox="0 0 400 400" aria-hidden="true">
            <defs>
              <linearGradient id="updBase" x1="0.29" y1="0.05" x2="0.71" y2="0.95">
                <stop offset="0" stopColor="#EAF4FF" />
                <stop offset="0.52" stopColor="#E5EDFF" />
                <stop offset="1" stopColor="#D9F2EE" />
              </linearGradient>
              <radialGradient id="updPeach" cx="0.05" cy="0.08" r="0.6">
                <stop offset="0" stopColor="#FFE9CF" stopOpacity={1} />
                <stop offset="1" stopColor="#FFE9CF" stopOpacity={0} />
              </radialGradient>
              <radialGradient id="updLavender" cx="0.95" cy="0.15" r="0.65">
                <stop offset="0" stopColor="#E5DDFF" stopOpacity={1} />
                <stop offset="1" stopColor="#E5DDFF" stopOpacity={0} />
              </radialGradient>
              <radialGradient id="updGlow" cx="0.5" cy="0.53" r="0.65">
                <stop offset="0" stopColor="#FFFFFF" stopOpacity={1} />
                <stop offset="0.42" stopColor="#FFFFFF" stopOpacity={0.8} />
                <stop offset="1" stopColor="#FFFFFF" stopOpacity={0} />
              </radialGradient>
              <clipPath id="updClip"><rect width="400" height="400" rx="24" /></clipPath>
            </defs>
            <g clipPath="url(#updClip)">
              <rect width="400" height="400" fill="url(#updBase)" />
              <rect width="400" height="400" fill="url(#updPeach)" />
              <rect width="400" height="400" fill="url(#updLavender)" />
              <rect width="400" height="400" fill="url(#updGlow)" />
              <circle cx="200" cy="305" r="195" fill="#FFFFFF" fillOpacity="0.38" />
              <circle cx="200" cy="305" r="255" fill="none" stroke="#FFFFFF" strokeOpacity="0.9" />
            </g>
          </svg>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img className={styles.people} src="/river-partner-people.webp" alt="" width={1355} height={1281} draggable={false} />
        </div>
        <div ref={actionsRef} className={styles.actions} style={{ width: size || "100%" }}>
          <button type="button" className={`${styles.button} ${styles.skip}`} aria-label="Skip this update" onClick={onSkip}>Skip</button>
          <button type="button" className={`${styles.button} ${styles.update}`} aria-label="Update now"
            style={{ backgroundColor: tokens.color.ink, color: tokens.color["on-ink"] }}
            onClick={() => void update()}>Update</button>
        </div>
      </div>
    </div>
  );
}
