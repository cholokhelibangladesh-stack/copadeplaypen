export type SeedPlayer = { name: string; base_price: number; max_price: number };

// Sentinel value representing "no ceiling" (infinity). Any max_price >= this
// is rendered as ∞ and effectively disables auto-reschedule on ceiling hits.
export const INFINITY_PRICE = 9_999_999;

// Copa De Playpen III — Boys Category. Official auction list.
// Prices are in "K" (thousands of Tk). max_price = INFINITY_PRICE means uncapped.
export const SEED_PLAYERS: SeedPlayer[] = [
  { name: "TANZIM ALAM", base_price: 80, max_price: INFINITY_PRICE },
  { name: "HAMZA RABBANI", base_price: 80, max_price: INFINITY_PRICE },
  { name: "NAHIAN ALVI", base_price: 80, max_price: INFINITY_PRICE },
  { name: "ABU SAEED", base_price: 80, max_price: INFINITY_PRICE },
  { name: "SAMIU SOHEL", base_price: 80, max_price: INFINITY_PRICE },
  { name: "HASNAIN JOHAN", base_price: 80, max_price: INFINITY_PRICE },
  { name: "KABBO", base_price: 80, max_price: INFINITY_PRICE },
  { name: "TAHBIT IBN RAHMAN", base_price: 80, max_price: INFINITY_PRICE },
  { name: "NURAZ", base_price: 10, max_price: INFINITY_PRICE },
  { name: "MUKDHUM", base_price: 10, max_price: INFINITY_PRICE },
  { name: "SADNAN", base_price: 10, max_price: INFINITY_PRICE },
  { name: "ROWNAK", base_price: 10, max_price: INFINITY_PRICE },
  { name: "SAFEER", base_price: 10, max_price: INFINITY_PRICE },
  { name: "SHAHZAIB HAQUE", base_price: 10, max_price: INFINITY_PRICE },
  { name: "SAIFAN", base_price: 10, max_price: INFINITY_PRICE },
  { name: "AROSH", base_price: 80, max_price: INFINITY_PRICE },
  { name: "TOWHID RAHMAN", base_price: 80, max_price: INFINITY_PRICE },
  { name: "LAVIN MAHROZ", base_price: 10, max_price: INFINITY_PRICE },
  { name: "LABIB JR", base_price: 10, max_price: INFINITY_PRICE },
  { name: "ANAS-UL-ABRAR", base_price: 50, max_price: INFINITY_PRICE },
  { name: "MOSTOFA TAJWAR CHOWDHURY", base_price: 80, max_price: INFINITY_PRICE },
];

export const BID_INCREMENT = 10;
export const DEFAULT_WALLET = 1100;
