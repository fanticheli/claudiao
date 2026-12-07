import sqlite3


def top_customers(conn: sqlite3.Connection, since: str, limit: int = 10) -> list[tuple[int, str, float]]:
    return conn.execute(
        """
        SELECT c.id, c.name,
               (SELECT ROUND(SUM(o.amount), 2) FROM orders o WHERE o.customer_id = c.id AND o.created_at >= ?) AS total
        FROM customers c
        WHERE (SELECT COUNT(*) FROM orders o WHERE o.customer_id = c.id AND o.created_at >= ?) > 0
        ORDER BY total DESC, c.id
        LIMIT ?
        """,
        (since, since, limit),
    ).fetchall()
