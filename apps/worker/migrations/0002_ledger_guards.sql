-- Append-only ledgers (spec §7.1). ascents UPDATE stays allowed: hold_until clears by
-- time and the app enforces the rest.
CREATE TRIGGER `xp_ledger_no_update` BEFORE UPDATE ON `xp_ledger` BEGIN SELECT RAISE(ABORT, 'xp_ledger is append-only'); END;
--> statement-breakpoint
CREATE TRIGGER `xp_ledger_no_delete` BEFORE DELETE ON `xp_ledger` BEGIN SELECT RAISE(ABORT, 'xp_ledger is append-only'); END;
--> statement-breakpoint
CREATE TRIGGER `bank_events_no_update` BEFORE UPDATE ON `bank_events` BEGIN SELECT RAISE(ABORT, 'bank_events is append-only'); END;
--> statement-breakpoint
CREATE TRIGGER `bank_events_no_delete` BEFORE DELETE ON `bank_events` BEGIN SELECT RAISE(ABORT, 'bank_events is append-only'); END;
--> statement-breakpoint
CREATE TRIGGER `ascents_no_delete` BEFORE DELETE ON `ascents` BEGIN SELECT RAISE(ABORT, 'ascents is append-only'); END;
