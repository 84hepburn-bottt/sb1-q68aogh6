/*
  # Soccer Card Price Tracker - Database Schema

  1. New Tables
    - `cards` - Master card catalog with player, set, year, card number, etc.
    - `card_variants` - Parallels, refractors, numbered versions of base cards
    - `card_prices` - Price history from eBay and 130point with timestamps
    - `user_cards` - Users' personal card collection (cards they've scanned/added)
    - `trending_cards` - Top 100 cards by % price increase, refreshed periodically

  2. Security
    - Enable RLS on all tables
    - `cards`, `card_variants`, `card_prices`, `trending_cards` are readable by all authenticated users
    - `user_cards` restricted to owner only
    - Only service role can insert/update prices and trending data (via edge functions)

  3. Notes
    - Prices stored in cents to avoid floating point issues
    - card_variants links to cards via foreign key for parallel/variant tracking
    - trending_cards stores snapshot data for the top 100 % gainers
*/

-- Master card catalog
CREATE TABLE IF NOT EXISTS cards (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  player_name text NOT NULL,
  team text NOT NULL DEFAULT '',
  card_year integer NOT NULL,
  card_set text NOT NULL DEFAULT '',
  card_number text NOT NULL DEFAULT '',
  sport text NOT NULL DEFAULT 'soccer',
  image_url text DEFAULT '',
  created_at timestamptz DEFAULT now(),
  updated_at timestamptz DEFAULT now()
);

-- Card variants/parallels (refractors, numbered, etc.)
CREATE TABLE IF NOT EXISTS card_variants (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  card_id uuid NOT NULL REFERENCES cards(id) ON DELETE CASCADE,
  variant_name text NOT NULL,
  variant_type text NOT NULL DEFAULT 'parallel',
  print_run integer,
  is_numbered boolean DEFAULT false,
  image_url text DEFAULT '',
  created_at timestamptz DEFAULT now()
);

-- Price history from eBay and 130point
CREATE TABLE IF NOT EXISTS card_prices (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  card_id uuid NOT NULL REFERENCES cards(id) ON DELETE CASCADE,
  variant_id uuid REFERENCES card_variants(id) ON DELETE CASCADE,
  source text NOT NULL CHECK (source IN ('ebay', '130point')),
  price_cents integer NOT NULL,
  listing_url text DEFAULT '',
  sale_type text NOT NULL DEFAULT 'sold' CHECK (sale_type IN ('sold', 'listing', 'bid')),
  recorded_at timestamptz DEFAULT now()
);

-- Users' personal card collection
CREATE TABLE IF NOT EXISTS user_cards (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  card_id uuid NOT NULL REFERENCES cards(id) ON DELETE CASCADE,
  variant_id uuid REFERENCES card_variants(id) ON DELETE SET NULL,
  condition text DEFAULT 'raw' CHECK (condition IN ('raw', 'psa9', 'psa10', 'bgs9.5', 'bgs10', 'sgc10')),
  purchase_price_cents integer,
  acquired_at timestamptz DEFAULT now(),
  notes text DEFAULT '',
  created_at timestamptz DEFAULT now()
);

-- Trending top 100 cards by % increase
CREATE TABLE IF NOT EXISTS trending_cards (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  card_id uuid NOT NULL REFERENCES cards(id) ON DELETE CASCADE,
  variant_id uuid REFERENCES card_variants(id) ON DELETE SET NULL,
  rank integer NOT NULL,
  price_change_pct numeric(10,2) NOT NULL,
  current_price_cents integer NOT NULL,
  previous_price_cents integer NOT NULL,
  volume integer DEFAULT 0,
  snapshot_date date NOT NULL DEFAULT CURRENT_DATE,
  created_at timestamptz DEFAULT now()
);

-- Indexes for common queries
CREATE INDEX IF NOT EXISTS idx_cards_player ON cards(player_name);
CREATE INDEX IF NOT EXISTS idx_cards_set_year ON cards(card_set, card_year);
CREATE INDEX IF NOT EXISTS idx_card_variants_card ON card_variants(card_id);
CREATE INDEX IF NOT EXISTS idx_card_prices_card ON card_prices(card_id);
CREATE INDEX IF NOT EXISTS idx_card_prices_variant ON card_prices(variant_id);
CREATE INDEX IF NOT EXISTS idx_card_prices_recorded ON card_prices(recorded_at DESC);
CREATE INDEX IF NOT EXISTS idx_user_cards_user ON user_cards(user_id);
CREATE INDEX IF NOT EXISTS idx_trending_rank ON trending_cards(rank);
CREATE INDEX IF NOT EXISTS idx_trending_date ON trending_cards(snapshot_date DESC);

-- Enable RLS on all tables
ALTER TABLE cards ENABLE ROW LEVEL SECURITY;
ALTER TABLE card_variants ENABLE ROW LEVEL SECURITY;
ALTER TABLE card_prices ENABLE ROW LEVEL SECURITY;
ALTER TABLE user_cards ENABLE ROW LEVEL SECURITY;
ALTER TABLE trending_cards ENABLE ROW LEVEL SECURITY;

-- Cards: authenticated users can read
CREATE POLICY "Authenticated users can read cards"
  ON cards FOR SELECT
  TO authenticated
  USING (true);

-- Card variants: authenticated users can read
CREATE POLICY "Authenticated users can read variants"
  ON card_variants FOR SELECT
  TO authenticated
  USING (true);

-- Card prices: authenticated users can read
CREATE POLICY "Authenticated users can read prices"
  ON card_prices FOR SELECT
  TO authenticated
  USING (true);

-- User cards: users can only see their own collection
CREATE POLICY "Users can read own cards"
  ON user_cards FOR SELECT
  TO authenticated
  USING (auth.uid() = user_id);

CREATE POLICY "Users can insert own cards"
  ON user_cards FOR INSERT
  TO authenticated
  WITH CHECK (auth.uid() = user_id);

CREATE POLICY "Users can update own cards"
  ON user_cards FOR UPDATE
  TO authenticated
  USING (auth.uid() = user_id)
  WITH CHECK (auth.uid() = user_id);

CREATE POLICY "Users can delete own cards"
  ON user_cards FOR DELETE
  TO authenticated
  USING (auth.uid() = user_id);

-- Trending: authenticated users can read
CREATE POLICY "Authenticated users can read trending"
  ON trending_cards FOR SELECT
  TO authenticated
  USING (true);

-- Service role policies for edge functions to write data
CREATE POLICY "Service role can insert cards"
  ON cards FOR INSERT
  TO service_role
  WITH CHECK (true);

CREATE POLICY "Service role can update cards"
  ON cards FOR UPDATE
  TO service_role
  USING (true)
  WITH CHECK (true);

CREATE POLICY "Service role can insert variants"
  ON card_variants FOR INSERT
  TO service_role
  WITH CHECK (true);

CREATE POLICY "Service role can insert prices"
  ON card_prices FOR INSERT
  TO service_role
  WITH CHECK (true);

CREATE POLICY "Service role can insert trending"
  ON trending_cards FOR INSERT
  TO service_role
  WITH CHECK (true);

CREATE POLICY "Service role can delete trending"
  ON trending_cards FOR DELETE
  TO service_role
  USING (true);
