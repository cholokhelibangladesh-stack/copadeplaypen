import { createFileRoute, Link } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { ArrowRight } from "lucide-react";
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
        <Link
          to={to}
          className="rounded-xl bg-white px-4 py-2 text-sm font-bold text-violet-deep ring-1 ring-border hover:bg-lilac"
        >
          {signedIn ? "Dashboard" : "Sign in"}
        </Link>
      </header>

      <section className="mx-auto max-w-[1300px] px-6 pb-16 pt-10 md:px-10 md:pt-20">
        <div className="stage-gradient relative overflow-hidden rounded-[2.5rem] px-8 py-14 text-white md:px-16 md:py-24">
          <div className="pointer-events-none absolute -right-20 -top-20 h-96 w-96 rounded-full bg-white/10 blur-3xl" />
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
            className="relative mt-10 inline-flex items-center gap-2 rounded-2xl bg-white px-6 py-4 text-base font-bold text-violet-deep shadow-xl hover:bg-lilac"
          >
            {signedIn ? "Open dashboard" : "Enter the room"} <ArrowRight size={18} />
          </Link>
        </div>
      </section>

      <section className="mx-auto max-w-[1300px] px-6 pb-24 md:px-10">
        <p className="label-caps">How it works</p>
        <div className="mt-5 grid gap-4 md:grid-cols-2 lg:grid-cols-4">
          {STEPS.map((s, i) => (
            <div key={s.t} className="panel p-6">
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
