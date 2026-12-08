import os


def database_url() -> str:
    return os.environ["DATABASE_URL"]


def reporting_database_url() -> str:
    return os.environ["REPORTING_DATABASE_URL"]
