import { useEffect, useRef, useState, type PointerEvent } from "react";
import { Button } from "@radix-ui/themes";
import { ZoomInIcon, ZoomOutIcon } from "@radix-ui/react-icons";
import type { CropSelection } from "../types";

type Props = {
  imageUrl: string | null;
  dimensions: { width: number; height: number };
  onImport: (file: File) => void;
  cropActive: boolean;
  cropSelection: CropSelection | null;
  onCropSelectionChange: (selection: CropSelection) => void;
};

type CropHandle = "nw" | "ne" | "sw" | "se";
type CropInteraction = {
  pointerId: number;
  mode: "draw" | "move" | CropHandle;
  start: { x: number; y: number };
  initial: CropSelection | null;
};

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

export function CanvasPanel({
  imageUrl,
  dimensions,
  onImport,
  cropActive,
  cropSelection,
  onCropSelectionChange,
}: Props) {
  const fileInput = useRef<HTMLInputElement>(null);
  const viewportRef = useRef<HTMLDivElement>(null);
  const cropInteraction = useRef<CropInteraction | null>(null);
  const [zoom, setZoom] = useState(100);
  const [viewport, setViewport] = useState({ width: 0, height: 0 });

  useEffect(() => {
    const element = viewportRef.current;
    if (!element) return;
    const observer = new ResizeObserver(([entry]) => {
      setViewport({
        width: entry.contentRect.width,
        height: entry.contentRect.height,
      });
    });
    observer.observe(element);
    return () => observer.disconnect();
  }, []);

  const fitScale =
    dimensions.width > 0 && dimensions.height > 0 && viewport.width > 0 && viewport.height > 0
      ? Math.min(viewport.width / dimensions.width, viewport.height / dimensions.height)
      : 1;
  const imageWidth = Math.max(1, Math.round(dimensions.width * fitScale * zoom / 100));
  const imageHeight = Math.max(1, Math.round(dimensions.height * fitScale * zoom / 100));
  const stageWidth = Math.max(viewport.width, imageWidth);
  const stageHeight = Math.max(viewport.height, imageHeight);

  const getImagePoint = (event: PointerEvent<HTMLDivElement>) => {
    const bounds = event.currentTarget.getBoundingClientRect();
    return {
      x: clamp(
        ((event.clientX - bounds.left) / bounds.width) * dimensions.width,
        0,
        dimensions.width,
      ),
      y: clamp(
        ((event.clientY - bounds.top) / bounds.height) * dimensions.height,
        0,
        dimensions.height,
      ),
    };
  };

  const updateCrop = (event: PointerEvent<HTMLDivElement>) => {
    const interaction = cropInteraction.current;
    if (!interaction || interaction.pointerId !== event.pointerId) return;
    const point = getImagePoint(event);
    const deltaX = point.x - interaction.start.x;
    const deltaY = point.y - interaction.start.y;
    const initial = interaction.initial;

    if (interaction.mode === "draw") {
      onCropSelectionChange({
        x: Math.min(interaction.start.x, point.x),
        y: Math.min(interaction.start.y, point.y),
        width: Math.max(1, Math.abs(deltaX)),
        height: Math.max(1, Math.abs(deltaY)),
      });
      return;
    }

    if (!initial) return;
    if (interaction.mode === "move") {
      onCropSelectionChange({
        ...initial,
        x: clamp(initial.x + deltaX, 0, dimensions.width - initial.width),
        y: clamp(initial.y + deltaY, 0, dimensions.height - initial.height),
      });
      return;
    }

    const anchorX = interaction.mode.endsWith("w")
      ? initial.x + initial.width
      : initial.x;
    const anchorY = interaction.mode.startsWith("n")
      ? initial.y + initial.height
      : initial.y;
    const edgeX = clamp(point.x, 0, dimensions.width);
    const edgeY = clamp(point.y, 0, dimensions.height);
    const left = Math.min(anchorX, edgeX);
    const top = Math.min(anchorY, edgeY);
    onCropSelectionChange({
      x: left,
      y: top,
      width: Math.max(1, Math.abs(anchorX - edgeX)),
      height: Math.max(1, Math.abs(anchorY - edgeY)),
    });
  };

  const startCropInteraction = (event: PointerEvent<HTMLDivElement>) => {
    const point = getImagePoint(event);
    const target = event.target as HTMLElement;
    const handle = target.closest<HTMLElement>("[data-crop-handle]")
      ?.dataset.cropHandle as CropHandle | undefined;
    const selection = cropSelection;
    const insideSelection = selection
      ? point.x >= selection.x &&
        point.x <= selection.x + selection.width &&
        point.y >= selection.y &&
        point.y <= selection.y + selection.height
      : false;
    const mode = handle ?? (insideSelection ? "move" : "draw");
    cropInteraction.current = {
      pointerId: event.pointerId,
      mode,
      start: point,
      initial: selection ? { ...selection } : null,
    };
    event.currentTarget.setPointerCapture(event.pointerId);
    if (mode === "draw") {
      onCropSelectionChange({ x: point.x, y: point.y, width: 1, height: 1 });
    }
    event.preventDefault();
  };

  const endCropInteraction = (event: PointerEvent<HTMLDivElement>) => {
    if (cropInteraction.current?.pointerId !== event.pointerId) return;
    cropInteraction.current = null;
    if (event.currentTarget.hasPointerCapture(event.pointerId)) {
      event.currentTarget.releasePointerCapture(event.pointerId);
    }
  };

  return (
    <section className="canvas-panel" aria-label="Image canvas">
      <div ref={viewportRef} className="canvas-viewport">
        {imageUrl ? (
          <div
            className="canvas-stage"
            style={{ width: stageWidth, height: stageHeight }}
          >
            <div
              className="canvas-image-wrap"
              style={{ width: imageWidth, height: imageHeight }}
            >
              <img
                className="editor-canvas"
                src={imageUrl}
                alt="Current edited image"
                draggable={false}
                style={{ width: imageWidth, height: imageHeight }}
              />
              {cropActive && (
                <div
                  className="crop-overlay"
                  role="group"
                  aria-label="Crop selection. Drag to draw, move, or resize."
                  onPointerDown={startCropInteraction}
                  onPointerMove={updateCrop}
                  onPointerUp={endCropInteraction}
                  onPointerCancel={endCropInteraction}
                >
                  {cropSelection && (
                    <>
                      <div
                        className="crop-shade crop-shade-top"
                        style={{
                          height: `${cropSelection.y / dimensions.height * 100}%`,
                        }}
                      />
                      <div
                        className="crop-shade crop-shade-bottom"
                        style={{
                          top: `${(cropSelection.y + cropSelection.height) / dimensions.height * 100}%`,
                        }}
                      />
                      <div
                        className="crop-shade crop-shade-left"
                        style={{
                          top: `${cropSelection.y / dimensions.height * 100}%`,
                          width: `${cropSelection.x / dimensions.width * 100}%`,
                          height: `${cropSelection.height / dimensions.height * 100}%`,
                        }}
                      />
                      <div
                        className="crop-shade crop-shade-right"
                        style={{
                          top: `${cropSelection.y / dimensions.height * 100}%`,
                          left: `${(cropSelection.x + cropSelection.width) / dimensions.width * 100}%`,
                          height: `${cropSelection.height / dimensions.height * 100}%`,
                        }}
                      />
                      <div
                        className="crop-selection"
                        style={{
                          left: `${cropSelection.x / dimensions.width * 100}%`,
                          top: `${cropSelection.y / dimensions.height * 100}%`,
                          width: `${cropSelection.width / dimensions.width * 100}%`,
                          height: `${cropSelection.height / dimensions.height * 100}%`,
                        }}
                      >
                        {(["nw", "ne", "sw", "se"] as const).map((handle) => (
                          <span
                            key={handle}
                            className={`crop-handle crop-handle-${handle}`}
                            data-crop-handle={handle}
                          />
                        ))}
                      </div>
                    </>
                  )}
                </div>
              )}
            </div>
          </div>
        ) : (
          <div className="empty-state">
            <div className="empty-icon" aria-hidden="true">▧</div>
            <h1>Your image, your style</h1>
            <p>Import an image to start editing. Your image stays on this app&apos;s server.</p>
            <Button
              type="button"
              onClick={() => fileInput.current?.click()}
            >
              Choose image
            </Button>
            <input
              ref={fileInput}
              className="visually-hidden"
              type="file"
              accept="image/png,image/jpeg,image/webp,image/svg+xml,.svg"
              onChange={(event) => {
                const file = event.currentTarget.files?.[0];
                if (file) onImport(file);
                event.currentTarget.value = "";
              }}
            />
            <span className="file-note">PNG, JPG, WebP or SVG · up to 20 MB</span>
          </div>
        )}
      </div>
      {imageUrl && (
        <div className="canvas-zoom-controls" aria-label="Canvas zoom">
          <Button
            type="button"
            variant="ghost"
            size="2"
            aria-label="Zoom out"
            disabled={zoom <= 25}
            onClick={() => setZoom((current) => Math.max(25, current - 25))}
          >
            <ZoomOutIcon />
          </Button>
          <span aria-live="polite">{zoom}%</span>
          <Button
            type="button"
            variant="ghost"
            size="2"
            aria-label="Zoom in"
            disabled={zoom >= 500}
            onClick={() => setZoom((current) => Math.min(500, current + 25))}
          >
            <ZoomInIcon />
          </Button>
        </div>
      )}
    </section>
  );
}
