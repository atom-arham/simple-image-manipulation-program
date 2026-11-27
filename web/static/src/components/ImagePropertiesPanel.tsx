import { useEffect, useState } from "react";
import { Button, TextArea, TextField } from "@radix-ui/themes";
import type { EditableMetadata, ImageMetadata } from "../types";

type Props = {
  disabled: boolean;
  onLoad: () => Promise<ImageMetadata>;
  onSave: (values: EditableMetadata) => Promise<ImageMetadata>;
};

const emptyMetadata: EditableMetadata = {
  title: "",
  author: "",
  description: "",
  copyright: "",
};

function formatFileSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

function editableValues(image: ImageMetadata): EditableMetadata {
  return {
    title: image.title,
    author: image.author,
    description: image.description,
    copyright: image.copyright,
  };
}

export function ImagePropertiesPanel({ disabled, onLoad, onSave }: Props) {
  const [image, setImage] = useState<ImageMetadata | null>(null);
  const [values, setValues] = useState<EditableMetadata>(emptyMetadata);
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [saved, setSaved] = useState(false);

  useEffect(() => {
    if (disabled) {
      setImage(null);
      setValues(emptyMetadata);
      return;
    }

    let active = true;
    setLoading(true);
    setError("");
    onLoad()
      .then((loaded) => {
        if (!active) return;
        setImage(loaded);
        setValues(editableValues(loaded));
      })
      .catch((cause: unknown) => {
        if (active) {
          setError(cause instanceof Error
            ? cause.message
            : "Could not load image details.");
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [disabled, onLoad]);

  const update = (key: keyof EditableMetadata, value: string) => {
    setSaved(false);
    setValues((current) => ({ ...current, [key]: value }));
  };

  const save = async () => {
    setSaving(true);
    setError("");
    setSaved(false);
    try {
      const savedImage = await onSave(values);
      setImage(savedImage);
      setValues(editableValues(savedImage));
      setSaved(true);
    } catch (cause) {
      setError(cause instanceof Error
        ? cause.message
        : "Could not save image metadata.");
    } finally {
      setSaving(false);
    }
  };

  return (
    <section className="image-properties" aria-label="Image properties">
      {disabled ? (
        <p className="helper-text">Import an image to view its properties.</p>
      ) : loading ? (
        <p role="status">Loading image properties…</p>
      ) : error && !image ? (
        <p className="metadata-error" role="alert">{error}</p>
      ) : image ? (
        <>
          <dl className="image-details-grid">
            <dt>File</dt><dd>{image.fileName}</dd>
            <dt>Dimensions</dt><dd>{image.width} × {image.height} px</dd>
            <dt>Imported format</dt><dd>{image.format}</dd>
            <dt>Color mode</dt>
            <dd>{image.colorMode}{image.hasAlpha ? " · transparency" : ""}</dd>
            <dt>Imported file size</dt>
            <dd>{formatFileSize(image.fileSize)}</dd>
          </dl>
          <h3 className="properties-metadata-heading">Metadata</h3>
          <div className="metadata-fields">
            <label className="metadata-field">
              <span>Title</span>
              <TextField.Root
                id="metadata-title"
                maxLength={200}
                value={values.title}
                disabled={saving}
                onChange={(event) => update("title", event.currentTarget.value)}
              />
            </label>
            <label className="metadata-field">
              <span>Author</span>
              <TextField.Root
                id="metadata-author"
                maxLength={200}
                value={values.author}
                disabled={saving}
                onChange={(event) => update("author", event.currentTarget.value)}
              />
            </label>
            <label className="metadata-field">
              <span>Description</span>
              <TextArea
                id="metadata-description"
                maxLength={2000}
                rows={3}
                value={values.description}
                disabled={saving}
                onChange={(event) =>
                  update("description", event.currentTarget.value)
                }
              />
            </label>
            <label className="metadata-field">
              <span>Copyright</span>
              <TextField.Root
                id="metadata-copyright"
                maxLength={200}
                value={values.copyright}
                disabled={saving}
                onChange={(event) =>
                  update("copyright", event.currentTarget.value)
                }
              />
            </label>
          </div>
          {error && <p className="metadata-error" role="alert">{error}</p>}
          {saved && <p className="metadata-saved" role="status">Metadata saved.</p>}
          <p className="helper-text">
            Saved metadata is embedded in PNG, JPEG, and SVG exports.
          </p>
          <Button
            type="button"
            variant="solid"
            disabled={saving || loading}
            onClick={() => void save()}
          >
            {saving ? "Saving…" : "Save metadata"}
          </Button>
        </>
      ) : (
        <p className="helper-text">Image properties are unavailable.</p>
      )}
    </section>
  );
}
