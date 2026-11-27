"""Pydantic models of inference API contract v2 (specs/003-inference-service/contracts/api.md).

Responses are built as plain dicts and validated against these in tests (test_contract.py) and by FastAPI's
response_model, so a drift from the contract fails loudly.
"""

from __future__ import annotations

from typing import Literal

from pydantic import BaseModel, ConfigDict, Field


class Strict(BaseModel):
    model_config = ConfigDict(extra="forbid")


class ErrorBody(Strict):
    code: str
    message: str


class ErrorResponse(Strict):
    error: ErrorBody


class Health(Strict):
    status: Literal["ok", "starting", "failed"]
    device: Literal["cuda", "cpu"]
    loaded_variants: list[str]
    queue_depth: int = Field(ge=0)


class VariantInfo(Strict):
    id: str
    draws_boxes: bool
    draws_masks: bool
    status: Literal["trained", "pending"]
    loaded: bool


class Image(Strict):
    width: Literal[640]
    height: Literal[480]
    original_width: int = Field(gt=0)
    original_height: int = Field(gt=0)
    source: Literal["upload", "sample"]


class Detection(Strict):
    id: str = Field(pattern=r"^d[1-9][0-9]*$")
    class_id: int
    class_name: str
    score: float = Field(ge=0, le=1)
    box: list[float] = Field(min_length=4, max_length=4)


class Rle(Strict):
    size: list[int] = Field(min_length=2, max_length=2)
    counts: str


class Mask(Strict):
    id: str = Field(pattern=r"^m[1-9][0-9]*$")
    class_id: int
    class_name: str
    score: float = Field(ge=0, le=1)
    rle: Rle
    polygon: list[list[float]]
    area: int = Field(ge=0)


class Count(Strict):
    boxes: int = Field(ge=0)
    masks: int = Field(ge=0)


class Timing(Strict):
    preprocess: int = Field(ge=0)
    model: int = Field(ge=0)
    postprocess: int = Field(ge=0)
    total: int = Field(ge=0)


class GroundTruth(Strict):
    annotations: list[dict]


class PredictionResult(Strict):
    variant: str
    tta: bool
    image: Image
    detections: list[Detection]
    masks: list[Mask]
    counts: dict[str, Count]
    timing_ms: Timing
    ground_truth: GroundTruth | None


class Queued(Strict):
    job_id: str = Field(pattern=r"^j_[A-Za-z0-9_-]{16,}$")
    status: Literal["queued"]
    estimate_ms: int = Field(ge=0)


class JobStatus(Strict):
    job_id: str
    status: Literal["queued", "running", "done", "failed"]
    step: Literal["Loading model", "Running detection and segmentation"] | None
    elapsed_ms: int = Field(ge=0)
    estimate_ms: int = Field(ge=0)
    device: Literal["cuda", "cpu"]
    variant: str
    tta: bool
    result: PredictionResult | None
    error: ErrorBody | None
