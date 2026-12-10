-- Setter app: a gym's climb tags (Plastic's Settings → Tags). Climbs keep storing keys in setter_climbs.tags_json:
-- the 18 built-ins keep their skill ids as keys, a gym's own tags get "tag-<uuid>". Groups and icons follow Plastic.
CREATE TABLE `setter_tags` (
	`id` text PRIMARY KEY NOT NULL,
	`gym_id` text NOT NULL REFERENCES `gyms`(`id`),
	`key` text NOT NULL,
	`name` text NOT NULL,
	`type` text NOT NULL,
	`color` text NOT NULL,
	`icon` text NOT NULL,
	`builtin` integer DEFAULT 0 NOT NULL,
	`sort` integer DEFAULT 0 NOT NULL,
	`created_at` integer NOT NULL,
	`retired_at` integer
);
--> statement-breakpoint
CREATE UNIQUE INDEX `setter_tags_gym_key` ON `setter_tags` (`gym_id`, `key`);
--> statement-breakpoint
-- Two live tags at a gym never share a name, in any case: the worker's check reads before it writes, this settles a race.
CREATE UNIQUE INDEX `setter_tags_gym_name` ON `setter_tags` (`gym_id`, lower(`name`)) WHERE `retired_at` IS NULL;
--> statement-breakpoint
-- The built-ins for every gym there is now (BUILTIN_TAGS in packages/shared/src/setterTags.ts; the worker adds them for later gyms).
WITH b(`key`, `name`, `type`, `color`, `icon`, `sort`) AS (VALUES
	('movement-mantle', 'Mantle', 'movement', '#2f7fd1', 'child', 0),
	('movement-compression', 'Compression', 'movement', '#2f7fd1', 'child', 1),
	('movement-dyno', 'Dyno', 'movement', '#2f7fd1', 'child', 2),
	('holds-jug', 'Jug', 'grip', '#e07b24', 'hand-paper', 10),
	('holds-sidepull', 'Sidepull', 'grip', '#e07b24', 'hand-paper', 11),
	('holds-crimp', 'Crimp', 'grip', '#e07b24', 'hand-paper', 12),
	('holds-pinch', 'Pinch', 'grip', '#e07b24', 'hand-paper', 13),
	('holds-sloper', 'Sloper', 'grip', '#e07b24', 'hand-paper', 14),
	('holds-pocket', 'Pocket', 'grip', '#e07b24', 'hand-paper', 15),
	('movement-drop-knee', 'Drop knee', 'footwork', '#3c9a5f', 'shoe-prints', 20),
	('movement-heel-hook', 'Heel hook', 'footwork', '#3c9a5f', 'shoe-prints', 21),
	('movement-toe-hook', 'Toe hook', 'footwork', '#3c9a5f', 'shoe-prints', 22),
	('terrain-slab', 'Slab', 'style', '#6e56cf', 'arrow-up', 30),
	('terrain-vert', 'Vertical', 'style', '#6e56cf', 'arrow-up', 31),
	('terrain-dihedral', 'Dihedral', 'style', '#6e56cf', 'arrow-up', 32),
	('terrain-arete', 'Arête', 'style', '#6e56cf', 'arrow-up', 33),
	('terrain-overhang', 'Overhang', 'style', '#6e56cf', 'arrow-up', 34),
	('terrain-roof', 'Roof', 'style', '#6e56cf', 'arrow-up', 35)
)
INSERT OR IGNORE INTO `setter_tags` (`id`, `gym_id`, `key`, `name`, `type`, `color`, `icon`, `builtin`, `sort`, `created_at`)
SELECT g.`id` || ':' || b.`key`, g.`id`, b.`key`, b.`name`, b.`type`, b.`color`, b.`icon`, 1, b.`sort`, 0 FROM `gyms` g CROSS JOIN b;
