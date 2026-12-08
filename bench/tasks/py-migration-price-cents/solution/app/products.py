import sqlite3


def create_product(conn: sqlite3.Connection, name: str, price_cents: int) -> int:
    with conn:
        cursor = conn.execute("INSERT INTO products (name, price_cents) VALUES (?, ?)", (name, price_cents))
    return int(cursor.lastrowid)


def get_product(conn: sqlite3.Connection, product_id: int) -> dict | None:
    row = conn.execute("SELECT id, name, price_cents FROM products WHERE id = ?", (product_id,)).fetchone()
    if row is None:
        return None
    return {"id": row[0], "name": row[1], "price_cents": row[2]}
