import importlib
import pkgutil
import re
import sqlite3

from app import migrations

NAME = re.compile(r"^\d{4}_\w+$")


def available() -> list[str]:
    return sorted(module.name for module in pkgutil.iter_modules(migrations.__path__) if NAME.match(module.name))


def applied(conn: sqlite3.Connection) -> list[str]:
    conn.execute("CREATE TABLE IF NOT EXISTS schema_migrations (name TEXT PRIMARY KEY)")
    return sorted(row[0] for row in conn.execute("SELECT name FROM schema_migrations"))


def load(name: str):
    return importlib.import_module(f"app.migrations.{name}")


def migrate(conn: sqlite3.Connection, target: str | None = None) -> None:
    done = set(applied(conn))
    for name in available():
        if target is not None and name > target:
            break
        if name in done:
            continue
        with conn:
            load(name).up(conn)
            conn.execute("INSERT INTO schema_migrations (name) VALUES (?)", (name,))


def rollback(conn: sqlite3.Connection, target: str) -> None:
    for name in reversed(applied(conn)):
        if name <= target:
            break
        with conn:
            load(name).down(conn)
            conn.execute("DELETE FROM schema_migrations WHERE name = ?", (name,))
