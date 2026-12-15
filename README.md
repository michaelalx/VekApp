# VekApp: Εξοδολόγια

A mobile friendly project expense recorder.

## Open the app

Open `index.html` in a browser or serve the folder with `python3 -m http.server 8000` and visit `http://localhost:8000`.

Enter the password to access the page. The password screen is a basic client-side gate. Anyone with access to the source can discover or bypass the password. Do not rely on it to protect sensitive information.

## CSV workflow

1. Load a CSV previously saved by VekApp, or start a new session.
2. Create or select a project and add expenses. The charge defaults to cost plus 15% and can be edited.
3. Choose **Choose folder** to select a local folder, then select an existing CSV or enter a filename. **Save to folder** asks before overwriting an existing file.
4. **Save As** selects a filename and location. When the browser supports writable file handles, **Save** writes changes to the opened or last saved file.

P&L changes update the current session automatically. Changes remain in memory until you save the CSV. Closing or refreshing the page can discard unsaved changes. Browsers without writable file picker support can only download a copy. To choose a folder or overwrite the same local CSV, open the app in a current desktop Chrome or Edge over HTTPS or localhost.

Loading a CSV replaces the current session after confirmation. The CSV uses UTF-8 and includes project and expense rows. Charge amounts are after VAT.

## Project P&L

Open the P&L page and select a project. The total charge defaults to the sum of expense charges and can be overridden. Expand a cost category to see individual expense titles and costs, and to edit or delete an expense.

Gross profit is the total charge less recorded costs. Enter the tax amount to deduct for net profit. P&L changes are included when you save the CSV. Older VekApp CSV files can still be loaded.

## Hosting

The app is static and can be served from the repository root using GitHub Pages. In repository settings, choose Pages, deploy from a branch, select `main` and the root folder.
