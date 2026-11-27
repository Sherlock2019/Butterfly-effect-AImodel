/**
 * Where a Polymarket event "happens", so the globe can fly there: keyword rules on the market question,
 * then a default per topic. Coordinates are well-known landmarks (approximate); null = no single place.
 */

import type { LL } from "./geo";

export interface MarketPlace extends LL { name: string; altitude: number }

const P = (name: string, lat: number, lon: number, altitude = 25000): MarketPlace => ({ name, lat, lon, altitude });

const WALL_ST = P("Wall Street, New York (NYSE)", 40.7069, -74.0113, 6000);
const FED = P("Federal Reserve, Washington DC", 38.8929, -77.0457, 6000);
const WHITE_HOUSE = P("White House, Washington DC", 38.8977, -77.0365, 6000);
const SILICON = P("Silicon Valley, California", 37.3875, -122.0575, 60000);

const RULES: [RegExp, MarketPlace][] = [
  [/\b(fed|fomc|interest rate|rate (cut|hike)|bps|powell)\b/i, FED],
  [/\b(congress|senate|house of representatives|shutdown)\b/i, P("US Capitol, Washington DC", 38.8899, -77.0091, 6000)],
  [/\b(trump|white house|president|tariff|executive order)\b/i, WHITE_HOUSE],
  [/\b(nvidia|tsmc|chip|semiconductor|gpu|b200|h100|b300)\b/i, P("Hsinchu, Taiwan (chip fabs)", 24.7806, 121.0041, 80000)],
  [/\b(taiwan)\b/i, P("Taiwan Strait", 24.0, 119.5, 600000)],
  [/\b(openai|anthropic|google|apple|meta|microsoft|ai model|chatgpt)\b/i, P("San Francisco Bay Area", 37.7749, -122.4194, 60000)],
  [/\b(spacex|starship)\b/i, P("Starbase, Texas", 25.997, -97.157, 20000)],
  [/\b(tesla|elon|musk)\b/i, P("Austin, Texas", 30.2672, -97.7431, 40000)],
  [/\b(hormuz)\b/i, P("Strait of Hormuz", 26.57, 56.25, 400000)],
  [/\b(bab el-mandeb|red sea|houthi)\b/i, P("Bab el-Mandeb Strait", 12.58, 43.33, 400000)],
  [/\b(iran|tehran|kharg)\b/i, P("Tehran, Iran", 35.6892, 51.389, 300000)],
  [/\b(israel|netanyahu|gaza|hamas)\b/i, P("Jerusalem", 31.7683, 35.2137, 120000)],
  [/\b(ukraine|kyiv|zelensky)\b/i, P("Kyiv, Ukraine", 50.4501, 30.5234, 200000)],
  [/\b(russia|putin|kremlin)\b/i, P("Moscow, Russia", 55.7558, 37.6173, 200000)],
  [/\b(china|xi jinping|beijing)\b/i, P("Beijing, China", 39.9042, 116.4074, 200000)],
  [/\b(venezuela|maduro|caracas)\b/i, P("Caracas, Venezuela", 10.4806, -66.9036, 150000)],
  [/\b(ecb|eurozone|european union|\beu\b)\b/i, P("Frankfurt (European Central Bank)", 50.1109, 8.6821, 60000)],
  [/\b(bank of england|uk |united kingdom|britain)\b/i, P("London", 51.5074, -0.1278, 60000)],
  [/\b(japan|boj|tokyo)\b/i, P("Tokyo", 35.6762, 139.6503, 80000)],
  [/\b(brazil)\b/i, P("Brasília, Brazil", -15.7939, -47.8828, 150000)],
  [/\b(hurricane|atlantic)\b/i, P("Gulf of Mexico / Atlantic", 25.0, -85.0, 2500000)],
  [/\b(el ni[ñn]o|la ni[ñn]a|roni|oni)\b/i, P("Central Pacific (Niño 3.4 region)", 0, -145, 4000000)],
  [/\b(chicago)\b/i, P("Chicago", 41.8781, -87.6298, 40000)],
  [/\b(st\.? louis)\b/i, P("Mississippi River, St. Louis", 38.627, -90.1994, 30000)],
  [/\b(baton rouge)\b/i, P("Mississippi River, Baton Rouge", 30.4515, -91.1871, 30000)],
  [/\b(measles|cdc|pandemic|bird flu)\b/i, P("CDC, Atlanta", 33.7999, -84.3283, 20000)],
  [/\b(s&p|nasdaq|dow|stock|ipo|market cap|recession|inflation|cpi|gdp|treasur)/i, WALL_ST],
];

const TOPIC: Record<string, MarketPlace | null> = {
  economy: WALL_ST, finance: WALL_ST, business: WALL_ST, tech: SILICON,
  geopolitics: P("United Nations, New York", 40.7489, -73.968, 8000), climate: null, science: null,
};

export function placeForMarket(question: string, topic?: string): MarketPlace | null {
  for (const [re, p] of RULES) if (re.test(question)) return p;
  return topic ? TOPIC[topic] ?? null : null;
}
