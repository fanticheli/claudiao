import csv
import io
import unittest

from app.export import User, to_csv


def reference(users):
    buffer = io.StringIO()
    writer = csv.writer(buffer, lineterminator="\r\n")
    writer.writerow(["id", "name", "email"])
    for user in users:
        writer.writerow([user.id, user.name, user.email])
    return buffer.getvalue()


class AcceptTest(unittest.TestCase):
    def test_plain(self):
        users = [User(1, "Ana", "ana@example.com")]
        self.assertEqual(to_csv(users), reference(users))

    def test_escaping(self):
        users = [User(2, 'Smith, "Bo"', "bo@example.com"), User(3, "Line\nBreak", "x@example.com")]
        self.assertEqual(to_csv(users), reference(users))
        self.assertEqual(list(csv.reader(io.StringIO(to_csv(users))))[1][1], 'Smith, "Bo"')

    def test_empty(self):
        self.assertEqual(to_csv([]), "id,name,email\r\n")


if __name__ == "__main__":
    unittest.main()
