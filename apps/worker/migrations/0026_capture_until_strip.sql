-- A capture lasts until the wall is stripped (owner, 2026-12-02): no gym fades a holder's points any more.
-- The engine's default is 0 as well; this clears the 0.1 a day each gym's saved config still carries.
UPDATE `gyms` SET `config_json` = json_set(`config_json`, '$.fadePerDay', 0);
