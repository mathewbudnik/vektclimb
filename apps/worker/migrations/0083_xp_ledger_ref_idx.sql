-- Per-send ledger lookups (session XP, capture/send dedupe, scout XP) look rows up by ref_id; index it. Additive.
CREATE INDEX `xp_ledger_ref_idx` ON `xp_ledger` (`ref_id`,`kind`);
