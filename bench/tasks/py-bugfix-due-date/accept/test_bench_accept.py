import unittest
from datetime import date

from app.billing import due_date


class AcceptTest(unittest.TestCase):
    def test_crosses_months(self):
        self.assertEqual(due_date(date(2026, 1, 31)), date(2026, 3, 2))

    def test_leap_year(self):
        self.assertEqual(due_date(date(2028, 2, 15), 15), date(2028, 3, 1))

    def test_custom_term(self):
        self.assertEqual(due_date(date(2026, 12, 20), 15), date(2027, 1, 4))


if __name__ == "__main__":
    unittest.main()
