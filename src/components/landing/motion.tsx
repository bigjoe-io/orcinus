"use client";

import { useEffect } from "react";

/**
 * Landing-page motion, no libraries:
 *  - writes the scroll position to `--scroll` (px) on <html> so CSS can spin
 *    the coin orbits and drift parallax layers as you scroll;
 *  - marks `[data-reveal]` elements with `data-inview` when they enter the
 *    viewport, which plays their entrance transition (once).
 * Nothing is hidden until this runs (`.motion` on <html>), and reduced-motion
 * users get the page with everything shown and still.
 */
export function ScrollMotion() {
  useEffect(() => {
    const root = document.documentElement;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    root.classList.add("motion");

    let frame = 0;
    const onScroll = () => {
      if (frame) return;
      frame = requestAnimationFrame(() => {
        frame = 0;
        root.style.setProperty("--scroll", String(window.scrollY));
      });
    };
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });

    const io = new IntersectionObserver(
      (entries) => {
        for (const e of entries) {
          if (e.isIntersecting) {
            e.target.setAttribute("data-inview", "");
            io.unobserve(e.target);
          }
        }
      },
      { rootMargin: "0px 0px -12% 0px", threshold: 0.12 },
    );
    document.querySelectorAll("[data-reveal]").forEach((el) => io.observe(el));

    return () => {
      window.removeEventListener("scroll", onScroll);
      io.disconnect();
      cancelAnimationFrame(frame);
      root.classList.remove("motion");
    };
  }, []);
  return null;
}
