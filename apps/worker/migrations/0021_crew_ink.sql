-- Crew ink: the colour a crew's sections take on the Crew Map. Null until a member picks; the app falls back to a default.
ALTER TABLE `crews` ADD `ink` text;
