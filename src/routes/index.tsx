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
    <div className="min-h-screen bg-background text-foreground">
      {/* Nav */}
      <header className="mx-auto flex max-w-[1400px] items-center justify-between px-8 py-8 md:px-16">
        <img src={COPA_LOGO_URL} alt="Copa De Playpen" className="h-8 w-auto object-contain" />
        <nav className="flex items-center gap-10">
          <a href="#ritual" className="hidden text-[11px] uppercase tracking-[0.24em] text-silver-dim transition hover:text-foreground md:block">Ritual</a>
          <a href="#rules" className="hidden text-[11px] uppercase tracking-[0.24em] text-silver-dim transition hover:text-foreground md:block">Rules</a>
          <a href="#sponsors" className="hidden text-[11px] uppercase tracking-[0.24em] text-silver-dim transition hover:text-foreground md:block">Sponsors</a>
          <Link to={signedIn ? "/dashboard" : "/auth"} className="text-[11px] uppercase tracking-[0.24em] text-foreground underline underline-offset-8 decoration-silver-dim hover:decoration-foreground">
            {signedIn ? "Dashboard" : "Enter"}
          </Link>
        </nav>
      </header>

      {/* Hero — heavy whitespace, restrained typography */}
      <section className="mx-auto max-w-[1400px] px-8 pt-24 pb-40 md:px-16 md:pt-40">
        <div className="grid gap-16 md:grid-cols-12">
          <div className="md:col-span-2">
            <p className="font-mono text-[10px] uppercase tracking-[0.4em] text-silver-dim">01 / Auction</p>
          </div>
          <div className="md:col-span-10">
            <h1 className="display animate-rise text-[clamp(3.5rem,12vw,11rem)] font-light leading-[0.92] tracking-[-0.02em]">
              A quiet room
              <br />
              <span className="italic font-extralight text-silver-dim" style={{ fontFamily: "'Instrument Serif', serif" }}>for a loud </span>
              <span className="font-normal">draft.</span>
            </h1>
          </div>
        </div>

        <div className="mt-32 grid gap-16 md:grid-cols-12">
          <div className="md:col-span-2 md:col-start-3">
            <p className="font-mono text-[10px] uppercase tracking-[0.4em] text-silver-dim">Description</p>
          </div>
          <div className="md:col-span-6">
            <p className="text-lg leading-[1.7] text-foreground/85 md:text-xl">
              Copa de Playpen is a live auction house for football drafts. One host, up to fifteen bidders, a five-second gavel. Nothing more than what a room needs.
            </p>
            <div className="mt-14 flex items-center gap-10">
              <Link
                to={signedIn ? "/dashboard" : "/auth"}
                className="group inline-flex items-center gap-3 text-[11px] uppercase tracking-[0.3em] text-foreground"
              >
                <span className="border-b border-foreground pb-1">{signedIn ? "Open dashboard" : "Enter the room"}</span>
                <span className="transition-transform group-hover:translate-x-1">→</span>
              </Link>
              <a href="#ritual" className="text-[11px] uppercase tracking-[0.3em] text-silver-dim hover:text-foreground">
                ↓ Read
              </a>
            </div>
          </div>
        </div>

        {/* Quiet stat row */}
        <div className="mt-40 grid grid-cols-2 gap-y-10 border-t border-border pt-10 md:grid-cols-4">
          {[
            { k: "Bidders", v: "15" },
            { k: "Timer", v: "05s" },
            { k: "Increment", v: "৳10" },
            { k: "Host", v: "01" },
          ].map((s) => (
            <div key={s.k}>
              <p className="font-mono text-[10px] uppercase tracking-[0.35em] text-silver-dim">{s.k}</p>
              <p className="display mt-4 text-4xl font-light md:text-5xl">{s.v}</p>
            </div>
          ))}
        </div>
      </section>

      {/* Ritual */}
      <section id="ritual" className="mx-auto max-w-[1400px] border-t border-border px-8 py-32 md:px-16 md:py-48">
        <div className="grid gap-16 md:grid-cols-12">
          <div className="md:col-span-4">
            <p className="font-mono text-[10px] uppercase tracking-[0.4em] text-silver-dim">02 / Ritual</p>
            <h2 className="display mt-8 text-5xl font-light leading-[0.95] tracking-[-0.01em] md:text-6xl">
              Four moves.
              <br />
              <span className="italic font-extralight text-silver-dim" style={{ fontFamily: "'Instrument Serif', serif" }}>Nothing else.</span>
            </h2>
          </div>
          <div className="md:col-span-7 md:col-start-6">
            <ol className="divide-y divide-border">
              {[
                { t: "Host opens", d: "Create a room. The player list loads automatically." },
                { t: "Bidders arrive", d: "Up to fifteen enter with a six-character code. The host approves." },
                { t: "Bidding live", d: "Every bid restarts a five-second clock. Ten-taka increments." },
                { t: "Or rescheduled", d: "Cross the ceiling and the player is pushed to the end of the queue." },
              ].map((step, i) => (
                <li key={step.t} className="flex items-baseline gap-8 py-8">
                  <span className="font-mono text-[10px] tracking-[0.3em] text-silver-dim">0{i + 1}</span>
                  <div>
                    <h3 className="display text-2xl font-normal">{step.t}</h3>
                    <p className="mt-2 text-sm leading-relaxed text-muted-foreground">{step.d}</p>
                  </div>
                </li>
              ))}
            </ol>
          </div>
        </div>
      </section>

      {/* Rules */}
      <section id="rules" className="mx-auto max-w-[1400px] border-t border-border px-8 py-32 md:px-16 md:py-48">
        <div className="grid gap-16 md:grid-cols-12">
          <div className="md:col-span-4">
            <p className="font-mono text-[10px] uppercase tracking-[0.4em] text-silver-dim">03 / Rules</p>
            <h2 className="display mt-8 text-5xl font-light leading-[0.95] tracking-[-0.01em] md:text-6xl">
              Simple, on <span className="italic font-extralight text-silver-dim" style={{ fontFamily: "'Instrument Serif', serif" }}>purpose.</span>
            </h2>
          </div>
          <div className="md:col-span-7 md:col-start-6 grid gap-10 sm:grid-cols-2">
            {[
              ["Base to Max", "Every player sits between a floor and a ceiling."],
              ["Breach = Reschedule", "Cross the ceiling and the player is queued last."],
              ["Host decides start", "No one moves without the gavel."],
              ["Fifteen or fewer", "The room caps at fifteen. Elegance in constraint."],
            ].map(([k, v]) => (
              <div key={k}>
                <h4 className="display text-lg font-normal text-foreground">{k}</h4>
                <p className="mt-2 text-sm leading-relaxed text-muted-foreground">{v}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Sponsors */}
      <section id="sponsors" className="mx-auto max-w-[1400px] border-t border-border px-8 py-32 md:px-16 md:py-40">
        <div className="grid gap-16 md:grid-cols-12">
          <div className="md:col-span-4">
            <p className="font-mono text-[10px] uppercase tracking-[0.4em] text-silver-dim">04 / Sponsors</p>
            <h2 className="display mt-8 text-5xl font-light leading-[0.95] tracking-[-0.01em] md:text-6xl">
              With <span className="italic font-extralight text-silver-dim" style={{ fontFamily: "'Instrument Serif', serif" }}>thanks.</span>
            </h2>
          </div>
          <div className="md:col-span-7 md:col-start-6">
            <p className="font-mono text-[10px] uppercase tracking-[0.4em] text-silver-dim">Title sponsor</p>
            <div className="mt-6 flex items-center">
              <img src={TITLE_SPONSOR.url} alt={TITLE_SPONSOR.name} className="h-24 w-auto object-contain md:h-28" />
            </div>
            <div className="mt-16 flex items-center gap-6">
              <p className="font-mono text-[10px] uppercase tracking-[0.4em] text-silver-dim">Powered by</p>
              <div className="h-px flex-1 bg-border" />
            </div>
            <div className="mt-8 grid grid-cols-2 items-center justify-items-center gap-x-10 gap-y-12 sm:grid-cols-3">
              {SPONSOR_LOGOS.map((s) => (
                <div key={s.name} className="flex h-16 w-full items-center justify-center">
                  <img
                    src={s.url}
                    alt={s.name}
                    loading="lazy"
                    className="max-h-14 max-w-full object-contain"
                    style={{ transform: `scale(${s.scale ?? 1})`, transformOrigin: "center" }}
                  />
                </div>
              ))}
            </div>
          </div>
        </div>
      </section>

      {/* Closing */}
      <section className="mx-auto max-w-[1400px] border-t border-border px-8 py-40 md:px-16 md:py-56">
        <div className="grid gap-16 md:grid-cols-12">
          <div className="md:col-span-2">
            <p className="font-mono text-[10px] uppercase tracking-[0.4em] text-silver-dim">— End</p>
          </div>
          <div className="md:col-span-10">
            <h2 className="display text-[clamp(3rem,10vw,9rem)] font-light leading-[0.9] tracking-[-0.02em]">
              The gavel
              <br />
              <span className="italic font-extralight text-silver-dim" style={{ fontFamily: "'Instrument Serif', serif" }}>is yours.</span>
            </h2>
            <div className="mt-16">
              <Link
                to={signedIn ? "/dashboard" : "/auth"}
                className="group inline-flex items-center gap-3 text-[11px] uppercase tracking-[0.3em] text-foreground"
              >
                <span className="border-b border-foreground pb-1">{signedIn ? "Open dashboard" : "Create your room"}</span>
                <span className="transition-transform group-hover:translate-x-1">→</span>
              </Link>
            </div>
          </div>
        </div>
      </section>

      <footer className="mx-auto flex max-w-[1400px] items-center justify-between border-t border-border px-8 py-8 md:px-16">
        <span className="font-mono text-[10px] uppercase tracking-[0.3em] text-silver-dim">© Copa De Playpen · MMXXVI</span>
        <span className="font-mono text-[10px] uppercase tracking-[0.3em] text-silver-dim">Live · Silver · Quiet</span>
      </footer>
    </div>
  );
}
