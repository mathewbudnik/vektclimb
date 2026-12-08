-- Setter app (round 2 fixes): a wall has at most one pending set. Plan the day and round 1's reset both check
-- before they insert; this makes the second of two racing inserts fail instead of leaving two pending sets.
CREATE UNIQUE INDEX `setter_sets_one_pending_uq` ON `setter_sets` (`wall_id`) WHERE `status` = 'pending';
