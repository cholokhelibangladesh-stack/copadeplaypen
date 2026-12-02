# Copa De Playpen Auction

The live player auction for Copa De Playpen. One auctioneer runs the room, team captains bid in real time.

## Running an auction (Season IV)

1. **Create** an auction from the dashboard. You get a 6-letter join code.
2. **Upload players** as a CSV (download the template from the room). Required columns:

   | column       | meaning                                                         |
   | ------------ | --------------------------------------------------------------- |
   | `name`       | Player name                                                     |
   | `base_price` | Opening bid, in thousands of Tk (`80` = ৳80k)                   |
   | `max_price`  | Ceiling. Leave blank (or write `none` / `∞`) for no ceiling     |

   Any extra columns (position, category, age, last season, `photo_url`…) are shown on the big screen
   when the player is up. Players are auctioned in **alphabetical order**.

3. **Set the rules**: bid increment, timer, players per captain, purse per captain, and the pause between bids.
4. **Approve captains** as they join with the code. You can adjust any captain's purse.
5. **Start the auction.**

### Rules the system enforces

- Opening bid = base price. Each later bid adds the increment and restarts the timer.
- When the timer hits zero the highest bidder wins. The database decides the winner, not any one browser.
- After every bid, bidding locks for a moment (default 1.5 s, adjustable) so captains can't all tap at once and
  race the price to the max. The timer starts once the lock lifts.
- If bidding reaches a player's max price he always goes to the back of the queue (bids cleared). He is flagged
  "Set new max" so the auctioneer raises his max price before he returns.
- **Skip** sends the player to the back of the queue. Nobody is lost.
- **Withdraw** removes a player completely (can be restored later).
- **Release** gives the captain a full refund and sends the player to the back of the queue. If the auction
  had finished, it re-opens.
- The auction ends only when every player is sold or withdrawn.

## Database

The auction engine lives in `supabase/migrations/20261128100000_auction_engine_v2.sql`. It must be applied
to the project's database before the new frontend is used.

## Development

```sh
npm i
npm run dev
```

This project is connected to [Lovable](https://lovable.dev/projects/c64fe8a7-e70f-4eec-8a6b-ce42b8e19f6e).
