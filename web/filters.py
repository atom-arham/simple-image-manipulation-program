"""Image filters kept independent from the web application."""

from collections.abc import Callable

import cv2 as cv
import numpy as np

Image = np.ndarray


def invert(image: Image) -> Image:
    return cv.bitwise_not(image)


def grayscale(image: Image) -> Image:
    if image.ndim == 2:
        return image.copy()
    return cv.cvtColor(image, cv.COLOR_BGR2GRAY)


def sepia(image: Image) -> Image:
    if image.ndim == 2:
        image = cv.cvtColor(image, cv.COLOR_GRAY2BGR)
    matrix = np.array(
        [
            [0.131, 0.534, 0.272],
            [0.168, 0.686, 0.349],
            [0.189, 0.769, 0.393],
        ],
        dtype=np.float32,
    )
    return np.clip(cv.transform(image.astype(np.float32), matrix), 0, 255).astype(
        np.uint8
    )


def sobel(image: Image) -> Image:
    gray = grayscale(image)
    gradient_x = cv.Sobel(gray, cv.CV_16S, 1, 0, ksize=3)
    gradient_y = cv.Sobel(gray, cv.CV_16S, 0, 1, ksize=3)
    axis_x = cv.convertScaleAbs(gradient_x)
    axis_y = cv.convertScaleAbs(gradient_y)
    return cv.addWeighted(axis_x, 0.5, axis_y, 0.5, 0)


def cartoon(image: Image) -> Image:
    if image.ndim == 2:
        gray = image
        source = cv.cvtColor(image, cv.COLOR_GRAY2BGR)
    else:
        source = image
        gray = cv.cvtColor(image, cv.COLOR_BGR2GRAY)

    blurred = cv.medianBlur(gray, 7)
    mask = cv.adaptiveThreshold(
        blurred, 255, cv.ADAPTIVE_THRESH_MEAN_C, cv.THRESH_BINARY, 9, 9
    )
    smooth = cv.edgePreservingFilter(source, flags=2, sigma_s=150, sigma_r=0.75)
    result = cv.bitwise_and(smooth, smooth, mask=mask)
    return grayscale(result) if image.ndim == 2 else result


def emboss(image: Image) -> Image:
    gray = grayscale(image)
    kernel_a = np.array([[0, -1, -1], [1, 0, -1], [1, 1, 0]], dtype=np.float32)
    kernel_b = np.array([[-1, -1, 0], [-1, 0, 1], [0, 1, 1]], dtype=np.float32)
    result_a = cv.filter2D(gray, cv.CV_16S, kernel_a)
    result_b = cv.filter2D(gray, cv.CV_16S, kernel_b)
    return np.clip(np.maximum(result_a, result_b) + 128, 0, 255).astype(np.uint8)


def oil_paint(image: Image) -> Image:
    if not hasattr(cv, "xphoto") or not hasattr(cv.xphoto, "oilPainting"):
        raise ValueError("Oil paint requires the OpenCV contrib package.")
    source = cv.cvtColor(image, cv.COLOR_GRAY2BGR) if image.ndim == 2 else image
    result = cv.xphoto.oilPainting(source, 9, 3)
    return grayscale(result) if image.ndim == 2 else result


def simple_blur(image: Image) -> Image:
    return cv.blur(image, (5, 5))


def gaussian_blur(image: Image) -> Image:
    return cv.GaussianBlur(image, (7, 7), 0)


def median_blur(image: Image) -> Image:
    return cv.medianBlur(image, 7)


def bilateral_blur(image: Image) -> Image:
    return cv.bilateralFilter(image, 9, 75, 75)


def box_blur(image: Image) -> Image:
    return cv.boxFilter(image, -1, (7, 7), normalize=True)


def motion_blur(image: Image) -> Image:
    kernel = np.zeros((15, 15), dtype=np.float32)
    kernel[7, :] = 1.0 / 15
    return cv.filter2D(image, -1, kernel)


def fine_grain(image: Image) -> Image:
    noise = np.random.default_rng().normal(0, 7, image.shape[:2]).astype(np.float32)
    if image.ndim == 3:
        noise = noise[..., np.newaxis]
    return np.clip(image.astype(np.float32) + noise, 0, 255).astype(np.uint8)


def film_grain(image: Image) -> Image:
    noise = np.random.default_rng().normal(0, 16, image.shape).astype(np.float32)
    return np.clip(image.astype(np.float32) + noise, 0, 255).astype(np.uint8)


def coarse_grain(image: Image) -> Image:
    height, width = image.shape[:2]
    small_noise = np.random.default_rng().normal(
        0, 24, (max(2, height // 18), max(2, width // 18))
    ).astype(np.float32)
    noise = cv.resize(small_noise, (width, height), interpolation=cv.INTER_CUBIC)
    if image.ndim == 3:
        noise = noise[..., np.newaxis]
    return np.clip(image.astype(np.float32) + noise, 0, 255).astype(np.uint8)


def salt_and_pepper(image: Image) -> Image:
    rng = np.random.default_rng()
    mask_shape = image.shape[:2]
    salt = rng.random(mask_shape) < 0.012
    pepper = rng.random(mask_shape) < 0.012
    result = image.copy()
    result[salt] = 255
    result[pepper] = 0
    return result


def sharpen(image: Image) -> Image:
    kernel = np.array(
        [[0, -1, 0], [-1, 5, -1], [0, -1, 0]], dtype=np.float32
    )
    return cv.filter2D(image, -1, kernel)


def unsharp_mask(image: Image) -> Image:
    blurred = cv.GaussianBlur(image, (0, 0), 2)
    return cv.addWeighted(image, 1.7, blurred, -0.7, 0)


def high_pass_sharpen(image: Image) -> Image:
    blurred = cv.GaussianBlur(image, (0, 0), 3)
    detail = cv.subtract(image, blurred)
    return cv.addWeighted(image, 1.0, detail, 1.5, 0)


FILTERS: dict[str, Callable[[Image], Image]] = {
    "invert": invert,
    "grayscale": grayscale,
    "sepia": sepia,
    "sobel": sobel,
    "cartoon": cartoon,
    "emboss": emboss,
    "oil-paint": oil_paint,
    "simple-blur": simple_blur,
    "gaussian-blur": gaussian_blur,
    "median-blur": median_blur,
    "bilateral-blur": bilateral_blur,
    "box-blur": box_blur,
    "motion-blur": motion_blur,
    "fine-grain": fine_grain,
    "film-grain": film_grain,
    "coarse-grain": coarse_grain,
    "salt-pepper": salt_and_pepper,
    "sharpen": sharpen,
    "unsharp-mask": unsharp_mask,
    "high-pass-sharpen": high_pass_sharpen,
}


def apply_filter(image: Image, name: str, strength: float | None = None) -> Image:
    try:
        filter_function = FILTERS[name]
    except KeyError as error:
        raise ValueError(f"Unknown filter: {name}") from error
    blend_strength: float | None = None
    if strength is not None:
        if not np.isfinite(strength):
            raise ValueError("Filter strength must be finite.")
        if name in {"gaussian-blur", "median-blur", "motion-blur", "bilateral-blur"}:
            if not 3 <= strength <= 21:
                raise ValueError("Blur strength must be between 3 and 21.")
            size = max(3, min(21, int(round(strength))))
            if size % 2 == 0:
                size += 1 if size < 21 else -1
            if name == "gaussian-blur":
                filter_function = lambda source: cv.GaussianBlur(
                    source, (size, size), 0
                )
            elif name == "median-blur":
                filter_function = lambda source: cv.medianBlur(source, size)
            elif name == "motion-blur":
                kernel = np.zeros((size, size), dtype=np.float32)
                kernel[size // 2, :] = 1.0 / size
                filter_function = lambda source: cv.filter2D(source, -1, kernel)
            else:
                filter_function = lambda source: cv.bilateralFilter(
                    source, size, 75, 75
                )
        elif name in {
            "fine-grain",
            "film-grain",
            "coarse-grain",
            "salt-pepper",
            "sharpen",
            "unsharp-mask",
            "high-pass-sharpen",
        }:
            if not 0 <= strength <= 100:
                raise ValueError("Filter strength must be between 0 and 100.")
            if strength == 0:
                return image.copy()
            blend_strength = strength / 100
        else:
            raise ValueError(f"Filter strength is not supported for {name}.")

    def apply_with_strength(source: Image) -> Image:
        result = filter_function(source)
        if blend_strength is not None:
            result = cv.addWeighted(source, 1 - blend_strength, result, blend_strength, 0)
        return result

    if image.ndim == 3 and image.shape[2] == 4:
        alpha = image[:, :, 3].copy()
        result = apply_with_strength(image[:, :, :3])
        if result.ndim == 2:
            result = cv.cvtColor(result, cv.COLOR_GRAY2BGR)
        if result.ndim != 3 or result.shape[2] != 3:
            raise ValueError("Filter returned an unsupported image format.")
        result = cv.cvtColor(result, cv.COLOR_BGR2BGRA)
        result[:, :, 3] = alpha
        return result
    return apply_with_strength(image)
