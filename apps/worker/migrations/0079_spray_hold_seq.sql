-- The order a setter gives a problem's holds (1, 2, 3), optional per hold. No unique index: a save that swaps two numbers would
-- break it row by row, so uniqueness is checked in the app.
ALTER TABLE `spray_problem_holds` ADD COLUMN `seq` integer;
