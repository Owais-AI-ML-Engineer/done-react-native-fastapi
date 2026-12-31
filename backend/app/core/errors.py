class AppError(Exception):
    """An error with a message for the user and a code for the app."""

    def __init__(self, status: int, code: str, message: str):
        super().__init__(message)
        self.status = status
        self.code = code
        self.message = message


def session_expired() -> AppError:
    return AppError(401, "session_expired", "Log in again to keep your tasks synced.")
