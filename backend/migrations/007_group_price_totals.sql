-- A group price becomes the total for that many tickets (2 tickets for 570), not a price per ticket.
-- Any group price saved under the old meaning is converted, so what customers pay does not change.
ALTER TABLE section_price_tiers RENAME COLUMN min_tickets TO tickets;
ALTER TABLE section_price_tiers RENAME COLUMN price_paise TO total_paise;
UPDATE section_price_tiers SET total_paise = total_paise * tickets;
