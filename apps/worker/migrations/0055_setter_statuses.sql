-- Setter app (round 4, track P): the crew uses two statuses, Not set (1) and Complete (5). Climbs in planned sets move
-- to those two: 2–4 become Not set, 6 (checked off) becomes Complete. 7 (cut short), and every set that is up or past,
-- stay as they are and keep their old names in history.
UPDATE `setter_climbs` SET `status` = 1
WHERE `status` IN (2, 3, 4) AND `set_id` IN (SELECT `id` FROM `setter_sets` WHERE `status` = 'pending');
--> statement-breakpoint
UPDATE `setter_climbs` SET `status` = 5
WHERE `status` = 6 AND `set_id` IN (SELECT `id` FROM `setter_sets` WHERE `status` = 'pending');
