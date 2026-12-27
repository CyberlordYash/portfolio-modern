"use client";

import { useEffect, useState } from "react";
import { comeback } from "@/components/stage/comeback";
import { scrollToTarget } from "@/lib/smooth-scroll";

/** The page's own contents list; marks the section being read. */
export default function CaseIndex({ items }: { items: { id: string; label: string }[] }) {
  const [on, setOn] = useState(items[0].id);
  useEffect(() => {
    // A section counts once it crosses a line 40% down the window.
    const io = new IntersectionObserver((es) => es.forEach((e) => e.isIntersecting && setOn(e.target.id)), {
      rootMargin: "-40% 0px -59% 0px",
    });
    items.forEach(({ id }) => {
      const el = document.getElementById(id);
      if (el) io.observe(el);
    });
    return () => io.disconnect();
  }, [items]);
  useEffect(() => {
    const pop = () => (comeback.back = window.location.pathname === "/");
    window.addEventListener("popstate", pop);
    return () => window.removeEventListener("popstate", pop);
  }, []);
  return (
    <nav aria-label="On this page" className="case__index">
      {items.map(({ id, label }, i) => (
        <a
          key={id}
          href={`#${id}`}
          aria-current={on === id || undefined}
          onClick={(e) => {
            e.preventDefault();
            scrollToTarget(id, { offset: -130 });
            history.replaceState(history.state, "", `#${id}`);
          }}
        >
          {String(i + 1).padStart(2, "0")} {label}
        </a>
      ))}
    </nav>
  );
}
