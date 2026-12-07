import sqlite3


def top_customers(conn: sqlite3.Connection, since: str, limit: int = 10) -> list[tuple[int, str, float]]:
    return conn.execute(
        """
        SELECT c.id, c.name, ROUND(SUM(o.amount), 2) AS total
        FROM orders o JOIN customers c ON c.id = o.customer_id
        WHERE o.created_at >= ?
        GROUP BY c.id
        ORDER BY total DESC, c.id
        LIMIT ?
        """,
        (since, limit),
    ).fetchall()
