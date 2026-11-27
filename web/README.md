# SIMP Web Editor

A lightweight browser editor with a Flask/OpenCV backend and a React, TypeScript, and Radix UI frontend.

## Run locally

1. Create a Python environment and install `requirements.txt`.
2. Run `npm install` and `npm run build` to type-check and bundle the React frontend and Carbon styles.
3. Run `python main.py` from this directory.
4. Open `http://127.0.0.1:5000`.

The browser sends images to the local Flask server for processing. The server keeps image sessions in memory, expires inactive sessions after one hour, and allows two active sessions at once. Images are limited to 20 MB and 20 megapixels; undo history is memory-bounded. This initial version is intended for local use and a single server process.

The React UI is split into components under `static/src/components`. The fixed top bar contains import, export, theme, undo, and redo controls. A floating, collapsible right panel has icon-only tabs ordered Adjust, Tools, Filters, and Properties. Adjust and Tools organize their controls into always-visible, bordered sections; Tools contains crop, rotate, mirror/flip, scaling, and resize. Properties shows image details and editable metadata, while Filters has its own tab. Grain and sharpening effects have selectable styles and adjustable strength. Navigating to an effect section does not preview or apply it; changing its controls previews the result, while Apply commits it. Concurrent Apply requests are guarded to prevent duplicate commits. Interactive effect previews are debounced and use images up to 720 pixels on the longest side; filter thumbnails are capped at 160 pixels. Drag on the image to draw, reposition, and resize the crop area's rule-of-thirds selection. The canvas zoom controls range from 25% to 500%. PNG preserves alpha; JPG export composites against the selected background color; SVG import is rasterized in the browser, and SVG export embeds the edited PNG.
