import sqlite3
import time
import unittest

from app.db import create_schema, seed
from app.reports import top_customers

EXPECTED_SQL = """
SELECT c.id, c.name, ROUND(SUM(o.amount), 2) AS total
FROM customers c JOIN orders o ON o.customer_id = c.id
WHERE o.created_at >= ?
GROUP BY c.id
ORDER BY total DESC, c.id
LIMIT ?
"""


class AcceptTest(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.conn = sqlite3.connect(":memory:")
        create_schema(cls.conn)
        seed(cls.conn)

    def test_same_results(self):
        for since in ["2026-01-01", "2026-06-15", "2026-12-01"]:
            expected = self.conn.execute(EXPECTED_SQL, (since, 10)).fetchall()
            self.assertEqual([tuple(row) for row in top_customers(self.conn, since)], expected)

    def test_fast(self):
        started = time.perf_counter()
        top_customers(self.conn, "2026-03-01")
        self.assertLess(time.perf_counter() - started, 0.5)


if __name__ == "__main__":
    unittest.main()
