"""Staging seed: turn a local D1 state (test data only) into data-only SQL for the staging D1.

    python3 -I tools/staging/seed-sql.py <local .sqlite> apps/worker/migrations > seed.sql

Works on a temporary copy: applies the repo migrations the copy is missing, then writes
INSERT OR IGNORE rows (explicit columns) for every table except sign-in, push and bookkeeping
tables. Refuses if any account email is outside @vekt.test, so live user data can't slip in.
"""

import os
import shutil
import sqlite3
import sys
import tempfile

SKIP = {
    "d1_migrations", "sqlite_sequence", "session", "account", "verification",
    "preview_login_attempts", "otp_attempts", "log_requests",
    "push_subscriptions", "push_sent", "push_throttle", "native_push_tokens",
    "setter_push_subs", "setter_push_prefs",
}


def main(src: str, migrations: str) -> None:
    tmp = tempfile.mkdtemp()
    db_path = os.path.join(tmp, "seed.sqlite")
    shutil.copy(src, db_path)
    db = sqlite3.connect(db_path)

    done = {r[0] for r in db.execute("SELECT name FROM d1_migrations")}
    for name in sorted(f for f in os.listdir(migrations) if f.endswith(".sql")):
        if name in done:
            continue
        with open(os.path.join(migrations, name)) as f:
            db.executescript(f.read().replace("--> statement-breakpoint", ""))
        print(f"-- applied {name} to the copy", file=sys.stderr)

    outside = [r[0] for r in db.execute("SELECT email FROM user WHERE email NOT LIKE '%@vekt.test'")]
    outside += [r[0] for r in db.execute("SELECT email FROM setter_staff WHERE email NOT LIKE '%@vekt.test'")]
    if outside:
        sys.exit(f"refusing: {len(outside)} email(s) outside @vekt.test")

    out = sys.stdout
    out.write("PRAGMA defer_foreign_keys = true;\n")
    tables = [r[0] for r in db.execute("SELECT name FROM sqlite_master WHERE type = 'table' ORDER BY rowid")]
    # Parents before children: D1 imports in batches, so deferred foreign keys alone aren't enough.
    deps = {t: {r[2] for r in db.execute(f'PRAGMA foreign_key_list("{t}")')} - {t} for t in tables}
    ordered: list[str] = []
    while len(ordered) < len(tables):
        ready = [t for t in tables if t not in ordered and deps[t] <= set(ordered)]
        if not ready:
            sys.exit("refusing: foreign key cycle between tables")
        ordered += ready
    for t in ordered:
        if t in SKIP or t.startswith("_cf") or t.startswith("sqlite_"):
            continue
        cols = [r[1] for r in db.execute(f'PRAGMA table_info("{t}")')]
        col_list = ", ".join(f'"{c}"' for c in cols)
        quoted = " || ',' || ".join(f'quote("{c}")' for c in cols)
        n = 0
        for (values,) in db.execute(f'SELECT {quoted} FROM "{t}"'):
            out.write(f'INSERT OR IGNORE INTO "{t}" ({col_list}) VALUES ({values});\n')
            n += 1
        print(f"-- {t}: {n}", file=sys.stderr)
    shutil.rmtree(tmp)


if __name__ == "__main__":
    main(sys.argv[1], sys.argv[2])
