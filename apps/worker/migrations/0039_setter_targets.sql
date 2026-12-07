-- Setter app (round 2, stage 5): the gym's target grade spread, JSON weights per grade ("0".."17"). Walls keep theirs in setter_walls.
ALTER TABLE `setter_gyms` ADD COLUMN `grade_targets_json` text;
