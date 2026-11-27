export type FilterItem = {
  name: string;
  label: string;
};

export type AdjustmentName =
  | "brightness"
  | "contrast"
  | "saturation"
  | "ambiance"
  | "highlights"
  | "shadows"
  | "warmth";

export type AdjustmentValues = Record<AdjustmentName, number>;

export type EditorStatus = {
  message: string;
  isError: boolean;
};

export type EditableMetadata = {
  title: string;
  author: string;
  description: string;
  copyright: string;
};

export type ImageMetadata = EditableMetadata & {
  fileName: string;
  format: string;
  width: number;
  height: number;
  colorMode: string;
  hasAlpha: boolean;
  fileSize: number;
};

export type CropSelection = {
  x: number;
  y: number;
  width: number;
  height: number;
};
