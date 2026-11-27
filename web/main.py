"""Flask application that connects the image modules and browser UI."""

from __future__ import annotations

import base64
from dataclasses import dataclass, field
from html import escape
from io import BytesIO
from pathlib import PurePosixPath
import re
import time
from uuid import uuid4

import cv2 as cv
from flask import Flask, Response, jsonify, request
from PIL import Image, PngImagePlugin
from werkzeug.exceptions import RequestEntityTooLarge
import numpy as np

from adjust import apply_adjustment
from filters import FILTERS, apply_filter
from geometry import (
    crop,
    crop_bounds,
    fix_distortion,
    flip,
    resize,
    rotate,
    validate_resize_dimensions,
)
from ui import ui

MAX_IMAGE_PIXELS = 20_000_000
PREVIEW_MAX_DIMENSION = 720
FILTER_THUMBNAIL_MAX_DIMENSION = 160
MAX_HISTORY = 30
MAX_HISTORY_BYTES = 96 * 1024 * 1024
MAX_ACTIVE_SESSIONS = 2
SESSION_TTL_SECONDS = 3600
EDITABLE_METADATA_FIELDS = {
    "title": 200,
    "author": 200,
    "description": 2000,
    "copyright": 200,
}


def downscale_preview(image: np.ndarray, max_dimension: int) -> np.ndarray:
    height, width = image.shape[:2]
    scale = min(1.0, max_dimension / max(height, width))
    if scale >= 1:
        return image.copy()
    return cv.resize(
        image,
        (max(1, round(width * scale)), max(1, round(height * scale))),
        interpolation=cv.INTER_AREA,
    )


@dataclass
class EditorSession:
    current: np.ndarray
    preview_current: np.ndarray = field(init=False, repr=False)
    undo_stack: list[np.ndarray] = field(default_factory=list)
    redo_stack: list[np.ndarray] = field(default_factory=list)
    metadata: dict[str, str] = field(
        default_factory=lambda: {name: "" for name in EDITABLE_METADATA_FIELDS}
    )
    file_name: str = "image"
    source_format: str = "Unknown"
    source_size: int = 0
    last_access: float = field(default_factory=time.monotonic)

    def __post_init__(self) -> None:
        self.refresh_preview()

    def refresh_preview(self) -> None:
        self.preview_current = downscale_preview(
            self.current, PREVIEW_MAX_DIMENSION
        )

    def commit(self, image: np.ndarray) -> None:
        self.undo_stack.append(self.current)
        self.redo_stack.clear()
        while (
            len(self.undo_stack) + len(self.redo_stack) > MAX_HISTORY
            or sum(item.nbytes for item in self.undo_stack + self.redo_stack)
            > MAX_HISTORY_BYTES
        ):
            self.undo_stack.pop(0)
        self.current = image
        self.refresh_preview()
        self.last_access = time.monotonic()


def create_app() -> Flask:
    app = Flask(__name__, template_folder="templates", static_folder="static")
    app.config["MAX_CONTENT_LENGTH"] = 20 * 1024 * 1024 + 128 * 1024
    app.register_blueprint(ui)
    sessions: dict[str, EditorSession] = {}

    def get_session(session_id: str | None) -> EditorSession:
        cleanup_sessions()
        if not isinstance(session_id, str) or session_id not in sessions:
            raise LookupError("Image session not found. Please import the image again.")
        state = sessions[session_id]
        state.last_access = time.monotonic()
        return state

    def cleanup_sessions() -> None:
        now = time.monotonic()
        expired = [
            key
            for key, state in sessions.items()
            if now - state.last_access > SESSION_TTL_SECONDS
        ]
        for key in expired:
            del sessions[key]

    def encode_image(
        image: np.ndarray,
        max_dimension: int | None = None,
        extension: str = ".png",
        quality: int = 92,
    ) -> bytes:
        output = image
        if max_dimension is not None:
            height, width = image.shape[:2]
            scale = min(1.0, max_dimension / max(height, width))
            if scale < 1:
                output = cv.resize(
                    image,
                    (max(1, round(width * scale)), max(1, round(height * scale))),
                    interpolation=cv.INTER_AREA,
                )
        params = [cv.IMWRITE_JPEG_QUALITY, quality] if extension == ".jpg" else []
        success, encoded = cv.imencode(extension, output, params)
        if not success:
            raise ValueError("Could not encode the processed image.")
        return encoded.tobytes()

    def image_response(
        image: np.ndarray,
        session_id: str | None = None,
        max_dimension: int | None = 1400,
        source_dimensions: tuple[int, int] | None = None,
    ) -> Response:
        response = Response(encode_image(image, max_dimension), mimetype="image/png")
        height, width = source_dimensions or image.shape[:2]
        response.headers["X-Image-Width"] = str(width)
        response.headers["X-Image-Height"] = str(height)
        if session_id:
            response.headers["X-Editor-Session"] = session_id
        return response

    def json_body() -> dict:
        body = request.get_json(silent=True)
        if not isinstance(body, dict):
            raise ValueError("A JSON request body is required.")
        return body

    def metadata_response(state: EditorSession):
        image = state.current
        if image.ndim == 2:
            color_mode = "Grayscale"
        elif image.shape[2] == 4:
            color_mode = "RGBA"
        else:
            color_mode = "RGB"
        height, width = image.shape[:2]
        return {
            **state.metadata,
            "fileName": state.file_name,
            "format": state.source_format,
            "width": width,
            "height": height,
            "colorMode": color_mode,
            "hasAlpha": image.ndim == 3 and image.shape[2] == 4,
            "fileSize": state.source_size,
        }

    def add_export_metadata(
        content: bytes, export_format: str, values: dict[str, str]
    ) -> bytes:
        if not any(values.values()):
            return content
        if export_format == "PNG":
            source = Image.open(BytesIO(content))
            output = BytesIO()
            png_metadata = PngImagePlugin.PngInfo()
            png_keys = {
                "title": "Title",
                "author": "Author",
                "description": "Description",
                "copyright": "Copyright",
            }
            for key, label in png_keys.items():
                if values[key]:
                    png_metadata.add_text(label, values[key])
            source.save(output, format="PNG", pnginfo=png_metadata)
            return output.getvalue()

        exif = Image.Exif()
        exif_tags = {
            "title": 269,
            "description": 270,
            "author": 315,
            "copyright": 33432,
        }
        for key, tag in exif_tags.items():
            if values[key]:
                exif[tag] = values[key]
        payload = b"Exif\x00\x00" + exif.tobytes()
        if len(payload) + 2 > 0xFFFF or not content.startswith(b"\xff\xd8"):
            raise ValueError("Could not add metadata to the JPEG export.")
        segment = b"\xff\xe1" + (len(payload) + 2).to_bytes(2, "big") + payload
        return content[:2] + segment + content[2:]

    @app.errorhandler(LookupError)
    def handle_missing_session(error: LookupError):
        return jsonify(error=str(error)), 404

    @app.errorhandler(ValueError)
    def handle_bad_request(error: ValueError):
        return jsonify(error=str(error)), 400

    @app.errorhandler(cv.error)
    def handle_opencv_error(error: cv.error):
        return jsonify(error=f"Image processing failed: {error}"), 400

    @app.errorhandler(RequestEntityTooLarge)
    def handle_large_upload(_error: RequestEntityTooLarge):
        return jsonify(error="Upload is larger than the 20 MB limit."), 413

    @app.post("/api/upload")
    def upload():
        file = request.files.get("image")
        if file is None:
            raise ValueError("Choose an image to import.")
        content = file.read()
        if not content:
            raise ValueError("The uploaded image is empty.")

        encoded = np.frombuffer(content, dtype=np.uint8)
        image = cv.imdecode(encoded, cv.IMREAD_UNCHANGED)
        if image is None:
            raise ValueError("The uploaded file is not a supported image.")
        if image.dtype != np.uint8:
            raise ValueError("Only 8-bit images are supported.")
        if image.shape[0] * image.shape[1] > MAX_IMAGE_PIXELS:
            raise ValueError("Image exceeds the 20 megapixel limit.")
        if image.ndim == 3 and image.shape[2] not in {3, 4}:
            raise ValueError("Only grayscale, RGB, or RGBA images are supported.")
        image = np.ascontiguousarray(image)

        cleanup_sessions()
        if len(sessions) >= MAX_ACTIVE_SESSIONS:
            oldest_id = min(sessions, key=lambda key: sessions[key].last_access)
            del sessions[oldest_id]
        session_id = uuid4().hex
        original_name = request.form.get("source_name") or file.filename or "image"
        file_name = PurePosixPath(original_name.replace("\\", "/")).name or "image"
        extension = PurePosixPath(file_name).suffix.lstrip(".").upper()
        type_formats = {
            "image/jpeg": "JPEG",
            "image/png": "PNG",
            "image/svg+xml": "SVG",
            "image/webp": "WEBP",
        }
        source_format = type_formats.get(request.form.get("source_type", "").lower())
        if not source_format:
            source_format = "JPEG" if extension in {"JPG", "JPEG"} else extension or "Unknown"
        try:
            source_size = int(request.form.get("source_size", str(len(content))))
        except ValueError as error:
            raise ValueError("Source file size must be a non-negative integer.") from error
        if source_size < 0:
            raise ValueError("Source file size must be a non-negative integer.")
        sessions[session_id] = EditorSession(
            current=image.copy(),
            metadata={
                "title": PurePosixPath(file_name).stem[:EDITABLE_METADATA_FIELDS["title"]],
                **{name: "" for name in EDITABLE_METADATA_FIELDS if name != "title"},
            },
            file_name=file_name,
            source_format=source_format,
            source_size=source_size,
        )
        return image_response(image, session_id)

    @app.post("/api/filter")
    def filter_image():
        body = json_body()
        state = get_session(body.get("session_id"))
        name = body.get("name")
        if not isinstance(name, str):
            raise ValueError("Filter name is required.")
        strength = None
        if "strength" in body:
            try:
                strength = float(body["strength"])
            except (TypeError, ValueError) as error:
                raise ValueError("Filter strength must be a number.") from error
        preview = body.get("preview") is True
        thumbnail = body.get("thumbnail") is True
        source = state.current
        max_dimension = 1400
        if preview or thumbnail:
            max_dimension = (
                FILTER_THUMBNAIL_MAX_DIMENSION
                if thumbnail
                else PREVIEW_MAX_DIMENSION
            )
            source = downscale_preview(state.preview_current, max_dimension)
        result = apply_filter(source, name, strength)
        if preview or thumbnail:
            return image_response(
                result,
                max_dimension=max_dimension,
                source_dimensions=state.current.shape[:2],
            )
        state.commit(result)
        return image_response(state.current, body.get("session_id"))

    @app.post("/api/adjust")
    def adjust_image():
        body = json_body()
        session_id = body.get("session_id")
        state = get_session(session_id)
        adjustments = body.get("adjustments")
        if not isinstance(adjustments, list) or not adjustments:
            raise ValueError("At least one adjustment is required.")

        if body.get("preview") is True:
            source = state.preview_current
            for item in adjustments:
                if not isinstance(item, dict) or not isinstance(item.get("name"), str):
                    raise ValueError("Each adjustment requires a name and value.")
                try:
                    value = float(item.get("value"))
                except (TypeError, ValueError) as error:
                    raise ValueError("Adjustment value must be a number.") from error
                source = apply_adjustment(source, item["name"], value)
            return image_response(
                source,
                max_dimension=None,
                source_dimensions=state.current.shape[:2],
            )

        result = state.current
        for item in adjustments:
            if not isinstance(item, dict) or not isinstance(item.get("name"), str):
                raise ValueError("Each adjustment requires a name and value.")
            try:
                value = float(item.get("value"))
            except (TypeError, ValueError) as error:
                raise ValueError("Adjustment value must be a number.") from error
            result = apply_adjustment(result, item["name"], value)
        state.commit(result)
        return image_response(state.current, session_id)

    @app.get("/api/current/<session_id>")
    def current_image(session_id: str):
        state = get_session(session_id)
        if request.args.get("preview") == "true":
            return image_response(
                state.preview_current,
                max_dimension=None,
                source_dimensions=state.current.shape[:2],
            )
        return image_response(state.current, session_id)

    @app.post("/api/geometry")
    def geometry_image():
        body = json_body()
        session_id = body.get("session_id")
        state = get_session(session_id)
        operation = body.get("operation")
        preview = body.get("preview") is True
        source = state.preview_current if preview else state.current
        current_height, current_width = state.current.shape[:2]
        output_dimensions = (current_height, current_width)
        if operation == "rotate":
            direction = str(body.get("direction", ""))
            result = rotate(source, direction)
            if direction in {"left", "right"}:
                output_dimensions = (current_width, current_height)
        elif operation == "flip":
            result = flip(source, str(body.get("direction", "")))
        elif operation == "resize":
            width = int(body.get("width", 0))
            height = int(body.get("height", 0))
            validate_resize_dimensions(width, height)
            output_dimensions = (height, width)
            if preview:
                scale = min(
                    1.0,
                    PREVIEW_MAX_DIMENSION / max(height, width),
                )
                preview_width = max(1, round(width * scale))
                preview_height = max(1, round(height * scale))
                result = resize(source, preview_width, preview_height)
            else:
                result = resize(source, width, height)
        elif operation == "crop":
            x = int(body.get("x", -1))
            y = int(body.get("y", -1))
            width = int(body.get("width", 0))
            height = int(body.get("height", 0))
            left, top, right, bottom = crop_bounds(
                state.current, x, y, width, height
            )
            output_dimensions = (height, width)
            if preview:
                preview_height, preview_width = source.shape[:2]
                scale_x = preview_width / current_width
                scale_y = preview_height / current_height
                preview_left = max(0, min(preview_width - 1, round(left * scale_x)))
                preview_top = max(0, min(preview_height - 1, round(top * scale_y)))
                preview_right = max(
                    preview_left + 1,
                    min(preview_width, round(right * scale_x)),
                )
                preview_bottom = max(
                    preview_top + 1,
                    min(preview_height, round(bottom * scale_y)),
                )
                result = crop(
                    source,
                    preview_left,
                    preview_top,
                    preview_right - preview_left,
                    preview_bottom - preview_top,
                )
            else:
                result = crop(state.current, x, y, width, height)
        elif operation == "distortion":
            try:
                strength = float(body.get("strength", 0))
            except (TypeError, ValueError) as error:
                raise ValueError("Distortion strength must be a number.") from error
            result = fix_distortion(source, strength)
        else:
            raise ValueError("Unknown geometry operation.")
        if preview:
            return image_response(
                result,
                max_dimension=PREVIEW_MAX_DIMENSION,
                source_dimensions=output_dimensions,
            )
        state.commit(result)
        return image_response(state.current, session_id)

    @app.post("/api/history/<action>")
    def history(action: str):
        body = json_body()
        session_id = body.get("session_id")
        state = get_session(session_id)
        if action == "undo":
            if state.undo_stack:
                state.redo_stack.append(state.current)
                state.current = state.undo_stack.pop()
                state.refresh_preview()
        elif action == "redo":
            if state.redo_stack:
                state.undo_stack.append(state.current)
                state.current = state.redo_stack.pop()
                state.refresh_preview()
        else:
            raise ValueError("Unknown history action.")
        return image_response(state.current, session_id)

    @app.get("/api/export/<session_id>")
    def export_image(session_id: str):
        state = get_session(session_id)
        export_format = request.args.get("format", "png").lower()
        if export_format == "png":
            content = add_export_metadata(
                encode_image(state.current, None), "PNG", state.metadata
            )
            mime_type = "image/png"
            filename = "edited.png"
        elif export_format in {"jpg", "jpeg"}:
            try:
                quality = int(request.args.get("quality", "92"))
            except ValueError as error:
                raise ValueError("JPEG quality must be an integer from 1 to 100.") from error
            if not 1 <= quality <= 100:
                raise ValueError("JPEG quality must be between 1 and 100.")
            background = request.args.get("background", "#ffffff")
            if not re.fullmatch(r"#[0-9a-fA-F]{6}", background):
                raise ValueError("JPEG background must be a six-digit hex color.")
            rgb = tuple(int(background[index : index + 2], 16) for index in (1, 3, 5))
            bgr_background = np.array(rgb[::-1], dtype=np.float32)
            image = state.current
            if image.ndim == 2:
                image = cv.cvtColor(image, cv.COLOR_GRAY2BGR)
            elif image.shape[2] == 4:
                alpha = image[:, :, 3:4].astype(np.float32) / 255
                image = (
                    image[:, :, :3].astype(np.float32) * alpha
                    + bgr_background * (1 - alpha)
                ).astype(np.uint8)
            content = add_export_metadata(
                encode_image(image, None, ".jpg", quality), "JPEG", state.metadata
            )
            mime_type = "image/jpeg"
            filename = "edited.jpg"
        elif export_format == "svg":
            height, width = state.current.shape[:2]
            png = base64.b64encode(encode_image(state.current, None)).decode("ascii")
            metadata = (
                f"<title>{escape(state.metadata['title'])}</title>"
                f"<desc>{escape(state.metadata['description'])}</desc>"
                "<metadata><rdf:RDF "
                'xmlns:rdf="http://www.w3.org/1999/02/22-rdf-syntax-ns#">'
                '<rdf:Description xmlns:dc="http://purl.org/dc/elements/1.1/">'
                f"<dc:creator>{escape(state.metadata['author'])}</dc:creator>"
                f"<dc:rights>{escape(state.metadata['copyright'])}</dc:rights>"
                "</rdf:Description></rdf:RDF></metadata>"
            )
            content = (
                f'<svg xmlns="http://www.w3.org/2000/svg" width="{width}" '
                f'height="{height}" viewBox="0 0 {width} {height}">{metadata}'
                f'<image width="{width}" height="{height}" '
                f'href="data:image/png;base64,{png}"/></svg>'
            ).encode("utf-8")
            mime_type = "image/svg+xml"
            filename = "edited.svg"
        else:
            raise ValueError("Export format must be PNG, JPG, or SVG.")
        response = Response(content, mimetype=mime_type)
        response.headers["Content-Disposition"] = f'attachment; filename="{filename}"'
        return response

    @app.get("/api/filters")
    def list_filters():
        return jsonify(filters=list(FILTERS))

    @app.get("/api/metadata/<session_id>")
    def get_metadata(session_id: str):
        return jsonify(metadata_response(get_session(session_id)))

    @app.patch("/api/metadata/<session_id>")
    def update_metadata(session_id: str):
        state = get_session(session_id)
        values = json_body()
        unknown_fields = set(values) - EDITABLE_METADATA_FIELDS.keys()
        if unknown_fields:
            raise ValueError("Metadata can only include title, author, description, and copyright.")
        if not values:
            raise ValueError("Provide at least one metadata field to update.")
        for name, value in values.items():
            if not isinstance(value, str):
                raise ValueError(f"{name.capitalize()} must be text.")
            if len(value) > EDITABLE_METADATA_FIELDS[name]:
                raise ValueError(
                    f"{name.capitalize()} must be no more than "
                    f"{EDITABLE_METADATA_FIELDS[name]} characters."
                )
        state.metadata.update(values)
        return jsonify(metadata_response(state))

    return app


app = create_app()


if __name__ == "__main__":
    app.run(host="127.0.0.1", port=5000, debug=False)
