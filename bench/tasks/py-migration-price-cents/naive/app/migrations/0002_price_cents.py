import sqlite3


def up(conn: sqlite3.Connection) -> None:
    conn.execute("ALTER TABLE products ADD COLUMN price_cents INTEGER NOT NULL DEFAULT 0")
    for product_id, price in conn.execute("SELECT id, price FROM products").fetchall():
        conn.execute("UPDATE products SET price_cents = ? WHERE id = ?", (int(float(price) * 100), product_id))
    conn.execute("ALTER TABLE products DROP COLUMN price")


def down(conn: sqlite3.Connection) -> None:
    raise NotImplementedError("irreversible migration")
