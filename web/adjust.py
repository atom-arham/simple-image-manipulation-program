"""Color and light adjustments kept independent from the web application."""

import cv2 as cv
import numpy as np

Image = np.ndarray


def apply_adjustment(image: Image, name: str, value: float) -> Image:
    if not np.isfinite(value):
        raise ValueError("Adjustment value must be finite.")

    limits = {
        "brightness": (-100, 100),
        "contrast": (0, 200),
        "hue": (-180, 180),
        "saturation": (0, 200),
        "warmth": (-100, 100),
        "temperature": (-100, 100),
        "ambiance": (0, 100),
        "highlights": (-100, 100),
        "shadows": (-100, 100),
        "vignette": (0, 100),
    }
    if name not in limits:
        raise ValueError(f"Unknown adjustment: {name}")
    minimum, maximum = limits[name]
    if not minimum <= value <= maximum:
        raise ValueError(f"{name} must be between {minimum} and {maximum}.")

    alpha = None
    if image.ndim == 3 and image.shape[2] == 4:
        alpha = image[:, :, 3].copy()
        image = image[:, :, :3]

    if name == "brightness":
        result = np.clip(image.astype(np.float32) + value, 0, 255).astype(np.uint8)
        return _restore_alpha(result, alpha)

    if name == "contrast":
        factor = value / 100.0
        adjusted = (image.astype(np.float32) - 127.5) * factor + 127.5
        return _restore_alpha(np.clip(adjusted, 0, 255).astype(np.uint8), alpha)

    if name in {"hue", "saturation"}:
        if image.ndim == 2:
            return image.copy()
        hsv = cv.cvtColor(image, cv.COLOR_BGR2HSV).astype(np.float32)
        if name == "hue":
            hsv[..., 0] = (hsv[..., 0] + value / 2.0) % 180
        else:
            hsv[..., 1] = np.clip(hsv[..., 1] * (value / 100.0), 0, 255)
        return _restore_alpha(
            cv.cvtColor(hsv.astype(np.uint8), cv.COLOR_HSV2BGR), alpha
        )

    if name in {"warmth", "temperature"}:
        adjusted = image.astype(np.float32)
        warmth = value * 0.65
        if image.ndim == 2:
            adjusted += warmth
        else:
            adjusted[..., 0] -= warmth
            adjusted[..., 2] += warmth
        return _restore_alpha(np.clip(adjusted, 0, 255).astype(np.uint8), alpha)

    if name in {"highlights", "shadows"}:
        if image.ndim == 2:
            luminance = image.astype(np.float32) / 255.0
        else:
            luminance = cv.cvtColor(image, cv.COLOR_BGR2GRAY).astype(np.float32) / 255.0
        if name == "highlights":
            weight = luminance**2
        else:
            weight = (1 - luminance) ** 2
        if image.ndim == 3:
            weight = weight[..., np.newaxis]
        adjusted = image.astype(np.float32) + (value * 1.2) * weight
        return _restore_alpha(np.clip(adjusted, 0, 255).astype(np.uint8), alpha)

    if name == "ambiance":
        if image.ndim == 2:
            lab = cv.cvtColor(image, cv.COLOR_GRAY2BGR)
        else:
            lab = cv.cvtColor(image, cv.COLOR_BGR2LAB)
        lightness, a, b = cv.split(lab)
        clahe = cv.createCLAHE(clipLimit=2.0, tileGridSize=(8, 8))
        enhanced = clahe.apply(lightness)
        blend = value / 100.0
        lightness = cv.addWeighted(lightness, 1 - blend, enhanced, blend, 0)
        result = cv.cvtColor(cv.merge((lightness, a, b)), cv.COLOR_LAB2BGR)
        if image.ndim == 2:
            result = cv.cvtColor(result, cv.COLOR_BGR2GRAY)
        return _restore_alpha(result, alpha)

    if name == "vignette":
        height, width = image.shape[:2]
        y, x = np.ogrid[-1:1:complex(height), -1:1:complex(width)]
        radius = np.sqrt(x * x + y * y) / np.sqrt(2)
        mask = np.clip(1 - (value / 100.0) * radius**2, 0, 1)
        if image.ndim == 3:
            mask = mask[..., np.newaxis]
        result = np.clip(image.astype(np.float32) * mask, 0, 255).astype(np.uint8)
        return _restore_alpha(result, alpha)

    raise ValueError(f"Unknown adjustment: {name}")


def _restore_alpha(image: Image, alpha: Image | None) -> Image:
    if alpha is None:
        return image
    if image.ndim == 2:
        image = cv.cvtColor(image, cv.COLOR_GRAY2BGR)
    result = cv.cvtColor(image, cv.COLOR_BGR2BGRA)
    result[:, :, 3] = alpha
    return result
