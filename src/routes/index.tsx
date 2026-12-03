import { createFileRoute, Link } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { Wordmark } from "@/components/auction/brand";

export const Route = createFileRoute("/")({
  component: Landing,
});

const STEPS = [
  {
    t: "Upload the list",
    d: "The auctioneer uploads a CSV with each player's name, base price and max price. Players go up in alphabetical order.",
  },
  {
    t: "Captains join",
    d: "Captains enter a 6-letter code and the auctioneer approves them. Every captain gets the same purse.",
  },
  {
    t: "Bid live",
    d: "The opening bid is the base price. Every bid adds the raise and restarts the clock. When it hits zero, the highest bid wins.",
  },
  {
    t: "Max price = re-auction",
    d: "Reach a player's max price and he goes to the back of the queue. The auctioneer raises his max price before he comes back.",
  },
];

function Landing() {
  const [signedIn, setSignedIn] = useState(false);
  useEffect(() => {
    supabase.auth.getUser().then(({ data }) => setSignedIn(!!data.user));
  }, []);
  const to = signedIn ? "/dashboard" : "/auth";

  return (
    <div className="min-h-screen">
      <header className="mx-auto flex max-w-[1300px] items-center justify-between px-6 py-6 md:px-10">
        <Wordmark size="sm" />
        <Link to={to} className="press text-sm font-bold text-violet hover:text-violet-deep">
          {signedIn ? "Dashboard" : "Sign in"}
        </Link>
      </header>

      <section className="mx-auto max-w-[1300px] px-6 pb-16 pt-10 md:px-10 md:pt-20">
        <div className="enter relative overflow-hidden rounded-[2rem] bg-violet px-8 py-14 text-white md:px-16 md:py-24">
          <div
            aria-hidden="true"
            className="pointer-events-none absolute -right-40 -top-40 h-[520px] w-[520px] rounded-full bg-[radial-gradient(circle,rgba(180,190,255,0.45),rgba(124,92,255,0)_70%)]"
          />
          <p className="relative font-mono text-sm tracking-[0.3em] text-white/85">
            THE&nbsp;&nbsp;&nbsp;DRAFT&nbsp;&nbsp;&nbsp;IS&nbsp;&nbsp;&nbsp;YOURS.
          </p>
          <h1 className="relative mt-4 font-anton text-[clamp(4rem,13vw,11rem)] uppercase leading-[0.85] tracking-tight">
            Player
            <br />
            Auction
          </h1>
          <p className="relative mt-6 max-w-lg text-lg text-white/90">
            The live auction room of Copa De Playpen. One auctioneer, up to fifteen captains, every
            bid on the big screen.
          </p>
          <Link
            to={to}
            className="press relative mt-10 inline-flex items-center gap-2 rounded-xl bg-white px-7 py-4 text-base font-bold text-violet-deep hover:bg-lilac"
          >
            {signedIn ? "Open dashboard" : "Enter the room"}
          </Link>
        </div>
      </section>

      <section className="mx-auto max-w-[1300px] px-6 pb-24 md:px-10">
        <p className="label-caps">How it works</p>
        <div className="mt-6 grid gap-10 md:grid-cols-2 lg:grid-cols-4">
          {STEPS.map((s, i) => (
            <div
              key={s.t}
              className="enter border-t-2 border-ink pt-6"
              style={{ ["--d" as string]: i }}
            >
              <span className="font-anton text-5xl text-[#d9d0ff]">0{i + 1}</span>
              <h3 className="mt-3 font-anton text-2xl uppercase text-ink">{s.t}</h3>
              <p className="mt-2 text-[15px] leading-relaxed text-muted-foreground">{s.d}</p>
            </div>
          ))}
        </div>
      </section>

      <footer className="mx-auto flex max-w-[1300px] items-center justify-between border-t border-border px-6 py-6 text-sm text-muted-foreground md:px-10">
        <span>© Copa De Playpen</span>
        <span>Season IV</span>
      </footer>
    </div>
  );
}
