-- The climber's own V grade at each send, for the handicap scoring of the territory game. Null on sends saved before it: they are
-- read from their tier. Additive.
ALTER TABLE `ascents` ADD COLUMN `level_at_send` integer;
