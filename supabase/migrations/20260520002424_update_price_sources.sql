/*
  # Update price source values

  1. Changes
    - Drop old constraint first, then update data, then add new constraint
    - Alter the source CHECK constraint to allow 'cardladder', '130point', 'ebay_sold'
    - Remove 'ebay' as a valid source

  2. Notes
    - Existing 'ebay' rows are reclassified as 'ebay_sold' since we only track sold listings now
    - CardLadder is a dedicated card pricing platform with historical sales data
*/

-- Drop old constraint
ALTER TABLE card_prices DROP CONSTRAINT IF EXISTS card_prices_source_check;

-- Update existing ebay data to ebay_sold
UPDATE card_prices SET source = 'ebay_sold' WHERE source = 'ebay';

-- Add new constraint with updated sources
ALTER TABLE card_prices ADD CONSTRAINT card_prices_source_check
  CHECK (source IN ('cardladder', '130point', 'ebay_sold'));
