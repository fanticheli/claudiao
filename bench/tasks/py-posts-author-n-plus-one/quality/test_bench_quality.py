import sqlite3
import unittest

from app.db import create_schema, seed
from app.posts import list_posts


class QualityTest(unittest.TestCase):
    def test_query_count_does_not_grow_with_the_page(self):
        conn = sqlite3.connect(":memory:")
        create_schema(conn)
        seed(conn)
        statements = []
        conn.set_trace_callback(lambda sql: statements.append(sql) if sql.lstrip().upper().startswith("SELECT") else None)
        posts = list_posts(conn, 200)
        self.assertEqual(len(posts), 200)
        self.assertLessEqual(len(statements), 2, statements[:5])


if __name__ == "__main__":
    unittest.main()
