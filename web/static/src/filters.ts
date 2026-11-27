import type { FilterItem } from "./types";

export const filters: FilterItem[] = [
  { name: "invert", label: "Invert" },
  { name: "grayscale", label: "Grayscale" },
  { name: "sepia", label: "Sepia" },
  { name: "sobel", label: "Sobel" },
  { name: "cartoon", label: "Cartoon" },
  { name: "emboss", label: "Emboss" },
  { name: "oil-paint", label: "Oil paint" },
];

export const blurFilters: FilterItem[] = [
  { name: "gaussian-blur", label: "Gaussian" },
  { name: "median-blur", label: "Median" },
  { name: "motion-blur", label: "Motion" },
  { name: "bilateral-blur", label: "Bilateral" },
];

export const grainFilters: FilterItem[] = [
  { name: "fine-grain", label: "Fine grain" },
  { name: "film-grain", label: "Film grain" },
  { name: "coarse-grain", label: "Coarse grain" },
  { name: "salt-pepper", label: "Salt & pepper" },
];

export const sharpenFilters: FilterItem[] = [
  { name: "sharpen", label: "Sharpen" },
  { name: "unsharp-mask", label: "Unsharp mask" },
  { name: "high-pass-sharpen", label: "High-pass" },
];
