"use client";

import { useEffect } from "react";

/**
 * Landing-page motion, no libraries:
 *  - `--scroll` (px) and `--hp` (hero progress, 0→1) on <html>, written once
 *    per frame, so CSS can turn the coin orbits and settle the hero phone;
 *  - `data-scrolled` on <html> once the page has moved, for the nav hairline;
 *  - `data-inview` on `[data-reveal]` elements as they enter the viewport.
 * Reduced-motion users get `.motion-reduced`: cross-fades only, nothing moves.
 */
export function ScrollMotion() {
  useEffect(() => {
    const root = document.documentElement;
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    root.classList.add(reduced ? "motion-reduced" : "motion");

    let frame = 0;
    const write = () => {
      frame = 0;
      const y = window.scrollY;
      root.toggleAttribute("data-scrolled", y > 4);
      if (reduced) return;
      root.style.setProperty("--scroll", String(y));
      root.style.setProperty("--hp", Math.min(1, Math.max(0, y / (window.innerHeight * 0.7))).toFixed(4));
    };
    const onScroll = () => {
      if (!frame) frame = requestAnimationFrame(write);
    };
    write();
    window.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("resize", onScroll, { passive: true });

    const io = new IntersectionObserver(
      (entries) => {
        for (const e of entries) {
          if (e.isIntersecting) {
            e.target.setAttribute("data-inview", "");
            io.unobserve(e.target);
          }
        }
      },
      { rootMargin: "0px 0px -10% 0px", threshold: 0.1 },
    );
    document.querySelectorAll("[data-reveal]").forEach((el) => io.observe(el));

    return () => {
      window.removeEventListener("scroll", onScroll);
      window.removeEventListener("resize", onScroll);
      io.disconnect();
      cancelAnimationFrame(frame);
      root.classList.remove("motion", "motion-reduced");
    };
  }, []);
  return null;
}
