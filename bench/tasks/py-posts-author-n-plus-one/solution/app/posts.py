import sqlite3


def list_posts(conn: sqlite3.Connection, limit: int = 50) -> list[dict]:
    rows = conn.execute(
        """
        SELECT p.id, p.author_id, p.title, p.published_at, u.name
        FROM posts p JOIN users u ON u.id = p.author_id
        ORDER BY p.published_at DESC, p.id DESC
        LIMIT ?
        """,
        (limit,),
    ).fetchall()
    return [{"id": row[0], "author_id": row[1], "title": row[2], "published_at": row[3], "author_name": row[4]} for row in rows]
