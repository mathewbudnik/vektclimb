-- What VEKT sent to Plastic for one setting-day set (the Send to Plastic button, owner only). Written after every step,
-- so a send cut short is finished on the next press and never repeated. One row per VEKT set.
CREATE TABLE `plastic_sends` (
  `vekt_set_id` text PRIMARY KEY NOT NULL,
  `gym_id` text NOT NULL,
  `plastic_wall_id` text NOT NULL,
  `mode` text NOT NULL,
  `plastic_wall_set_id` text,
  `climbs_json` text NOT NULL DEFAULT '[]',
  `started_at` integer NOT NULL,
  `finished_at` integer,
  `stopped` text,
  `sent_by` text
);
