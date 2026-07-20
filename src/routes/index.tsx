import { createFileRoute, Link } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { COPA_LOGO_URL, SPONSOR_LOGOS, TITLE_SPONSOR } from "@/lib/brand-assets";

export const Route = createFileRoute("/")({
  component: Landing,
});

function Landing() {
  const [signedIn, setSignedIn] = useState(false);
  useEffect(() => {
    supabase.auth.getUser().then(({ data }) => setSignedIn(!!data.user));
  }, []);

  return (
    <div className="relative min-h-screen overflow-hidden bg-background text-foreground">
      {/* Ambient background */}
      <div className="pointer-events-none absolute inset-0 grain">
        <div className="absolute -top-40 left-1/2 h-[600px] w-[900px] -translate-x-1/2 rounded-full bg-silver/10 blur-[120px]" />
        <div className="absolute bottom-0 left-0 h-[400px] w-[400px] rounded-full bg-silver/5 blur-[100px]" />
      </div>

      {/* Nav */}
      <header className="relative z-10 flex items-center justify-between border-b border-border/50 px-6 py-4 md:px-12">
        <div className="flex items-center gap-3">
          <img src={COPA_LOGO_URL} alt="Copa De Playpen logo" className="h-11 w-auto object-contain" />
        </div>
        <nav className="flex items-center gap-2 md:gap-6">
          <div className="hidden items-center gap-2 border-r border-border pr-4 md:flex">
            <span className="font-mono text-[9px] uppercase tracking-[0.3em] text-silver-dim">Title</span>
            <img src={TITLE_SPONSOR.url} alt={`${TITLE_SPONSOR.name} logo`} className="h-9 w-auto object-contain" />
          </div>
          <a href="#how" className="hidden text-xs uppercase tracking-[0.2em] text-muted-foreground hover:text-foreground md:block">How it works</a>
          <a href="#rules" className="hidden text-xs uppercase tracking-[0.2em] text-muted-foreground hover:text-foreground md:block">Rules</a>
          <Link to={signedIn ? "/dashboard" : "/auth"} className="border border-silver/60 px-4 py-2 text-xs font-semibold uppercase tracking-[0.2em] transition hover:bg-foreground hover:text-background">
            {signedIn ? "Dashboard" : "Enter"}
          </Link>
        </nav>
      </header>

      {/* Hero */}
      <section className="relative z-10 overflow-hidden px-6 pt-14 pb-32 md:px-12 md:pt-20">
        {/* Animated grid backdrop */}
        <div className="pointer-events-none absolute inset-0 hero-grid" />

        {/* Vertical rail — left */}
        <div className="pointer-events-none absolute left-4 top-24 hidden flex-col items-center gap-3 md:flex">
          <div className="h-2 w-2 rounded-full bg-silver animate-ticker-pulse" />
          <div className="h-24 w-px bg-gradient-to-b from-silver/60 to-transparent" />
          <span className="font-mono text-[10px] uppercase tracking-[0.4em] text-silver-dim" style={{ writingMode: "vertical-rl" }}>
            Lot · 001 / Live
          </span>
        </div>

        {/* Corner brackets */}
        <div className="pointer-events-none absolute right-6 top-6 h-8 w-8 border-r border-t border-silver/40 md:right-12 md:top-10" />
        <div className="pointer-events-none absolute left-6 bottom-24 h-8 w-8 border-b border-l border-silver/40 md:left-12" />

        {/* Floating orbit (right side) */}
        <div className="pointer-events-none absolute -right-32 top-20 hidden h-[520px] w-[520px] lg:block">
          <div className="absolute inset-0 animate-orbit-spin">
            <div className="absolute inset-0 rounded-full border border-silver/15" />
            <div className="absolute inset-8 rounded-full border border-silver/10" />
            <div className="absolute left-1/2 top-0 -translate-x-1/2 -translate-y-1 h-2 w-2 rounded-full bg-silver shadow-[0_0_20px_2px_rgba(200,212,238,0.6)]" />
          </div>
          <div className="absolute inset-16 animate-orbit-reverse">
            <div className="absolute inset-0 rounded-full border border-dashed border-silver/20" />
            <div className="absolute left-0 top-1/2 -translate-y-1/2 -translate-x-1 h-1.5 w-1.5 rounded-full bg-accent shadow-[0_0_16px_2px_oklch(0.68_0.14_260_/_0.7)]" />
          </div>
          <div className="absolute inset-0 flex items-center justify-center">
            <div className="font-mono text-[10px] uppercase tracking-[0.4em] text-silver-dim animate-ticker-pulse">◉ live floor</div>
          </div>
        </div>

        <div className="relative mx-auto max-w-6xl">
          {/* Top meta row */}
          <div className="animate-rise mb-10 flex flex-wrap items-center gap-4 md:gap-6">
            <span className="relative flex items-center gap-2 border border-silver/40 bg-background/60 px-3 py-1.5 font-mono text-[10px] uppercase tracking-[0.3em] text-silver backdrop-blur">
              <span className="relative flex h-2 w-2">
                <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-red-500 opacity-75" />
                <span className="relative inline-flex h-2 w-2 rounded-full bg-red-500" />
              </span>
              On Air
            </span>
            <span className="font-mono text-[10px] uppercase tracking-[0.4em] text-silver-dim">EST · MMXXVI</span>
            <span className="hidden font-mono text-[10px] uppercase tracking-[0.4em] text-silver-dim sm:inline">/ The Fantasy Draft, Elevated</span>
          </div>

          {/* Massive display headline with mixed typography */}
          <h1 className="display relative text-[clamp(4rem,15vw,14rem)] font-bold leading-[0.82]">
            <span className="animate-rise block text-chrome" style={{ animationDelay: "80ms" }}>
              COPA
              <span className="ml-4 hidden align-super font-mono text-[0.12em] tracking-[0.4em] text-silver-dim md:inline-block">◤ 001</span>
            </span>
            <span
              className="animate-rise block italic font-light text-silver-dim"
              style={{ animationDelay: "180ms", fontFamily: "'Instrument Serif', 'Cormorant Garamond', serif", letterSpacing: "-0.04em" }}
            >
              de<span className="ml-6 inline-block h-[0.08em] w-[0.6em] translate-y-[-0.3em] bg-silver align-middle" />
            </span>
            <span className="animate-rise flex items-end gap-4 text-silver-gradient" style={{ animationDelay: "280ms" }}>
              PLAYPEN
            </span>
          </h1>

          {/* Stat strip */}
          <div className="animate-rise mt-10 grid grid-cols-2 gap-px border border-border bg-border/60 md:grid-cols-4" style={{ animationDelay: "420ms" }}>
            {[
              { k: "Bidders", v: "15", s: "max / room" },
              { k: "Timer", v: "05s", s: "per bid" },
              { k: "Increment", v: "+10", s: "৳ locked" },
              { k: "Host", v: "01", s: "gavel" },
            ].map((s) => (
              <div key={s.k} className="group relative flex items-baseline justify-between bg-background/70 px-5 py-4 backdrop-blur transition-colors hover:bg-card">
                <div>
                  <p className="font-mono text-[9px] uppercase tracking-[0.35em] text-silver-dim">{s.k}</p>
                  <p className="display mt-1 text-3xl text-chrome md:text-4xl">{s.v}</p>
                </div>
                <p className="font-mono text-[9px] uppercase tracking-[0.3em] text-silver-dim">{s.s}</p>
              </div>
            ))}
          </div>

          {/* Sub + CTA row */}
          <div
            className="animate-rise mt-12 flex flex-col items-start gap-6 md:flex-row md:items-end md:justify-between"
            style={{ animationDelay: "520ms" }}
          >
            <div className="max-w-xl">
              <p className="text-lg leading-relaxed text-muted-foreground md:text-xl">
                A live auction house for football drafts. One host. Up to fifteen bidders. A gavel, in real time —
                <span className="italic text-silver"> and the sound of your rivals folding.</span>
              </p>
              <div className="mt-6 flex items-center gap-4">
                <div className="flex -space-x-2">
                  {[0,1,2,3].map((i) => (
                    <div key={i} className="h-7 w-7 rounded-full border border-background bg-gradient-to-br from-silver to-silver-dim" style={{ opacity: 1 - i * 0.15 }} />
                  ))}
                </div>
                <p className="font-mono text-[10px] uppercase tracking-[0.3em] text-silver-dim">
                  <span className="animate-price-flicker inline-block text-silver">◉</span> rooms open now
                </p>
              </div>
            </div>
            <div className="flex flex-col items-start gap-3">
              <Link
                to={signedIn ? "/dashboard" : "/auth"}
                className="group relative overflow-hidden border border-silver bg-foreground px-10 py-4 text-xs font-bold uppercase tracking-[0.3em] text-background transition-transform hover:scale-[1.02]"
              >
                <span className="relative z-10">{signedIn ? "Open Dashboard →" : "Enter The Room →"}</span>
                <div className="animate-shimmer absolute inset-0" />
              </Link>
              <a href="#how" className="font-mono text-[10px] uppercase tracking-[0.4em] text-silver-dim hover:text-foreground">↓ Scroll for the ritual</a>
            </div>
          </div>
        </div>
      </section>


      <section className="relative z-10 border-y border-border/50 px-6 py-12 md:px-12">
        <div className="mx-auto max-w-6xl">
          <div className="flex flex-col items-center gap-3">
            <p className="font-mono text-[10px] uppercase tracking-[0.4em] text-silver-dim">Title Sponsor</p>
            <div className="flex items-center justify-center rounded-sm border border-border bg-card/60 px-10 py-6">
              <img src={TITLE_SPONSOR.url} alt={`${TITLE_SPONSOR.name} logo`} className="h-24 w-auto max-w-[380px] object-contain md:h-28" />
            </div>
          </div>
          <div className="mt-10 flex items-center gap-4">
            <div className="h-px flex-1 bg-border" />
            <p className="font-mono text-[10px] uppercase tracking-[0.4em] text-silver-dim">Powered by</p>
            <div className="h-px flex-1 bg-border" />
          </div>
          <div className="mt-5 grid grid-cols-2 gap-px overflow-hidden border border-border bg-border md:grid-cols-3 lg:grid-cols-5">
            {SPONSOR_LOGOS.map((sponsor) => (
              <div key={sponsor.name} className="flex h-28 items-center justify-center bg-card p-4">
                <img src={sponsor.url} alt={`${sponsor.name} sponsor logo`} loading="lazy" className="max-h-20 max-w-full object-contain" />
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Marquee */}
      <div className="relative z-10 overflow-hidden border-y border-border/50 py-6">
        <div className="animate-marquee flex whitespace-nowrap">
          {Array.from({ length: 2 }).map((_, i) => (
            <div key={i} className="flex shrink-0 items-center gap-12 px-6">
              {["Live Bidding", "Real-Time Sync", "Host Approved", "15 Bidders", "Reschedule Logic", "Bengali Taka", "Zero Latency"].map((w) => (
                <span key={w} className="display text-4xl text-silver-dim">
                  {w} <span className="mx-6 text-silver">✦</span>
                </span>
              ))}
            </div>
          ))}
        </div>
      </div>

      {/* How it works */}
      <section id="how" className="relative z-10 px-6 py-24 md:px-12 md:py-32">
        <div className="mx-auto max-w-6xl">
          <div className="mb-16 flex items-end justify-between">
            <div>
              <p className="text-xs uppercase tracking-[0.4em] text-silver-dim">§ 01</p>
              <h2 className="display mt-4 text-6xl md:text-8xl">The Ritual</h2>
            </div>
            <span className="hidden font-mono text-xs uppercase text-muted-foreground md:block">/ four moves</span>
          </div>
          <div className="grid gap-px bg-border md:grid-cols-4">
            {[
              { n: "01", t: "Host Opens", d: "Create the room. Load your players — names, base price, ceiling." },
              { n: "02", t: "Bidders Arrive", d: "Up to fifteen enter with the join code. Host approves each one." },
              { n: "03", t: "Bidding Live", d: "The board goes hot. Bids stream in. Every keystroke visible." },
              { n: "04", t: "Or Rescheduled", d: "Break the ceiling? The player drops to the back of the queue." },
            ].map((step, i) => (
              <div key={step.n} className="group relative bg-background p-8 transition-colors hover:bg-card md:p-10">
                <p className="font-mono text-xs text-silver-dim">{step.n}</p>
                <h3 className="display mt-8 text-4xl">{step.t}</h3>
                <p className="mt-4 text-sm leading-relaxed text-muted-foreground">{step.d}</p>
                <div className="mt-8 h-px w-8 bg-silver transition-all duration-500 group-hover:w-full" />
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Rules */}
      <section id="rules" className="relative z-10 border-t border-border/50 px-6 py-24 md:px-12 md:py-32">
        <div className="mx-auto grid max-w-6xl gap-12 md:grid-cols-2">
          <div>
            <p className="text-xs uppercase tracking-[0.4em] text-silver-dim">§ 02</p>
            <h2 className="display mt-4 text-6xl md:text-7xl leading-none">
              The <span className="italic font-light text-silver-dim">rules</span><br/>are simple.
            </h2>
          </div>
          <div className="space-y-6">
            {[
              ["Base to Max", "Every player sits between a floor and a ceiling. Bid inside the range."],
              ["Breach = Reschedule", "Cross the ceiling and the player is pushed to the end of the list."],
              ["Host Decides Start", "No one moves without the gavel. The host approves. The host begins."],
              ["Fifteen or Fewer", "The room caps at fifteen bidders. Elegance in constraint."],
            ].map(([k, v], i) => (
              <div key={k} className="flex gap-6 border-b border-border pb-6">
                <span className="display shrink-0 text-4xl text-silver-dim">{String(i+1).padStart(2,"0")}</span>
                <div>
                  <h4 className="display text-2xl">{k}</h4>
                  <p className="mt-2 text-sm text-muted-foreground">{v}</p>
                </div>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* CTA */}
      <section className="relative z-10 border-t border-border/50 px-6 py-32 md:px-12">
        <div className="mx-auto max-w-6xl text-center">
          <p className="text-xs uppercase tracking-[0.4em] text-silver-dim">The gavel is yours</p>
          <h2 className="display mt-6 text-[clamp(3rem,10vw,10rem)] leading-[0.9] text-chrome">
            READY TO<br/>BID?
          </h2>
          <div className="mt-12 flex flex-col items-center justify-center gap-4 md:flex-row">
            <Link to={signedIn ? "/dashboard" : "/auth"} className="group border border-silver bg-foreground px-10 py-5 text-xs font-bold uppercase tracking-[0.3em] text-background hover:bg-silver">
              {signedIn ? "Go to Dashboard →" : "Create Your Room →"}
            </Link>
          </div>
        </div>
      </section>

      <footer className="relative z-10 border-t border-border/50 px-6 py-8 md:px-12">
        <div className="mx-auto flex max-w-6xl flex-col items-center justify-between gap-2 md:flex-row">
          <span className="font-mono text-xs uppercase tracking-widest text-silver-dim">© Copa De Playpen · MMXXVI</span>
          <span className="font-mono text-xs uppercase tracking-widest text-silver-dim">— live · silver · loud —</span>
        </div>
      </footer>
    </div>
  );
}
