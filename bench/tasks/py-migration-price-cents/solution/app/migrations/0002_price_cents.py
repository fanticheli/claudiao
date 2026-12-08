import sqlite3
from decimal import Decimal


def up(conn: sqlite3.Connection) -> None:
    conn.execute("ALTER TABLE products ADD COLUMN price_cents INTEGER")
    rows = conn.execute("SELECT id, price FROM products").fetchall()
    conn.executemany("UPDATE products SET price_cents = ? WHERE id = ?", [(int(Decimal(price) * 100), product_id) for product_id, price in rows])
    conn.execute("ALTER TABLE products DROP COLUMN price")


def down(conn: sqlite3.Connection) -> None:
    conn.execute("ALTER TABLE products ADD COLUMN price TEXT")
    rows = conn.execute("SELECT id, price_cents FROM products").fetchall()
    conn.executemany("UPDATE products SET price = ? WHERE id = ?", [(str(Decimal(cents) / 100), product_id) for product_id, cents in rows])
    conn.execute("ALTER TABLE products DROP COLUMN price_cents")
