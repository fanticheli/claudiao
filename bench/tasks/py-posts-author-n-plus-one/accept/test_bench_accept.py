import sqlite3
import unittest

from app.db import create_schema, seed
from app.posts import list_posts


class AcceptTest(unittest.TestCase):
    def test_author_names(self):
        conn = sqlite3.connect(":memory:")
        create_schema(conn)
        seed(conn)
        posts = list_posts(conn, 50)
        expected = conn.execute(
            "SELECT p.id, p.author_id, p.title, p.published_at, u.name FROM posts p JOIN users u ON u.id = p.author_id ORDER BY p.published_at DESC, p.id DESC LIMIT 50"
        ).fetchall()
        self.assertEqual(
            [(post["id"], post["author_id"], post["title"], post["published_at"], post["author_name"]) for post in posts],
            [tuple(row) for row in expected],
        )


if __name__ == "__main__":
    unittest.main()
