"""Reading an upload: the multipart body in memory with a size cap, then a content check and decode (spec FR-009;
003 plan D5). Nothing is written to disk: Starlette's own form parser spools parts over 1 MB to a temporary file,
so it isn't used."""

from __future__ import annotations

import struct
from collections.abc import AsyncIterator
from dataclasses import dataclass, field

import cv2
import numpy as np
from python_multipart.multipart import MultipartParser, parse_options_header

from .errors import ApiError

JPEG_MAGIC = b"\xff\xd8\xff"
PNG_MAGIC = b"\x89PNG\r\n\x1a\n"
FORM_OVERHEAD = 64 * 1024  # headers and the small text fields around the photo


@dataclass
class Form:
    fields: dict[str, str] = field(default_factory=dict)
    files: dict[str, bytes] = field(default_factory=dict)


async def read_form(content_type: str, body: AsyncIterator[bytes], max_file_bytes: int) -> Form:
    """Parses multipart/form-data into memory. Stops reading as soon as the body exceeds the cap (413)."""
    ctype, params = parse_options_header(content_type)
    boundary = params.get(b"boundary")
    if ctype != b"multipart/form-data" or not boundary:
        raise ApiError("invalid_request")

    form = Form()
    state: dict = {"headers": {}, "field": b"", "value": b"", "data": bytearray()}

    def on_header_field(data: bytes, start: int, end: int) -> None:
        state["field"] += data[start:end]

    def on_header_value(data: bytes, start: int, end: int) -> None:
        state["value"] += data[start:end]

    def on_header_end() -> None:
        state["headers"][state["field"].lower()] = state["value"]
        state["field"], state["value"] = b"", b""

    def on_part_begin() -> None:
        state["headers"], state["data"] = {}, bytearray()

    def on_part_data(data: bytes, start: int, end: int) -> None:
        state["data"] += data[start:end]
        if len(state["data"]) > max_file_bytes:
            raise ApiError("too_large")

    def on_part_end() -> None:
        _, disp = parse_options_header(state["headers"].get(b"content-disposition", b""))
        name = disp.get(b"name", b"").decode("utf-8", "replace")
        if b"filename" in disp:
            form.files[name] = bytes(state["data"])
        else:
            form.fields[name] = bytes(state["data"]).decode("utf-8", "replace")

    parser = MultipartParser(
        boundary,
        {
            "on_part_begin": on_part_begin,
            "on_part_data": on_part_data,
            "on_part_end": on_part_end,
            "on_header_field": on_header_field,
            "on_header_value": on_header_value,
            "on_header_end": on_header_end,
        },
    )
    total = 0
    try:
        async for chunk in body:
            total += len(chunk)
            if total > max_file_bytes + FORM_OVERHEAD:
                raise ApiError("too_large")
            parser.write(chunk)
        parser.finalize()
    except ApiError:
        raise
    except Exception as e:  # a malformed body from the multipart parser
        raise ApiError("invalid_request") from e
    return form


def image_size(data: bytes) -> tuple[int, int] | None:
    """(width, height) from the PNG or JPEG header, read before decoding so a huge image is refused cheaply."""
    if data.startswith(PNG_MAGIC) and len(data) >= 24:
        w, h = struct.unpack(">II", data[16:24])
        return w, h
    if data.startswith(JPEG_MAGIC):
        i = 2
        while i + 9 < len(data):
            if data[i] != 0xFF:
                return None
            marker = data[i + 1]
            if marker in (0xD8, 0x01) or 0xD0 <= marker <= 0xD7:
                i += 2
                continue
            (length,) = struct.unpack(">H", data[i + 2 : i + 4])
            if 0xC0 <= marker <= 0xCF and marker not in (0xC4, 0xC8, 0xCC):
                h, w = struct.unpack(">HH", data[i + 5 : i + 9])
                return w, h
            i += 2 + length
    return None


def decode_image(data: bytes, max_pixels: int) -> np.ndarray:
    """RGB uint8 (h, w, 3), upright. Decoded with cv2.imdecode(IMREAD_COLOR), the same decoder and flag as the
    cv2.imread the evaluation uses, which also applies the EXIF orientation (003 plan §6.4)."""
    if not (data.startswith(JPEG_MAGIC) or data.startswith(PNG_MAGIC)):
        raise ApiError("invalid_image")
    size = image_size(data)
    if size is None or size[0] * size[1] > max_pixels or 0 in size:
        raise ApiError("invalid_image")
    bgr = cv2.imdecode(np.frombuffer(data, dtype=np.uint8), cv2.IMREAD_COLOR)
    if bgr is None or bgr.ndim != 3 or bgr.shape[2] != 3:
        raise ApiError("invalid_image")
    return cv2.cvtColor(bgr, cv2.COLOR_BGR2RGB)
