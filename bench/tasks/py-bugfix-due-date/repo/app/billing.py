from datetime import date


def due_date(issued: date, term_days: int = 30) -> date:
    return issued.replace(day=issued.day + term_days)
