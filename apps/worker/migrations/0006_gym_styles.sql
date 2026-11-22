-- Style classification for the PROFILE ribbon (Task 15). Mirrors DEFAULT_CONFIG.styles, which the snapshot
-- generator emits. byWall is EMPTY on purpose: the owner has not confirmed an SST wall-to-style map, so no
-- titles are awarded until one is added to gyms.config_json.
UPDATE `gyms` SET `config_json` = json_set(`config_json`, '$.styles', json('{"byTag":{"slab":"SLAB","crimp":"CRIMP","crimps":"CRIMP","overhang":"OVERHANG","compression":"COMPRESSION","dyno":"DYNAMIC","dynamic":"DYNAMIC","coordination":"DYNAMIC"},"byWall":{}}')) WHERE `slug` = 'sst';
