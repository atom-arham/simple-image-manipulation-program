import { useState } from "react";
import { Theme } from "@radix-ui/themes";
import { CanvasPanel } from "./components/CanvasPanel";
import { ImagePropertiesPanel } from "./components/ImagePropertiesPanel";
import { ToolPanel } from "./components/ToolPanel";
import { TopBar } from "./components/TopBar";
import {
  blurFilters,
  filters,
  grainFilters,
  sharpenFilters,
} from "./filters";
import { useEditor } from "./useEditor";
import type { CropSelection } from "./types";

export function App() {
  const editor = useEditor();
  const [panelExpanded, setPanelExpanded] = useState(true);
  const [darkTheme, setDarkTheme] = useState(false);
  const [cropActive, setCropActive] = useState(false);
  const [cropSelection, setCropSelection] = useState<CropSelection | null>(null);

  const importImage = async (file: File) => {
    setCropActive(false);
    setCropSelection(null);
    await editor.importImage(file);
  };

  const toggleCrop = () => {
    if (cropActive) {
      setCropActive(false);
      setCropSelection(null);
      return;
    }
    const side = Math.max(1, Math.floor(Math.min(
      editor.dimensions.width,
      editor.dimensions.height,
    ) * 0.8));
    setCropSelection({
      x: Math.floor((editor.dimensions.width - side) / 2),
      y: Math.floor((editor.dimensions.height - side) / 2),
      width: side,
      height: side,
    });
    setCropActive(true);
  };

  const applyCrop = async () => {
    if (!cropSelection) return;
    const applied = await editor.runGeometry("crop", {
      x: Math.round(cropSelection.x),
      y: Math.round(cropSelection.y),
      width: Math.round(cropSelection.width),
      height: Math.round(cropSelection.height),
    });
    if (applied) {
      setCropActive(false);
      setCropSelection(null);
    }
  };

  return (
    <Theme
      appearance={darkTheme ? "dark" : "light"}
      accentColor="indigo"
      grayColor="slate"
      radius="medium"
      className="app-root"
    >
      <TopBar
        disabled={!editor.sessionId || editor.busy}
        darkTheme={darkTheme}
        onImport={(file) => void importImage(file)}
        onExport={editor.exportImage}
        onUndo={() => void editor.runHistory("undo")}
        onRedo={() => void editor.runHistory("redo")}
        onTheme={() => {
          const next = !darkTheme;
          setDarkTheme(next);
        }}
      />
      <main className={`editor-layout ${panelExpanded ? "" : "panel-collapsed"}`}>
        <section className="work-area" aria-label="Image workspace">
          <CanvasPanel
            imageUrl={editor.imageUrl}
            dimensions={editor.dimensions}
            onImport={(file) => void importImage(file)}
            cropActive={cropActive}
            cropSelection={cropSelection}
            onCropSelectionChange={setCropSelection}
          />
        </section>
        <ToolPanel
          adjustments={editor.adjustments}
          disabled={!editor.sessionId}
          busy={editor.busy}
          expanded={panelExpanded}
          dimensions={editor.dimensions}
          status={editor.status}
          filters={filters}
          blurFilters={blurFilters}
          grainFilters={grainFilters}
          sharpenFilters={sharpenFilters}
          previews={editor.previewUrls}
          previewErrors={editor.previewErrors}
          metadataPanel={
            <ImagePropertiesPanel
              disabled={!editor.sessionId}
              onLoad={editor.loadMetadata}
              onSave={editor.saveMetadata}
            />
          }
          cropActive={cropActive}
          cropSelection={cropSelection}
          onCropToggle={toggleCrop}
          onCropApply={() => void applyCrop()}
          onCropCancel={() => {
            setCropActive(false);
            setCropSelection(null);
          }}
          onExpandedChange={setPanelExpanded}
          onUpdate={editor.updateAdjustment}
          onApplyFilter={(name, strength) => void editor.applyFilter(name, strength)}
          onPreviewFilter={editor.previewFilter}
          onPreviewGeometry={editor.previewGeometry}
          onGeometry={(operation, parameters) =>
            void editor.runGeometry(operation, parameters)
          }
          onApply={() => void editor.applyAdjustments()}
          onReset={() => void editor.resetAdjustments()}
        />
      </main>
    </Theme>
  );
}
