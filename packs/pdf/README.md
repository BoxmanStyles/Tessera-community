# PDF Studio

Virga community package for offline PDF operations and extended tools through a local Stirling-PDF installation.

## Local tools

Import PDF, PNG and JPEG files. Preview PDF pages, reorder and extract ranges, split and merge documents, rotate or delete pages, insert blanks, add text or page numbers, watermark, edit basic metadata, convert images to PDF, render a page to PNG, or extract searchable text. Downloads are mediated by Virga. Files are loaded into the sandbox in memory.

## Stirling tools

The advanced tab exposes multipart operations from the public [Stirling API specification](https://api.stirling.com/v1/api-docs), matching endpoints under /api/v1. Install and start Stirling-PDF locally and enter its port (default 8080). Virga forwards requests to the local service. Available tools depend on the installed Stirling edition and version. Operations using external resources or nonlocal destinations are excluded. This package does not redistribute or embed the Stirling server.

Documentation: https://docs.stirlingpdf.com/Developers/API/
Upstream: https://github.com/Stirling-Tools/Stirling-PDF

## Agent integration

Virga can send jobs to the installed module with the onJob bridge. Query the list action to see loaded files and available operations. Local actions accept operation-specific parameters (page range, rotation, text, etc.). The stirling action accepts an endpoint from the catalog and fields plus loaded filenames or base64 files. Generated documents appear in the results area for user export.

The module does not execute commands, access the filesystem directly, or contact arbitrary services.

## Build

Bundle main.js as an ES module for a browser inside Virga, including PDF.js's worker as text. Dependencies are pdf-lib 1.17.1 (MIT) and pdfjs-dist 4.10.38 (Apache-2.0). Preserve their licenses and notices in the distribution. index.html links style.css and main.js. The host supplies window.virga, worker blob support and local request/export mediation.
