import sqlite3


def list_posts(conn: sqlite3.Connection, limit: int = 50) -> list[dict]:
    rows = conn.execute(
        "SELECT id, author_id, title, published_at FROM posts ORDER BY published_at DESC, id DESC LIMIT ?",
        (limit,),
    ).fetchall()
    return [{"id": row[0], "author_id": row[1], "title": row[2], "published_at": row[3]} for row in rows]
