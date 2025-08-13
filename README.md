# Open edX® Educators Working Group Roadmap

![Demo Screenshot](thumbnail.png)


A lightweight, client-side web app that visualizes selected items from the Open edX® roadmap as an interactive Gantt-style timeline. It fetches project and update data from a JSON endpoint (a Google Apps Script) and renders an accessible, responsive view for educators and course developers.

## Features
- Interactive Gantt timeline with month headers and smooth resizing
- Dual-handle time range slider with keyboard support and ARIA attributes
- Click a project row to reveal details: start/end dates, owners, and overall progress
- Recent updates panel with automatic URL linking and basic rich-text support
- Status-based color coding: Completed, In Progress, Planned
- No external framework dependencies (vanilla HTML/CSS/JS); responsive design

## How it works
- On load, the app fetches JSON from a configured endpoint and stores two arrays: `projects` and `updates`.
- A visible time window (controlled by the custom range slider) drives the Gantt rendering.
- Selecting a project filters the updates list and shows project metadata.

### Expected data shape (simplified)
```json
{
  "projects": [
    {
      "projectName": "Example Project",
      "projectStart": "2025-01-01",
      "expectedCompletion": "2025-06-30",
      "%Complete": 0.42,
      "phase": "In progress",
      "projectOwner(S)": "Owner A, Owner B"
    }
  ],
  "updates": [
    {
      "projectName": "Example Project",
      "date": "2025-03-10",
      "update": "Shipped beta; tracking issues at https://example.com/issues"
    }
  ]
}
```
Note: `projectName` and `update` may also be provided as simple rich-text objects with `text`/`url` or `runs` arrays; the renderer handles both plain strings and these lightweight objects.

## Configuration and customization
- Endpoint URL: set in `main.js` via the `ENDPOINT_URL` constant.
- Page title and copy: edit `index.html` (e.g., `#pageTitle`).
- Styling: adjust colors and spacing in `style.css` (e.g., status colors, typography, spacing).
- Legend/status colors: controlled by CSS classes `completed`, `in-progress`, and `planned`.

## Local usage
- Open `index.html` directly in a browser, or serve the folder with any static file server.
- If your browser restricts `file://` requests, run a simple static server (e.g., `python3 -m http.server`) in the project directory and visit the printed URL.

Open edX® is a registered trademark of Axim Collaborative. 
