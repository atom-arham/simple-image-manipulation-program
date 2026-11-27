import { useEffect, useState, type ReactNode } from "react";
import { Button, TextField } from "@radix-ui/themes";
import {
  CropIcon,
  RotateCounterClockwiseIcon,
} from "@radix-ui/react-icons";
import type { CropSelection } from "../types";

const MAX_RESIZED_PIXELS = 20_000_000;

type Props = {
  dimensions: { width: number; height: number };
  disabled: boolean;
  busy: boolean;
  cropActive: boolean;
  cropSelection: CropSelection | null;
  onCropToggle: () => void;
  onCropApply: () => void;
  onCropCancel: () => void;
  onGeometry: (
    operation: string,
    parameters?: Record<string, number | string>,
  ) => void;
};

export function TransformPanel({
  dimensions,
  disabled,
  busy,
  cropActive,
  cropSelection,
  onCropToggle,
  onCropApply,
  onCropCancel,
  onGeometry,
}: Props) {
  const [resizeWidth, setResizeWidth] = useState(0);
  const [resizeHeight, setResizeHeight] = useState(0);
  const [scalePercent, setScalePercent] = useState(100);

  useEffect(() => {
    setResizeWidth(dimensions.width);
    setResizeHeight(dimensions.height);
    setScalePercent(100);
  }, [dimensions]);

  const maxScalePercent = dimensions.width && dimensions.height
    ? Math.max(
        100,
        Math.min(
          500,
          Math.floor(Math.sqrt(
            MAX_RESIZED_PIXELS / (dimensions.width * dimensions.height),
          ) * 100),
        ),
      )
    : 500;
  const scaledWidth = Math.max(
    1,
    Math.round(dimensions.width * scalePercent / 100),
  );
  const scaledHeight = Math.max(
    1,
    Math.round(dimensions.height * scalePercent / 100),
  );
  const canScale =
    scalePercent >= 1 &&
    scalePercent <= maxScalePercent &&
    scalePercent !== 100 &&
    scaledWidth * scaledHeight <= MAX_RESIZED_PIXELS;

  return (
    <div className="tool-sections transform-sections">
      <TransformAccordionSection value="crop" title="Crop">
        <Button
          type="button"
          variant={cropActive ? "solid" : "soft"}
          disabled={disabled || busy}
          aria-pressed={cropActive}
          onClick={onCropToggle}
        >
          <CropIcon aria-hidden="true" />
          {cropActive ? "Cancel crop" : "Start crop"}
        </Button>
        {cropActive && (
          <>
            <p className="helper-text">
              Drag on the image to draw a crop. Move the selection or drag a
              corner to adjust it.
            </p>
            <div className="transform-actions">
              <Button
                type="button"
                variant="solid"
                disabled={
                  disabled ||
                  busy ||
                  !cropSelection ||
                  cropSelection.width < 1 ||
                  cropSelection.height < 1
                }
                onClick={onCropApply}
              >
                Apply crop
              </Button>
              <Button
                type="button"
                variant="soft"
                disabled={busy}
                onClick={onCropCancel}
              >
                Cancel
              </Button>
            </div>
          </>
        )}
      </TransformAccordionSection>

      <TransformAccordionSection value="rotate" title="Rotate and mirror">
        <div className="operation-button-row">
          <Button
            type="button"
            variant="outline"
            disabled={disabled || busy}
            onClick={() => onGeometry("rotate", { direction: "left" })}
          >
            <RotateCounterClockwiseIcon aria-hidden="true" />
            Rotate left
          </Button>
          <Button
            type="button"
            variant="outline"
            disabled={disabled || busy}
            onClick={() => onGeometry("rotate", { direction: "right" })}
          >
            <RotateCounterClockwiseIcon
              className="rotate-clockwise-icon"
              aria-hidden="true"
            />
            Rotate right
          </Button>
          <Button
            type="button"
            variant="outline"
            disabled={disabled || busy}
            onClick={() =>
              onGeometry("flip", { direction: "horizontal" })
            }
          >
            Flip horizontal (mirror)
          </Button>
          <Button
            type="button"
            variant="outline"
            disabled={disabled || busy}
            onClick={() => onGeometry("flip", { direction: "vertical" })}
          >
            Flip vertical (mirror)
          </Button>
        </div>
      </TransformAccordionSection>

      <TransformAccordionSection value="scale" title="Scale">
        <label className="number-input-field">
          <span>Scale percentage</span>
          <TextField.Root
            type="number"
            min={1}
            max={maxScalePercent}
            step={1}
            value={scalePercent}
            disabled={disabled || busy}
            aria-label="Scale percentage"
            onChange={(event) =>
              setScalePercent(Number(event.currentTarget.value) || 0)
            }
          />
        </label>
        <Button
          type="button"
          variant="outline"
          disabled={disabled || busy || !canScale}
          onClick={() =>
            onGeometry("resize", { width: scaledWidth, height: scaledHeight })
          }
        >
          Scale image
        </Button>
      </TransformAccordionSection>

      <TransformAccordionSection value="resize" title="Resize">
        <div className="number-input-row">
          <label className="number-input-field">
            <span>Width</span>
            <TextField.Root
              type="number"
              min={1}
              max={20_000}
              value={resizeWidth}
              size="1"
              disabled={disabled || busy}
              onChange={(event) =>
                setResizeWidth(Number(event.currentTarget.value) || 0)
              }
            />
          </label>
          <label className="number-input-field">
            <span>Height</span>
            <TextField.Root
              type="number"
              min={1}
              max={20_000}
              value={resizeHeight}
              size="1"
              disabled={disabled || busy}
              onChange={(event) =>
                setResizeHeight(Number(event.currentTarget.value) || 0)
              }
            />
          </label>
        </div>
        <Button
          type="button"
          variant="outline"
          disabled={disabled || busy || !resizeWidth || !resizeHeight}
          onClick={() =>
            onGeometry("resize", {
              width: resizeWidth,
              height: resizeHeight,
            })
          }
        >
          Resize image
        </Button>
      </TransformAccordionSection>
    </div>
  );
}

function TransformAccordionSection({
  value,
  title,
  children,
}: {
  value: string;
  title: string;
  children: ReactNode;
}) {
  return (
    <section id={`tools-${value}`} className="tool-menu-section">
      <h3 className="tool-menu-heading">{title}</h3>
      <div className="tool-menu-content transform-group">{children}</div>
    </section>
  );
}
