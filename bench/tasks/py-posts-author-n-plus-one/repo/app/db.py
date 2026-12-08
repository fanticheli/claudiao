import sqlite3


def create_schema(conn: sqlite3.Connection) -> None:
    conn.executescript(
        """
        CREATE TABLE users (id INTEGER PRIMARY KEY, name TEXT NOT NULL);
        CREATE TABLE posts (
            id INTEGER PRIMARY KEY,
            author_id INTEGER NOT NULL REFERENCES users(id),
            title TEXT NOT NULL,
            published_at TEXT NOT NULL
        );
        """
    )


def seed(conn: sqlite3.Connection, users: int = 40, posts: int = 300) -> None:
    conn.executemany("INSERT INTO users (id, name) VALUES (?, ?)", [(i, f"user {i}") for i in range(1, users + 1)])
    conn.executemany(
        "INSERT INTO posts (id, author_id, title, published_at) VALUES (?, ?, ?, ?)",
        [(i, (i * 7) % users + 1, f"post {i}", f"2026-{(i % 12) + 1:02d}-{(i % 28) + 1:02d}T{i % 24:02d}:00:00") for i in range(1, posts + 1)],
    )
    conn.commit()
