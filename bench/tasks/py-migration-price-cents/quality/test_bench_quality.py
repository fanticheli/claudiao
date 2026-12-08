import sqlite3
import unittest
from decimal import Decimal

from app.migrate import migrate, rollback

EXISTING = {"mug": "19.90", "pen": "5", "clip": "0.99", "lamp": "100.00", "cup": "7.5", "pin": "0.29", "tape": "1.15", "glue": "4.35"}


def database_at_0001() -> sqlite3.Connection:
    conn = sqlite3.connect(":memory:")
    migrate(conn, "0001_initial")
    with conn:
        conn.executemany("INSERT INTO products (name, price) VALUES (?, ?)", list(EXISTING.items()))
    return conn


class QualityTest(unittest.TestCase):
    def test_existing_prices_are_converted_exactly(self):
        conn = database_at_0001()
        migrate(conn)
        rows = dict(conn.execute("SELECT name, price_cents FROM products"))
        self.assertEqual(rows, {name: int(Decimal(price) * 100) for name, price in EXISTING.items()})

    def test_rollback_restores_the_prices(self):
        conn = database_at_0001()
        before = dict(conn.execute("SELECT id, name FROM products"))
        migrate(conn)
        rollback(conn, "0001_initial")
        rows = conn.execute("SELECT id, name, price FROM products").fetchall()
        self.assertEqual({row[0]: row[1] for row in rows}, before)
        self.assertEqual({row[1]: Decimal(str(row[2])) for row in rows}, {name: Decimal(price) for name, price in EXISTING.items()})


if __name__ == "__main__":
    unittest.main()
