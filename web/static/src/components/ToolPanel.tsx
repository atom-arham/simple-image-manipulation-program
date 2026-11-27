import { useState, type ReactNode } from "react";
import { Button, Select, Slider, Tabs } from "@radix-ui/themes";
import {
  ColorWheelIcon,
  ChevronLeftIcon,
  ChevronRightIcon,
  InfoCircledIcon,
  MixerHorizontalIcon,
} from "@radix-ui/react-icons";
import { TransformPanel } from "./TransformPanel";
import type {
  AdjustmentName,
  AdjustmentValues,
  CropSelection,
  EditorStatus,
  FilterItem,
} from "../types";

type Props = {
  adjustments: AdjustmentValues;
  disabled: boolean;
  busy: boolean;
  expanded: boolean;
  dimensions: { width: number; height: number };
  status: EditorStatus;
  filters: FilterItem[];
  blurFilters: FilterItem[];
  grainFilters: FilterItem[];
  sharpenFilters: FilterItem[];
  previews: Record<string, string>;
  previewErrors: Record<string, string>;
  metadataPanel: ReactNode;
  cropActive: boolean;
  cropSelection: CropSelection | null;
  onCropToggle: () => void;
  onCropApply: () => void;
  onCropCancel: () => void;
  onExpandedChange: (expanded: boolean) => void;
  onUpdate: (name: AdjustmentName, value: number) => void;
  onApplyFilter: (name: string, strength?: number) => void;
  onPreviewFilter: (name: string, strength?: number) => void;
  onPreviewGeometry: (
    operation: string,
    parameters?: Record<string, number | string>,
  ) => void;
  onGeometry: (
    operation: string,
    parameters?: Record<string, number | string>,
  ) => void;
  onApply: () => void;
  onReset: () => void;
};

const tuningControls: {
  name: AdjustmentName;
  label: string;
  min: number;
  max: number;
}[] = [
  { name: "brightness", label: "Brightness", min: -100, max: 100 },
  { name: "contrast", label: "Contrast", min: 0, max: 200 },
  { name: "saturation", label: "Saturation", min: 0, max: 200 },
  { name: "ambiance", label: "Ambiance", min: 0, max: 100 },
  { name: "highlights", label: "Highlights", min: -100, max: 100 },
  { name: "shadows", label: "Shadows", min: -100, max: 100 },
  { name: "warmth", label: "Warmth", min: -100, max: 100 },
];

export function ToolPanel({
  adjustments,
  disabled,
  busy,
  expanded,
  dimensions,
  status,
  filters,
  blurFilters,
  grainFilters,
  sharpenFilters,
  previews,
  previewErrors,
  metadataPanel,
  cropActive,
  cropSelection,
  onCropToggle,
  onCropApply,
  onCropCancel,
  onExpandedChange,
  onUpdate,
  onApplyFilter,
  onPreviewFilter,
  onPreviewGeometry,
  onGeometry,
  onApply,
  onReset,
}: Props) {
  const [distortion, setDistortion] = useState(0);
  const [selectedBlur, setSelectedBlur] = useState(blurFilters[0]);
  const [blurStrength, setBlurStrength] = useState(7);
  const [selectedGrain, setSelectedGrain] = useState(grainFilters[0]);
  const [grainStrength, setGrainStrength] = useState(50);
  const [selectedSharpen, setSelectedSharpen] = useState(sharpenFilters[0]);
  const [sharpenStrength, setSharpenStrength] = useState(50);
  const [activeTab, setActiveTab] = useState("adjust");

  const handleTabChange = (nextTab: string) => {
    if (cropActive && nextTab !== "tools") onCropCancel();
    setActiveTab(nextTab);
  };

  const handleExpandedChange = (nextExpanded: boolean) => {
    if (!nextExpanded && cropActive) onCropCancel();
    onExpandedChange(nextExpanded);
  };

  const adjustmentsChanged = tuningControls.some(
    ({ name, min, max }) => {
      const neutral =
        name === "contrast" || name === "saturation" ? 100 : 0;
      return adjustments[name] !== neutral && adjustments[name] >= min && adjustments[name] <= max;
    },
  );

  return (
    <aside className={`side-panel ${expanded ? "" : "is-collapsed"}`}>
      <div className="side-panel-heading">
        {expanded && <h2>Editor</h2>}
        <Button
          type="button"
          variant="ghost"
          size="2"
          aria-label={expanded ? "Collapse editor panel" : "Expand editor panel"}
          onClick={() => handleExpandedChange(!expanded)}
        >
          {expanded ? (
            <ChevronRightIcon aria-hidden="true" />
          ) : (
            <ChevronLeftIcon aria-hidden="true" />
          )}
        </Button>
      </div>
      <div className="side-panel-content" hidden={!expanded}>
        <Tabs.Root
          value={activeTab}
          onValueChange={handleTabChange}
          className="editor-tabs"
        >
          <Tabs.List className="editor-tabs-list" aria-label="Editor sections">
            <Tabs.Trigger value="adjust" aria-label="Adjust" title="Adjust">
              <MixerHorizontalIcon aria-hidden="true" />
            </Tabs.Trigger>
            <Tabs.Trigger value="tools" aria-label="Tools" title="Tools">
              <WrenchIcon />
            </Tabs.Trigger>
            <Tabs.Trigger value="filters" aria-label="Filters" title="Filters">
              <ColorWheelIcon aria-hidden="true" />
            </Tabs.Trigger>
            <Tabs.Trigger
              value="properties"
              aria-label="Properties"
              title="Properties"
            >
              <InfoCircledIcon aria-hidden="true" />
            </Tabs.Trigger>
          </Tabs.List>
          <div className="editor-tab-scroll">
            <Tabs.Content value="properties" className="editor-tab-content">
              {metadataPanel}
            </Tabs.Content>
            <Tabs.Content value="tools" className="editor-tab-content">
              <TransformPanel
                dimensions={dimensions}
                disabled={disabled}
                busy={busy}
                cropActive={cropActive}
                cropSelection={cropSelection}
                onCropToggle={onCropToggle}
                onCropApply={onCropApply}
                onCropCancel={onCropCancel}
                onGeometry={onGeometry}
              />
            </Tabs.Content>
            <Tabs.Content value="adjust" className="editor-tab-content">
              <div className="tool-sections">
          <ToolAccordionSection value="tune" title="Tune">
            <div className="tuning-controls">
              {tuningControls.map((control) => (
                <label key={control.name} className="slider-control">
                  <span>{control.label} · {adjustments[control.name]}</span>
                  <Slider
                    aria-label={control.label}
                    min={control.min}
                    max={control.max}
                    step={1}
                    value={[adjustments[control.name]]}
                    disabled={disabled || busy}
                    onValueChange={([value]) => onUpdate(control.name, value)}
                  />
                </label>
              ))}
              <div className="adjustment-actions">
                <Button
                  type="button"
                  variant="soft"
                  size="2"
                  disabled={disabled || busy || !adjustmentsChanged}
                  onClick={onReset}
                >
                  Reset
                </Button>
                <Button
                  type="button"
                  variant="solid"
                  size="2"
                  disabled={disabled || busy || !adjustmentsChanged}
                  onClick={onApply}
                >
                  Apply tune
                </Button>
              </div>
            </div>
          </ToolAccordionSection>

          <ToolAccordionSection value="blur" title="Blur">
            <div className="operation-stack">
              <label className="select-field">
                <span>Blur type</span>
                <Select.Root
                  value={selectedBlur.name}
                  onValueChange={(name) => {
                    const selected = blurFilters.find((item) => item.name === name);
                    if (selected) {
                      setSelectedBlur(selected);
                      onPreviewFilter(selected.name, blurStrength);
                    }
                  }}
                  disabled={disabled || busy}
                >
                  <Select.Trigger aria-label="Blur type" />
                  <Select.Content position="popper" sideOffset={4}>
                    {blurFilters.map((item) => (
                      <Select.Item key={item.name} value={item.name}>
                        {item.label}
                      </Select.Item>
                    ))}
                  </Select.Content>
                </Select.Root>
              </label>
              <label className="slider-control">
                <span>Kernel size · {blurStrength}</span>
                <Slider
                  aria-label="Kernel size"
                  min={3}
                  max={21}
                  step={2}
                  value={[blurStrength]}
                  disabled={disabled || busy}
                  onValueChange={([value]) => {
                    setBlurStrength(value);
                    onPreviewFilter(selectedBlur.name, value);
                  }}
                />
              </label>
              <Button
                type="button"
                variant="outline"
                size="2"
                disabled={disabled || busy}
                onClick={() => onApplyFilter(selectedBlur.name, blurStrength)}
              >
                Apply blur
              </Button>
            </div>
          </ToolAccordionSection>

          <ToolAccordionSection value="distortion" title="Distortion">
            <div className="tuning-controls">
              <label className="slider-control">
                <span>Lens correction · {distortion}</span>
                <Slider
                  aria-label="Lens correction"
                  min={-100}
                  max={100}
                  value={[distortion]}
                  disabled={disabled || busy}
                  onValueChange={([value]) => {
                    setDistortion(value);
                    onPreviewGeometry("distortion", { strength: value });
                  }}
                />
              </label>
              <Button
                type="button"
                variant="outline"
                size="2"
                disabled={disabled || busy || distortion === 0}
                onClick={() =>
                  onGeometry("distortion", { strength: distortion })
                }
              >
                Apply lens correction
              </Button>
              <p className="helper-text">
                Approximate barrel or pincushion correction; best results may
                require adjusting the strength.
              </p>
            </div>
          </ToolAccordionSection>

          <ToolAccordionSection value="grain" title="Grain">
            <StrengthControls
              label="Grain"
              items={grainFilters}
              selected={selectedGrain}
              strength={grainStrength}
              disabled={disabled || busy}
              onSelect={(item) => {
                setSelectedGrain(item);
                onPreviewFilter(item.name, grainStrength);
              }}
              onStrengthChange={(value) => {
                setGrainStrength(value);
                onPreviewFilter(selectedGrain.name, value);
              }}
              onApply={() => onApplyFilter(selectedGrain.name, grainStrength)}
            />
          </ToolAccordionSection>

          <ToolAccordionSection value="sharpen" title="Sharpen">
            <StrengthControls
              label="Sharpen"
              items={sharpenFilters}
              selected={selectedSharpen}
              strength={sharpenStrength}
              disabled={disabled || busy}
              onSelect={(item) => {
                setSelectedSharpen(item);
                onPreviewFilter(item.name, sharpenStrength);
              }}
              onStrengthChange={(value) => {
                setSharpenStrength(value);
                onPreviewFilter(selectedSharpen.name, value);
              }}
              onApply={() => onApplyFilter(selectedSharpen.name, sharpenStrength)}
            />
          </ToolAccordionSection>

              </div>
            </Tabs.Content>
            <Tabs.Content value="filters" className="editor-tab-content">
              <div className="filter-grid">
                {filters.map((filter) => (
                  <Button
                    key={filter.name}
                    type="button"
                    variant="ghost"
                    size="2"
                    className="filter-card"
                    disabled={disabled || busy}
                    onClick={() => onApplyFilter(filter.name)}
                  >
                    {previews[filter.name] ? (
                      <img
                        src={previews[filter.name]}
                        alt=""
                        aria-hidden="true"
                      />
                    ) : (
                      <span
                        className="filter-swatch"
                        aria-hidden="true"
                        title={previewErrors[filter.name]}
                      >
                        {previewErrors[filter.name]
                          ? "Preview unavailable"
                          : "Generating preview…"}
                      </span>
                    )}
                    <span>{filter.label}</span>
                  </Button>
                ))}
              </div>
            </Tabs.Content>
          </div>
        <p
          className="status-message"
          role="status"
          aria-live="polite"
          data-error={status.isError}
        >
          {status.message}
        </p>
        </Tabs.Root>
      </div>
    </aside>
  );
}

function WrenchIcon() {
  return (
    <svg
      width="16"
      height="16"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.75"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d="M14.7 6.3a5 5 0 0 0 6.3 6.3l-8.5 8.5a2 2 0 0 1-2.8-2.8l8.5-8.5a5 5 0 0 0-6.3-6.3l-3.1 3.1-3.5-.9-.9-3.5 3.1-3.1a5 5 0 0 0-6.3 6.3" />
    </svg>
  );
}

function ToolAccordionSection({
  value,
  title,
  children,
}: {
  value: string;
  title: string;
  children: ReactNode;
}) {
  return (
    <section id={`adjust-${value}`} className="tool-menu-section">
      <h3 className="tool-menu-heading">{title}</h3>
      <div className="tool-menu-content">{children}</div>
    </section>
  );
}

function StrengthControls({
  label,
  items,
  selected,
  strength,
  disabled,
  onSelect,
  onStrengthChange,
  onApply,
}: {
  label: string;
  items: FilterItem[];
  selected: FilterItem;
  strength: number;
  disabled: boolean;
  onSelect: (item: FilterItem) => void;
  onStrengthChange: (value: number) => void;
  onApply: () => void;
}) {
  return (
    <div className="operation-stack">
      <label className="select-field">
        <span>{label} style</span>
        <Select.Root
          value={selected.name}
          onValueChange={(name) => {
            const item = items.find((option) => option.name === name);
            if (item) onSelect(item);
          }}
          disabled={disabled}
        >
          <Select.Trigger aria-label={`${label} style`} />
          <Select.Content position="popper" sideOffset={4}>
            {items.map((item) => (
              <Select.Item key={item.name} value={item.name}>
                {item.label}
              </Select.Item>
            ))}
          </Select.Content>
        </Select.Root>
      </label>
      <label className="slider-control">
        <span>Strength · {strength}%</span>
        <Slider
          aria-label={`${label} strength`}
          min={0}
          max={100}
          step={1}
          value={[strength]}
          disabled={disabled}
          onValueChange={([value]) => onStrengthChange(value)}
        />
      </label>
      <Button
        type="button"
        variant="outline"
        size="2"
        disabled={disabled || strength === 0}
        onClick={onApply}
      >
        Apply {label.toLowerCase()}
      </Button>
    </div>
  );
}
