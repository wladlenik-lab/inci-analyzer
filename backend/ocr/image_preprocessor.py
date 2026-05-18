"""
OCR-aware image preprocessing.

The previous implementation was a single function that converted to
greyscale, blurred, ran adaptive threshold, and denoised — in that
order. Two problems:

1) Order of operations was wrong. ``fastNlMeansDenoising`` after
   thresholding does almost nothing because we already lost the
   gradient information; denoising belongs before threshold.
2) No deskew, no upscaling, no contrast enhancement. Real
   cosmetics labels are photographed at an angle, in poor light,
   often at 480p — Tesseract's hit rate on the raw frame is 30-40%.

What this module does now (in order):

* Decode → BGR
* Grey
* CLAHE — locally-adaptive contrast (saves washed-out / overexposed
  labels)
* Gaussian denoise
* Deskew via minimum-area-rectangle of dominant text strokes
* Optional 2× upscaling (Lanczos) when input is low resolution
* Sauvola-style adaptive threshold (we use OpenCV's bilateral +
  adaptiveThreshold, which is close enough for printed labels)

Each step can be turned off via constructor flags so we can A/B test
without changing call sites.
"""

from __future__ import annotations

import logging
from dataclasses import dataclass

import cv2
import numpy as np

logger = logging.getLogger(__name__)


@dataclass
class PreprocessConfig:
    """Knobs for :class:`ImagePreprocessor`. Defaults tuned for the
    cosmetic-label use-case (small printed text on coloured plastic /
    foil backgrounds)."""

    enable_clahe: bool = True
    enable_denoise: bool = True
    enable_deskew: bool = True
    # Upscale low-resolution inputs so Tesseract sees ~30 px-tall glyphs.
    target_min_height: int = 1200
    # Threshold method: "adaptive" (printed text) or "otsu" (high contrast).
    threshold: str = "adaptive"


class ImagePreprocessor:
    def __init__(self, config: PreprocessConfig | None = None) -> None:
        self.config = config or PreprocessConfig()

    # ── Public entry point ────────────────────────────────────────────────

    def process(self, image_bytes: bytes) -> bytes:
        """Return JPEG bytes of the cleaned-up image, ready for Tesseract."""
        img = self._decode(image_bytes)
        gray = cv2.cvtColor(img, cv2.COLOR_BGR2GRAY)

        if self.config.enable_clahe:
            gray = self._clahe(gray)

        if self.config.enable_denoise:
            gray = self._denoise(gray)

        if self.config.enable_deskew:
            gray = self._deskew(gray)

        gray = self._maybe_upscale(gray)
        binary = self._binarise(gray)

        ok, buf = cv2.imencode(".jpg", binary, [int(cv2.IMWRITE_JPEG_QUALITY), 92])
        if not ok:
            raise RuntimeError("Failed to encode preprocessed image")
        return buf.tobytes()

    # ── Steps ─────────────────────────────────────────────────────────────

    @staticmethod
    def _decode(image_bytes: bytes) -> np.ndarray:
        nparr = np.frombuffer(image_bytes, np.uint8)
        img = cv2.imdecode(nparr, cv2.IMREAD_COLOR)
        if img is None:
            raise ValueError("Invalid image bytes")
        return img

    @staticmethod
    def _clahe(gray: np.ndarray) -> np.ndarray:
        """Contrast Limited Adaptive Histogram Equalisation. Lifts faint
        text on washed-out labels without blowing out highlights."""
        clahe = cv2.createCLAHE(clipLimit=2.5, tileGridSize=(8, 8))
        return clahe.apply(gray)

    @staticmethod
    def _denoise(gray: np.ndarray) -> np.ndarray:
        """Edge-preserving smoothing. Bilateral is slow but keeps glyph
        edges crisp; small-image budget acceptable on the OCR path."""
        return cv2.bilateralFilter(gray, d=7, sigmaColor=50, sigmaSpace=50)

    @staticmethod
    def _deskew(gray: np.ndarray) -> np.ndarray:
        """Rotate the image to make the dominant text baseline horizontal.

        Approach: invert+threshold to expose dark glyphs as foreground,
        find non-zero pixel coordinates, fit a minimum-area rectangle.
        That rectangle's angle is our skew estimate. We then rotate
        only when the angle is bigger than 0.5° to avoid soft re-encoding
        when the image is already aligned.
        """
        try:
            inverted = cv2.bitwise_not(gray)
            _, mask = cv2.threshold(
                inverted, 0, 255, cv2.THRESH_BINARY | cv2.THRESH_OTSU
            )
            coords = np.column_stack(np.where(mask > 0))
            if coords.size < 50:
                return gray
            rect = cv2.minAreaRect(coords)
            angle = rect[-1]
            # cv2 returns in [-90, 0); normalise to a small skew around 0.
            if angle < -45:
                angle = 90 + angle
            if abs(angle) < 0.5:
                return gray
            (h, w) = gray.shape
            M = cv2.getRotationMatrix2D((w // 2, h // 2), angle, 1.0)
            return cv2.warpAffine(
                gray,
                M,
                (w, h),
                flags=cv2.INTER_CUBIC,
                borderMode=cv2.BORDER_REPLICATE,
            )
        except cv2.error:
            # Deskew is best-effort; return the original on any failure
            # so we don't tank the whole pipeline for a bad frame.
            return gray

    def _maybe_upscale(self, gray: np.ndarray) -> np.ndarray:
        """Tesseract works best on glyphs ≥ 30 px tall. Phone snaps of
        labels are routinely under 800 px on the short side. We Lanczos-
        upscale until the short side exceeds ``target_min_height``."""
        h = gray.shape[0]
        target = self.config.target_min_height
        if h >= target:
            return gray
        scale = min(target / h, 3.0)  # cap to 3× to keep runtime sane
        new_w = int(gray.shape[1] * scale)
        new_h = int(h * scale)
        return cv2.resize(gray, (new_w, new_h), interpolation=cv2.INTER_LANCZOS4)

    def _binarise(self, gray: np.ndarray) -> np.ndarray:
        if self.config.threshold == "otsu":
            _, out = cv2.threshold(gray, 0, 255, cv2.THRESH_BINARY | cv2.THRESH_OTSU)
            return out
        # Adaptive — tuned block size = 31 (printed body text).
        return cv2.adaptiveThreshold(
            gray,
            255,
            cv2.ADAPTIVE_THRESH_GAUSSIAN_C,
            cv2.THRESH_BINARY,
            31,
            8,
        )


# Module-level convenience for legacy callers.
_default = ImagePreprocessor()


def preprocess(image_bytes: bytes) -> bytes:
    return _default.process(image_bytes)
