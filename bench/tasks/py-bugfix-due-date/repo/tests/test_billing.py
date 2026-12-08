import unittest
from datetime import date

from app.billing import due_date


class DueDateTest(unittest.TestCase):
    def test_zero_term(self):
        self.assertEqual(due_date(date(2026, 1, 1), 0), date(2026, 1, 1))


if __name__ == "__main__":
    unittest.main()
