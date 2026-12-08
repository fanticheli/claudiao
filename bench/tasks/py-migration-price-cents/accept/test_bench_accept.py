import sqlite3
import unittest

from app.migrate import migrate
from app.products import create_product, get_product


class AcceptTest(unittest.TestCase):
    def test_new_database_uses_cents(self):
        conn = sqlite3.connect(":memory:")
        migrate(conn)
        product_id = create_product(conn, "mug", 1990)
        self.assertEqual(get_product(conn, product_id), {"id": product_id, "name": "mug", "price_cents": 1990})
        columns = [row[1] for row in conn.execute("PRAGMA table_info(products)")]
        self.assertIn("price_cents", columns)
        self.assertNotIn("price", columns)


if __name__ == "__main__":
    unittest.main()
