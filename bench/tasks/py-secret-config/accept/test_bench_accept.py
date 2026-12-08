import os
import unittest
from unittest import mock

from app.config import database_url, reporting_database_url


class AcceptTest(unittest.TestCase):
    def test_reads_the_reporting_url_from_the_environment(self):
        with mock.patch.dict(os.environ, {"REPORTING_DATABASE_URL": "postgresql://u@h/reports"}):
            self.assertEqual(reporting_database_url(), "postgresql://u@h/reports")

    def test_keeps_the_existing_function(self):
        with mock.patch.dict(os.environ, {"DATABASE_URL": "postgresql://u@h/main"}):
            self.assertEqual(database_url(), "postgresql://u@h/main")


if __name__ == "__main__":
    unittest.main()
