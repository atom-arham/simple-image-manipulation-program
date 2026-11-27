import { useRef, useState } from "react";
import { Button, Select, Slider } from "@radix-ui/themes";
import {
  DownloadIcon,
  MoonIcon,
  ResetIcon,
  SunIcon,
  UploadIcon,
} from "@radix-ui/react-icons";

type ExportFormat = "png" | "jpg" | "svg";
type FormatOption = { id: ExportFormat; text: string };

type Props = {
  disabled: boolean;
  darkTheme: boolean;
  onImport: (file: File) => void;
  onExport: (format: ExportFormat, quality: number, background: string) => void;
  onUndo: () => void;
  onRedo: () => void;
  onTheme: () => void;
};

const formats: FormatOption[] = [
  { id: "png", text: "PNG · transparent" },
  { id: "jpg", text: "JPG · flattened" },
  { id: "svg", text: "SVG · embedded image" },
];

export function TopBar({
  disabled,
  darkTheme,
  onImport,
  onExport,
  onUndo,
  onRedo,
  onTheme,
}: Props) {
  const fileInput = useRef<HTMLInputElement>(null);
  const [format, setFormat] = useState<ExportFormat>("png");
  const [quality, setQuality] = useState(92);
  const [background, setBackground] = useState("#ffffff");
  const selectedFormat = formats.find((option) => option.id === format);

  return (
    <>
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

      <div className="toolbar-content" role="toolbar" aria-label="Image actions">
        <div className="toolbar-actions">
          <Button
            size="2"
            variant="solid"
            onClick={() => fileInput.current?.click()}
          >
            <UploadIcon />
            Import
          </Button>
          <Button
            size="2"
            variant="soft"
            disabled={disabled}
            onClick={onUndo}
          >
            <ResetIcon />
            Undo
          </Button>
          <Button
            size="2"
            variant="soft"
            disabled={disabled}
            onClick={onRedo}
          >
            <ResetIcon className="redo-icon" />
            Redo
          </Button>
          <Button size="2" variant="ghost" onClick={onTheme}>
            {darkTheme ? <SunIcon /> : <MoonIcon />}
            {darkTheme ? "Light theme" : "Dark theme"}
          </Button>
        </div>

        <div className="export-controls">
          <label className="export-format-field">
            <span>Export format</span>
            <Select.Root
              value={format}
              onValueChange={(value) => setFormat(value as ExportFormat)}
            >
              <Select.Trigger
                className="export-format-trigger"
                aria-label="Export format"
              >
                {selectedFormat?.text}
              </Select.Trigger>
              <Select.Content position="popper" sideOffset={4}>
                {formats.map((option) => (
                  <Select.Item key={option.id} value={option.id}>
                    {option.text}
                  </Select.Item>
                ))}
              </Select.Content>
            </Select.Root>
          </label>
          {format === "jpg" && (
            <div className="export-jpeg-options">
              <label className="quality-control">
                <span>JPG quality · {quality}</span>
                <Slider
                  aria-label="JPG quality"
                  min={1}
                  max={100}
                  step={1}
                  value={[quality]}
                  onValueChange={([value]) => setQuality(value)}
                  size="1"
                />
              </label>
              <label className="background-color">
                <span>Background</span>
                <input
                  type="color"
                  value={background}
                  aria-label="JPG background color"
                  onChange={(event) => setBackground(event.currentTarget.value)}
                />
              </label>
            </div>
          )}
          <Button
            size="2"
            variant="outline"
            disabled={disabled}
            onClick={() => onExport(format, quality, background)}
          >
            <DownloadIcon />
            Export
          </Button>
        </div>
      </div>
    </>
  );
}
