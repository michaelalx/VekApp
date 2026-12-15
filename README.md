# VekApp

A simple, mobile friendly expense recorder for project work.

## Run locally

Open `index.html` in a browser. For a local web server, run `python3 -m http.server 8000` from this folder and open `http://localhost:8000`.

## Recording expenses

1. Create a project or select an existing one.
2. Enter the description, category, date and cost in euros.
3. The client charge defaults to cost plus 15%. You can edit it or reset it to the default.
4. Save the expense. Recent entries can be edited or deleted.

## Storage

This first version saves projects and expenses in the browser's local storage. Data is specific to the browser and site address. Clearing browser data removes it. It does not yet sync to Google Sheets or between devices. The charge is recorded before VAT.

## Hosting

The app is static and can be served from the repository root using GitHub Pages. In the repository settings, choose Pages, deploy from a branch, select `main` and the root folder.
