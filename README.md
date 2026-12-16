# Paperstack

Open `index.html` and add one or more PDFs. Arrange the files, then choose **Review pages**. Pages are numbered continuously in file order.

All pages start checked. Click a thumbnail to toggle it, or choose **Clear all** and click only the pages you want. You can also enter numbers and ranges such as `1, 5, 7-10`. Duplicate numbers count once. Output follows document order. Going back to files resets page selection.

Edit the filename and click **Download PDF**. Use a current version of Chrome or Edge for page previews.

The app works offline. No server or installation is required. The browser's available memory limits batch size. Unlock encrypted PDFs before adding them. Check forms and bookmarks after merging, as document-level features may be lost.

## GitHub Pages

Upload the extracted contents with `index.html` at the repository root. In **Settings → Pages**, select **Deploy from a branch**, choose your main branch and **/(root)**, then save.

## Development

Edit `src/template.html`, `src/style.css`, and `src/app.js`. With Node.js and npm installed, run:

```sh
npm ci
npm run build
```

Commit the regenerated `index.html` along with your changes. The build embeds pdf-lib 1.17.1 and its MIT license, plus PDF.js and its Apache 2.0 license in the standalone page.
