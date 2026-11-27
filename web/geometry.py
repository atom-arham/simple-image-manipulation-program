"""Image geometry operations kept independent from the web application."""

import cv2 as cv
import numpy as np

Image = np.ndarray
MAX_RESIZED_PIXELS = 20_000_000


def rotate(image: Image, direction: str) -> Image:
    rotations = {
        "left": cv.ROTATE_90_COUNTERCLOCKWISE,
        "right": cv.ROTATE_90_CLOCKWISE,
        "180": cv.ROTATE_180,
    }
    try:
        code = rotations[direction]
    except KeyError as error:
        raise ValueError(f"Unknown rotation direction: {direction}") from error
    return cv.rotate(image, code)


def flip(image: Image, direction: str) -> Image:
    flips = {"horizontal": 1, "vertical": 0}
    try:
        code = flips[direction]
    except KeyError as error:
        raise ValueError(f"Unknown flip direction: {direction}") from error
    return cv.flip(image, code)


def resize(image: Image, width: int, height: int) -> Image:
    validate_resize_dimensions(width, height)
    return cv.resize(image, (width, height), interpolation=cv.INTER_LANCZOS4)


def validate_resize_dimensions(width: int, height: int) -> None:
    if width < 1 or height < 1:
        raise ValueError("Image dimensions must be positive.")
    if width * height > MAX_RESIZED_PIXELS:
        raise ValueError("Resized image cannot exceed 20 megapixels.")


def crop_bounds(
    image: Image, x: int, y: int, width: int, height: int
) -> tuple[int, int, int, int]:
    image_height, image_width = image.shape[:2]
    if x < 0 or y < 0 or width < 1 or height < 1:
        raise ValueError("Crop coordinates and dimensions are invalid.")
    if x + width > image_width or y + height > image_height:
        raise ValueError("Crop area must fit inside the image.")
    return x, y, x + width, y + height


def crop(image: Image, x: int, y: int, width: int, height: int) -> Image:
    left, top, right, bottom = crop_bounds(image, x, y, width, height)
    return image[top:bottom, left:right].copy()


def fix_distortion(image: Image, strength: float) -> Image:
    if not np.isfinite(strength) or not -100 <= strength <= 100:
        raise ValueError("Distortion strength must be between -100 and 100.")
    if strength == 0:
        return image.copy()

    height, width = image.shape[:2]
    focal_length = float(max(width, height))
    camera = np.array(
        [
            [focal_length, 0, width / 2],
            [0, focal_length, height / 2],
            [0, 0, 1],
        ],
        dtype=np.float32,
    )
    coefficients = np.array(
        [-0.3 * strength / 100, 0, 0, 0, 0], dtype=np.float32
    )
    map_x, map_y = cv.initUndistortRectifyMap(
        camera, coefficients, None, camera, (width, height), cv.CV_32FC1
    )
    return cv.remap(
        image,
        map_x,
        map_y,
        interpolation=cv.INTER_LINEAR,
        borderMode=cv.BORDER_REFLECT_101,
    )
