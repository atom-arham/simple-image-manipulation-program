export type ApiOptions = {
  method?: string;
  body?: BodyInit;
  headers?: HeadersInit;
  signal?: AbortSignal;
};

export type ProcessedImage = {
  blob: Blob;
  width: number;
  height: number;
};

export async function requestImage(
  path: string,
  options: ApiOptions = {},
): Promise<ProcessedImage> {
  const response = await fetch(path, options);
  if (!response.ok) {
    const body = (await response.json().catch(() => null)) as
      | { error?: string }
      | null;
    throw new Error(body?.error ?? `Request failed (${response.status}).`);
  }
  const width = Number(response.headers.get("X-Image-Width"));
  const height = Number(response.headers.get("X-Image-Height"));
  if (!Number.isInteger(width) || !Number.isInteger(height) || width < 1 || height < 1) {
    throw new Error("The server returned invalid image dimensions.");
  }
  return { blob: await response.blob(), width, height };
}

export async function requestBlob(
  path: string,
  options: ApiOptions = {},
): Promise<Blob> {
  const response = await fetch(path, options);
  if (!response.ok) {
    const body = (await response.json().catch(() => null)) as
      | { error?: string }
      | null;
    throw new Error(body?.error ?? `Request failed (${response.status}).`);
  }
  return response.blob();
}

export function jsonOptions(body: Record<string, unknown>): ApiOptions {
  return {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  };
}

export async function prepareImage(file: File): Promise<File> {
  if (
    file.type !== "image/svg+xml" &&
    !file.name.toLowerCase().endsWith(".svg")
  ) {
    return file;
  }

  const sourceUrl = URL.createObjectURL(file);
  try {
    const image = await new Promise<HTMLImageElement>((resolve, reject) => {
      const element = new Image();
      element.onload = () => resolve(element);
      element.onerror = () => reject(new Error("Could not read the SVG image."));
      element.src = sourceUrl;
    });
    const width = image.naturalWidth;
    const height = image.naturalHeight;
    if (!width || !height || width * height > 20_000_000) {
      throw new Error("SVG dimensions must be valid and at most 20 megapixels.");
    }

    const canvas = document.createElement("canvas");
    canvas.width = width;
    canvas.height = height;
    const context = canvas.getContext("2d");
    if (!context) throw new Error("Could not rasterize the SVG image.");
    context.drawImage(image, 0, 0);

    const png = await new Promise<Blob>((resolve, reject) => {
      canvas.toBlob((blob) => {
        if (blob) resolve(blob);
        else reject(new Error("Could not convert the SVG image to PNG."));
      }, "image/png");
    });
    const pngName = file.name.replace(/\.svg$/i, "") || "image";
    return new File([png], `${pngName}.png`, { type: "image/png" });
  } finally {
    URL.revokeObjectURL(sourceUrl);
  }
}
