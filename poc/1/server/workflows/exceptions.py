from rest_framework.views import exception_handler


def flatten_errors(data):
    """Turn DRF error structures into a single readable sentence."""
    if isinstance(data, dict):
        if set(data) == {"detail"}:
            return str(data["detail"])
        return "; ".join(f"{key}: {flatten_errors(value)}" for key, value in data.items())
    if isinstance(data, list):
        return " ".join(flatten_errors(item) for item in data)
    return str(data)


def api_exception_handler(exc, context):
    """Return every error as {"detail": "..."}, the shape declared in the shared contract."""
    response = exception_handler(exc, context)
    if response is not None:
        response.data = {"detail": flatten_errors(response.data)}
    return response
