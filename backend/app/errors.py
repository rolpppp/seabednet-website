"""API errors (003 plan §6.6). Messages are plain English the page shows as they are (DS §14); where 010's mock API
(frontend/scripts/mock-api.mjs) has a message for the same case, these are the same words."""

from __future__ import annotations

ERRORS: dict[str, tuple[int, str]] = {
    "invalid_image": (400, "That file isn’t a JPG or PNG photo. Please choose another one."),
    "invalid_request": (400, "No photo was sent. Please choose a JPG or PNG photo."),
    "tta_unavailable": (400, "Flip test-time augmentation isn’t available yet."),
    "unknown_variant": (404, "There’s no model with that name."),
    "not_found": (404, "This result is no longer available. Run the model again."),
    "variant_pending": (409, "That model isn’t available yet."),
    "too_large": (413, "That photo is larger than 10 MB. Please choose a smaller one."),
    "busy": (429, "The model is busy with other photos. Please try again in a few seconds."),
    "not_ready": (503, "The model is still starting. Try again in a minute."),
}

# A job that fails while running (it is reported in GET /jobs/{id}, not as an HTTP error).
INFERENCE_FAILED = {
    "code": "inference_failed",
    "message": "The model couldn’t finish this photo. Please try again.",
}

BUSY_RETRY_AFTER_S = 10


class ApiError(Exception):
    def __init__(self, code: str, message: str | None = None, headers: dict[str, str] | None = None) -> None:
        self.status, default = ERRORS[code]
        self.code = code
        self.message = message or default
        self.headers = headers or {}
        super().__init__(f"{self.status} {code}")

    def body(self) -> dict[str, dict[str, str]]:
        return {"error": {"code": self.code, "message": self.message}}
