import { useCallback, useEffect, useRef, useState } from "react";
import {
  jsonOptions,
  prepareImage,
  requestBlob,
  requestImage,
  type ProcessedImage,
} from "./api";
import { filters } from "./filters";
import type {
  AdjustmentName,
  AdjustmentValues,
  EditableMetadata,
  EditorStatus,
  FilterItem,
  ImageMetadata,
} from "./types";

export const defaultAdjustments: AdjustmentValues = {
  brightness: 0,
  contrast: 100,
  saturation: 100,
  ambiance: 0,
  highlights: 0,
  shadows: 0,
  warmth: 0,
};

const adjustmentNames = Object.keys(defaultAdjustments) as AdjustmentName[];

function changedAdjustments(values: AdjustmentValues) {
  return adjustmentNames.filter(
    (name) => values[name] !== defaultAdjustments[name],
  );
}

function errorMessage(error: unknown, fallback: string): string {
  return error instanceof Error ? error.message : fallback;
}

export function useEditor() {
  const [sessionId, setSessionId] = useState<string | null>(null);
  const [imageUrl, setImageUrl] = useState<string | null>(null);
  const [dimensions, setDimensions] = useState({ width: 0, height: 0 });
  const [metadata, setMetadata] = useState<ImageMetadata | null>(null);
  const [previewUrls, setPreviewUrls] = useState<Record<string, string>>({});
  const [previewErrors, setPreviewErrors] = useState<Record<string, string>>({});
  const [adjustments, setAdjustments] =
    useState<AdjustmentValues>(defaultAdjustments);
  const [status, setStatus] = useState<EditorStatus>({
    message: "Ready",
    isError: false,
  });
  const [busy, setBusy] = useState(false);
  const operationInFlight = useRef(false);
  const previewController = useRef<AbortController | null>(null);
  const previewGeneration = useRef(0);
  const previewUrlsRef = useRef<Record<string, string>>({});
  const previewTimer = useRef<number | undefined>(undefined);

  useEffect(() => {
    return () => {
      if (previewTimer.current !== undefined) {
        window.clearTimeout(previewTimer.current);
      }
      previewController.current?.abort();
    };
  }, []);

  useEffect(() => {
    if (!imageUrl) return;
    return () => URL.revokeObjectURL(imageUrl);
  }, [imageUrl]);

  useEffect(() => () => {
    Object.values(previewUrlsRef.current).forEach(URL.revokeObjectURL);
  }, []);

  const showImage = useCallback((image: ProcessedImage) => {
    setImageUrl(URL.createObjectURL(image.blob));
    setDimensions({ width: image.width, height: image.height });
  }, []);

  const resetAdjustmentValues = useCallback(() => {
    setAdjustments({ ...defaultAdjustments });
  }, []);

  const clearFilterPreviews = useCallback(() => {
    previewGeneration.current += 1;
    Object.values(previewUrlsRef.current).forEach(URL.revokeObjectURL);
    previewUrlsRef.current = {};
    setPreviewUrls({});
    setPreviewErrors({});
  }, []);

  const cancelPendingPreview = useCallback(() => {
    if (previewTimer.current !== undefined) {
      window.clearTimeout(previewTimer.current);
      previewTimer.current = undefined;
    }
    previewController.current?.abort();
    previewController.current = null;
  }, []);

  const loadFilterPreviews = useCallback(async (id: string) => {
    clearFilterPreviews();
    const generation = previewGeneration.current;
    await Promise.all(filters.map(async (filter: FilterItem) => {
      try {
        const blob = await requestBlob(
          "/api/filter",
          jsonOptions({
            session_id: id,
            name: filter.name,
            thumbnail: true,
          }),
        );
        const bitmap = await createImageBitmap(blob);
        bitmap.close();
        const url = URL.createObjectURL(blob);
        if (generation !== previewGeneration.current) {
          URL.revokeObjectURL(url);
          return;
        }
        const nextUrls = { ...previewUrlsRef.current, [filter.name]: url };
        previewUrlsRef.current = nextUrls;
        setPreviewUrls(nextUrls);
        setPreviewErrors((current) => {
          const next = { ...current };
          delete next[filter.name];
          return next;
        });
      } catch (error) {
        if (generation === previewGeneration.current) {
          setPreviewErrors((current) => ({
            ...current,
            [filter.name]: errorMessage(error, "Preview could not be loaded."),
          }));
        }
      }
    }));
  }, [clearFilterPreviews]);

  const importImage = useCallback(async (file: File) => {
    cancelPendingPreview();
    clearFilterPreviews();
    setBusy(true);
    setStatus({ message: "Importing image…", isError: false });
    const form = new FormData();
    try {
      const uploadFile = await prepareImage(file);
      form.append("image", uploadFile);
      form.append("source_name", file.name);
      form.append("source_type", file.type);
      form.append("source_size", String(file.size));
      const response = await fetch("/api/upload", { method: "POST", body: form });
      if (!response.ok) {
        const body = (await response.json().catch(() => null)) as
          | { error?: string }
          | null;
        throw new Error(body?.error ?? `Import failed (${response.status}).`);
      }
      const id = response.headers.get("X-Editor-Session");
      if (!id) throw new Error("The server did not create an image session.");
      const imageWidth = Number(response.headers.get("X-Image-Width"));
      const imageHeight = Number(response.headers.get("X-Image-Height"));
      if (!Number.isInteger(imageWidth) || !Number.isInteger(imageHeight)) {
        throw new Error("The server returned invalid image dimensions.");
      }
      const image = {
        blob: await response.blob(),
        width: imageWidth,
        height: imageHeight,
      };
      setSessionId(id);
      setMetadata(null);
      showImage(image);
      resetAdjustmentValues();
      setStatus({ message: "Image imported.", isError: false });
      void loadFilterPreviews(id);
    } catch (error) {
      setStatus({
        message: errorMessage(error, "Could not import image."),
        isError: true,
      });
    } finally {
      setBusy(false);
    }
  }, [cancelPendingPreview, clearFilterPreviews, loadFilterPreviews, resetAdjustmentValues, showImage]);

  const loadMetadata = useCallback(async () => {
    if (!sessionId) throw new Error("Import an image before viewing its details.");
    const response = await fetch(`/api/metadata/${sessionId}`);
    if (!response.ok) {
      const body = (await response.json().catch(() => null)) as
        | { error?: string }
        | null;
      throw new Error(body?.error ?? `Could not load metadata (${response.status}).`);
    }
    const imageMetadata = (await response.json()) as ImageMetadata;
    setMetadata(imageMetadata);
    return imageMetadata;
  }, [sessionId]);

  const saveMetadata = useCallback(async (values: EditableMetadata) => {
    if (!sessionId) throw new Error("Import an image before editing its metadata.");
    const response = await fetch(`/api/metadata/${sessionId}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(values),
    });
    if (!response.ok) {
      const body = (await response.json().catch(() => null)) as
        | { error?: string }
        | null;
      throw new Error(body?.error ?? `Could not save metadata (${response.status}).`);
    }
    const imageMetadata = (await response.json()) as ImageMetadata;
    setMetadata(imageMetadata);
    return imageMetadata;
  }, [sessionId]);

  const schedulePreview = useCallback((
    path: string,
    body: Record<string, unknown>,
    label: string,
    method: "GET" | "POST" = "POST",
  ) => {
    if (!sessionId) return;
    if (previewTimer.current !== undefined) {
      window.clearTimeout(previewTimer.current);
    }
    previewController.current?.abort();
    previewController.current = null;
    setStatus({ message: `Previewing ${label}…`, isError: false });
    previewTimer.current = window.setTimeout(async () => {
      previewTimer.current = undefined;
      const controller = new AbortController();
      previewController.current = controller;
      try {
        const image = await requestImage(
          path,
          method === "GET"
            ? { signal: controller.signal }
            : {
                ...jsonOptions({
                  session_id: sessionId,
                  preview: true,
                  ...body,
                }),
                signal: controller.signal,
              },
        );
        if (!controller.signal.aborted) {
          showImage(image);
          setStatus({ message: `${label} preview ready.`, isError: false });
        }
      } catch (error) {
        if (!controller.signal.aborted) {
          setStatus({
            message: errorMessage(error, `Could not preview ${label}.`),
            isError: true,
          });
        }
      } finally {
        if (previewController.current === controller) {
          previewController.current = null;
        }
      }
    }, 100);
  }, [sessionId, showImage]);

  const applyFilter = useCallback(async (name: string, strength?: number) => {
    if (!sessionId || operationInFlight.current) return;
    operationInFlight.current = true;
    cancelPendingPreview();
    setBusy(true);
    setStatus({ message: "Applying filter…", isError: false });
    try {
      const image = await requestImage(
        "/api/filter",
        jsonOptions({ session_id: sessionId, name, ...(strength === undefined ? {} : { strength }) }),
      );
      showImage(image);
      resetAdjustmentValues();
      setStatus({ message: "Filter applied.", isError: false });
      void loadFilterPreviews(sessionId);
    } catch (error) {
      setStatus({
        message: errorMessage(error, "Could not apply filter."),
        isError: true,
      });
    } finally {
      operationInFlight.current = false;
      setBusy(false);
    }
  }, [cancelPendingPreview, loadFilterPreviews, resetAdjustmentValues, sessionId, showImage]);

  const previewAdjustments = useCallback((values: AdjustmentValues) => {
    const activeAdjustments = changedAdjustments(values);
    if (!activeAdjustments.length) {
      if (sessionId) {
        schedulePreview(
          `/api/current/${sessionId}?preview=true`,
          {},
          "adjustments",
          "GET",
        );
      }
      return;
    }
    schedulePreview(
      "/api/adjust",
      {
        adjustments: activeAdjustments.map((name) => ({
          name,
          value: values[name],
        })),
      },
      "adjustments",
    );
  }, [schedulePreview, sessionId]);

  const previewFilter = useCallback((name: string, strength?: number) => {
    schedulePreview(
      "/api/filter",
      { name, ...(strength === undefined ? {} : { strength }) },
      name.replace(/-/g, " "),
    );
  }, [schedulePreview]);

  const previewGeometry = useCallback((
    operation: string,
    parameters: Record<string, number | string> = {},
  ) => {
    schedulePreview(
      "/api/geometry",
      { operation, ...parameters },
      operation,
    );
  }, [schedulePreview]);

  const updateAdjustment = useCallback((name: AdjustmentName, value: number) => {
    const next = { ...adjustments, [name]: value };
    setAdjustments(next);
    previewAdjustments(next);
  }, [adjustments, previewAdjustments]);

  const applyAdjustments = useCallback(async () => {
    if (!sessionId || operationInFlight.current) return;
    const changed = changedAdjustments(adjustments);
    if (!changed.length) return;

    operationInFlight.current = true;
    cancelPendingPreview();
    setBusy(true);
    setStatus({ message: "Applying adjustments…", isError: false });
    try {
      const image = await requestImage(
        "/api/adjust",
        jsonOptions({
          session_id: sessionId,
          adjustments: changed.map((name) => ({
            name,
            value: adjustments[name],
          })),
        }),
      );
      showImage(image);
      resetAdjustmentValues();
      setStatus({ message: "Adjustments applied.", isError: false });
    } catch (error) {
      setStatus({
        message: errorMessage(error, "Could not apply adjustments."),
        isError: true,
      });
    } finally {
      operationInFlight.current = false;
      setBusy(false);
    }
  }, [adjustments, cancelPendingPreview, resetAdjustmentValues, sessionId, showImage]);

  const resetAdjustments = useCallback(async () => {
    if (!sessionId) return;
    cancelPendingPreview();
    resetAdjustmentValues();
    schedulePreview(
      `/api/current/${sessionId}?preview=true`,
      {},
      "adjustments",
      "GET",
    );
  }, [cancelPendingPreview, resetAdjustmentValues, schedulePreview, sessionId]);

  const runGeometry = useCallback(async (
    operation: string,
    parameters: Record<string, number | string> = {},
  ) => {
    if (!sessionId || operationInFlight.current) return false;
    operationInFlight.current = true;
    cancelPendingPreview();
    setBusy(true);
    setStatus({ message: "Transforming image…", isError: false });
    try {
      const image = await requestImage(
        "/api/geometry",
        jsonOptions({ session_id: sessionId, operation, ...parameters }),
      );
      showImage(image);
      resetAdjustmentValues();
      setStatus({ message: "Image transformed.", isError: false });
      void loadFilterPreviews(sessionId);
      return true;
    } catch (error) {
      setStatus({
        message: errorMessage(error, "Could not transform image."),
        isError: true,
      });
      return false;
    } finally {
      operationInFlight.current = false;
      setBusy(false);
    }
  }, [cancelPendingPreview, loadFilterPreviews, resetAdjustmentValues, sessionId, showImage]);

  const runHistory = useCallback(async (action: "undo" | "redo") => {
    if (!sessionId || operationInFlight.current) return;
    operationInFlight.current = true;
    cancelPendingPreview();
    setBusy(true);
    try {
      const image = await requestImage(
        `/api/history/${action}`,
        jsonOptions({ session_id: sessionId }),
      );
      showImage(image);
      resetAdjustmentValues();
      setStatus({
        message: action === "undo" ? "Undid last change." : "Redid change.",
        isError: false,
      });
      void loadFilterPreviews(sessionId);
    } catch (error) {
      setStatus({
        message: errorMessage(error, "History action failed."),
        isError: true,
      });
    } finally {
      operationInFlight.current = false;
      setBusy(false);
    }
  }, [cancelPendingPreview, loadFilterPreviews, resetAdjustmentValues, sessionId, showImage]);

  const exportImage = useCallback((
    format: "png" | "jpg" | "svg",
    quality: number,
    background: string,
  ) => {
    if (!sessionId) return;
    const query = new URLSearchParams({ format });
    if (format === "jpg") {
      query.set("quality", String(quality));
      query.set("background", background);
    }
    window.location.assign(`/api/export/${sessionId}?${query.toString()}`);
  }, [sessionId]);

  return {
    adjustments,
    applyAdjustments,
    applyFilter,
    busy,
    dimensions,
    exportImage,
    imageUrl,
    importImage,
    loadMetadata,
    metadata,
    previewFilter,
    previewGeometry,
    previewErrors,
    previewUrls,
    resetAdjustments,
    runGeometry,
    runHistory,
    saveMetadata,
    sessionId,
    status,
    updateAdjustment,
  };
}
