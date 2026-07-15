export type SeedPlayer = { name: string; base_price: number; max_price: number };

export const SEED_PLAYERS: SeedPlayer[] = [
  { name: "Sazid Raiyan", base_price: 100, max_price: 150 },
  { name: "Nameer Iqbal Khan", base_price: 50, max_price: 100 },
];

export const BID_INCREMENT = 10;
