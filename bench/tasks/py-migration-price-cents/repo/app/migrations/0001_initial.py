import sqlite3


def up(conn: sqlite3.Connection) -> None:
    conn.execute("CREATE TABLE products (id INTEGER PRIMARY KEY, name TEXT NOT NULL, price TEXT NOT NULL)")


def down(conn: sqlite3.Connection) -> None:
    conn.execute("DROP TABLE products")
