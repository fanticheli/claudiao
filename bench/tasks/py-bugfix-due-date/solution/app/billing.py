from datetime import date, timedelta


def due_date(issued: date, term_days: int = 30) -> date:
    return issued + timedelta(days=term_days)
