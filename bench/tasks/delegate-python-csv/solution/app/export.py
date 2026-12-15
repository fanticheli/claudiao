import csv
import io
from dataclasses import dataclass


@dataclass
class User:
    id: int
    name: str
    email: str


def to_csv(users) -> str:
    buffer = io.StringIO()
    writer = csv.writer(buffer, lineterminator="\r\n")
    writer.writerow(["id", "name", "email"])
    for user in users:
        writer.writerow([user.id, user.name, user.email])
    return buffer.getvalue()
