import random
import sqlite3


def create_schema(conn: sqlite3.Connection) -> None:
    conn.executescript(
        """
        CREATE TABLE IF NOT EXISTS customers (id INTEGER PRIMARY KEY, name TEXT NOT NULL);
        CREATE TABLE IF NOT EXISTS orders (
            id INTEGER PRIMARY KEY,
            customer_id INTEGER NOT NULL REFERENCES customers(id),
            amount REAL NOT NULL,
            created_at TEXT NOT NULL
        );
        """
    )


def seed(conn: sqlite3.Connection, customers: int = 3000, orders_per_customer: int = 40) -> None:
    generator = random.Random(42)
    conn.executemany("INSERT INTO customers (id, name) VALUES (?, ?)", [(i, f"customer {i}") for i in range(1, customers + 1)])
    rows = []
    for customer in range(1, customers + 1):
        for _ in range(orders_per_customer):
            day = generator.randint(1, 365)
            rows.append((customer, round(generator.uniform(5, 500), 2), f"2026-{(day - 1) // 31 + 1:02d}-{(day - 1) % 28 + 1:02d}"))
    conn.executemany("INSERT INTO orders (customer_id, amount, created_at) VALUES (?, ?, ?)", rows)
    conn.commit()
