-- Personal ink: the colour a player's walls take on their own map. Null until they pick; the app falls back to a default.
ALTER TABLE `players` ADD `ink` text;
