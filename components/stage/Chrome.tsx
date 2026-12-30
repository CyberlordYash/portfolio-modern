"use client";

import Link from "next/link";
import React, { useEffect, useRef, useState } from "react";
import { EMAIL, LINKS } from "@/data/portfolio";
import { lockScroll, scrollToTarget } from "@/lib/smooth-scroll";
import { SoundSwitch } from "./Sound";
import { useScrollFrame } from "./useScrollFrame";

/* The fixed frame around the page: a four-column masthead and a line of
   captions along the bottom edge. */

export const NAV = [
  { label: "Work", id: "work" },
  { label: "Projects", id: "projects" },
  { label: "AI", id: "ai" },
  { label: "Stack", id: "stack" },
  { label: "About", id: "about" },
  { label: "Contact", id: "contact" },
];

export const go = (id: string) => (e?: React.MouseEvent) => {
  e?.preventDefault();
  scrollToTarget(id);
  history.replaceState(null, "", id === "home" ? "/" : `#${id}`);
};

/* `ghost` is the paper-coloured copy that lives inside the wedge section
   and is clipped by it, which is how the masthead changes colour along
   the diagonal. It's hidden from assistive tech and the tab order. */
export function Masthead({ ghost = false, away = false }: { ghost?: boolean; /** Not on the homepage: links lead back to it. */ away?: boolean }) {
  const [open, setOpen] = useState(false);
  const [shown, setShown] = useState(false); // stays a moment longer, to leave gracefully
  const tab = ghost ? -1 : undefined;

  useEffect(() => {
    if (!open) return;
    lockScroll(true);
    setShown(true);
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    window.addEventListener("keydown", onKey);
    return () => {
      lockScroll(false);
      window.removeEventListener("keydown", onKey);
    };
  }, [open]);

  const menu = open || shown;
  useEffect(() => {
    if (!menu) return;
    document.documentElement.dataset.menu = ""; // the board steps aside
    return () => void delete document.documentElement.dataset.menu;
  }, [menu]);
  useEffect(() => {
    if (open || !shown) return;
    const t = setTimeout(() => setShown(false), 230);
    return () => clearTimeout(t);
  }, [open, shown]);

  const Tag = ghost ? "div" : "header";
  const Anchor = away ? Link : "a";
  const at = (id: string) => (away ? (id === "home" ? "/" : `/#${id}`) : `#${id}`);
  const to = (id: string) => (away ? undefined : go(id));
  return (
    <Tag className={`mast ${ghost ? "mast--ghost" : ""}`} aria-hidden={ghost || undefined}>
      <div className="grid4 mast__row">
        <Anchor href={at("home")} tabIndex={tab} onClick={to("home")} className="mast__id">
          <span>
            <b>Yash Sachan</b>
            Software engineer
          </span>
        </Anchor>

        <div className="mast__mid">
          <p>
            Backends for trading and AI.
            <br />
            I design them and keep them up.
          </p>
          <nav aria-label={ghost ? undefined : "Main"}>
            <ul>
              {NAV.map((n) => (
                <li key={n.id}>
                  <Anchor href={at(n.id)} tabIndex={tab} onClick={to(n.id)}>
                    {n.label}
                  </Anchor>
                </li>
              ))}
            </ul>
          </nav>
        </div>

        <div className="mast__now">
          <b>Now at Zanskar Securities</b>
          <span>Go, C++, Rust</span>
          <SoundSwitch tabIndex={tab} />
        </div>

        <div className="mast__cta">
          <a href={`mailto:${EMAIL}`} tabIndex={tab} className="is-main">
            Get in touch →
          </a>
          <a href={LINKS.github} tabIndex={tab} target="_blank" rel="noopener noreferrer">
            GitHub profile ↗
          </a>
          <a href={LINKS.leetcode} tabIndex={tab} target="_blank" rel="noopener noreferrer">
            LeetCode profile ↗
          </a>
        </div>

        <button
          type="button"
          tabIndex={tab}
          className="mast__menu"
          aria-expanded={open}
          onClick={() => {
            // The paper copy has no menu of its own.
            if (ghost) document.querySelector<HTMLElement>("header .mast__menu")?.click();
            else setOpen((o) => !o);
          }}
        >
          {open ? "Close" : "Menu"}
        </button>
      </div>

      {menu && !ghost && (
        <div className="menu" data-shut={!open || undefined} data-lenis-prevent>
          <ul>
            {NAV.map((n, i) => (
              <li key={n.id} style={{ animationDelay: `${i * 45}ms` }}>
                <Anchor
                  href={at(n.id)}
                  onClick={(e) => {
                    setOpen(false);
                    if (away) return;
                    e.preventDefault();
                    // After the lock is released, or Lenis ignores the call.
                    setTimeout(go(n.id), 30);
                  }}
                >
                  <span className="cap is-accent">0{i + 1}</span>
                  {n.label}
                </Anchor>
              </li>
            ))}
          </ul>
          <div className="menu__foot cap">
            <a href={`mailto:${EMAIL}`} className="is-main">
              Email →
            </a>
          </div>
        </div>
      )}
    </Tag>
  );
}

/* Bottom captions. They bow out where long reading starts. */
export function Strip({ until }: { until: string }) {
  const [on, setOn] = useState(true);
  const [top, setTop] = useState(true);
  const edge = useRef(Infinity);
  useScrollFrame(
    (scroll) => {
      setOn(scroll < edge.current);
      setTop(scroll < window.innerHeight * 0.4);
    },
    () => {
      const el = document.getElementById(until);
      if (el) edge.current = el.getBoundingClientRect().top + window.scrollY - window.innerHeight * 0.5;
    },
  );
  return (
    <div className="strip grid4 cap" style={{ opacity: on ? 1 : 0 }}>
      <span>Bengaluru, IN</span>
      <span className="strip__threads">
        Distributed systems · Performance engineering · Cloud native infra<span> · Backend architecture</span>
      </span>
      <span className="strip__end">
        <span data-on={!top || undefined}>Open to work</span>
        <span className="strip__box" data-on={top || undefined}>
          <i />
          Open to remote lead roles and eval contracts
        </span>
      </span>
    </div>
  );
}
