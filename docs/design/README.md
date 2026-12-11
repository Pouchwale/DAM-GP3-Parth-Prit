# Design reference

Mockups made on the design canvas (PouchWale design system). They are static HTML: open any file in a browser to look at it, or read the markup for exact colours, sizes, spacing and copy. Build the real screens in React (web) and Expo (app) to match them.

Notes for reading the files:
- `./support.js`, `<x-dc>`, `{{ ... }}` holes and `href="X.dc.html"` links belong to the design tool. Ignore them; the links show the navigation between screens.
- `/_blob/...` images are the PouchWale logo (white version on pink/blue, pink version on yellow/white). Put the real logo PNGs in `docs/design/assets/` and use those.
- The mockups load fonts from Google Fonts. The real app must bundle Mada and Mulish locally (offline LAN).
- Grey boxes marked `data-picture-slot` stand for invoice images and crops.
- Sample data (Shikha Trading Co., invoice 940, GSTIN values) is example content, not seed data.

## Web dashboard (1280 px wide, must also work at 390 px)

| File | Screen |
| --- | --- |
| `screens/WebHome.html` | Home and search: search box, example chips, 4 stat cards, recent uploads table |
| `screens/WebUpload.html` | Upload: document type pills, drop zone, batch status table |
| `screens/WebReview.html` | Review: image left; red and yellow fields first with crop, value and confirm; green fields grid; mark complete |
| `screens/WebAdminStorage.html` | Superadmin storage: admin side menu, storage locations table, migration progress, health check |

Admin screens not drawn yet (Users, Models, Queue, Templates, Parties, Accuracy, Audit log, Backups, Downloads): use the same layout as `WebAdminStorage.html` (side menu + table + stamp cards).

## Android app (390 x 844)

| File | Screen |
| --- | --- |
| `screens/AppHome.html` | Home: search, Scan a document card, Upload PDFs or images card, counters, recent list, bottom nav |
| `screens/AppScanSetup.html` | Scan setup form: document type, company, department; Continue to camera or upload instead |
| `screens/AppCapture.html` | Scanner camera: edge-detection frame, flash and auto-capture toggles, single/batch/multi-page, shutter, done |
| `screens/AppBulkUpload.html` | Bulk upload: choose files, selected list with type badge and remove, offline note, upload button |
| `screens/AppReview.html` | Review fields: red and yellow cards with crop, input and OK; mark complete |
| `screens/AppDocument.html` | Document: image, total card, linked challan chip, field list |

Corner adjust and enhance steps come from the ML Kit document scanner's own screens (`react-native-document-scanner-plugin`), so they are not drawn here. Links in `AppCapture.html` to `AppCrop`/`AppEnhance` point at those native steps.

## Tokens

`pouchwale-tokens.json` holds colours, type scale, spacing, radius, shadows, borders and motion. Map them into `tailwind.config` (web) and a `theme.ts` (app). Core values:

- Colours: yellow `#F3E33F`, pink `#FE4587`, blue `#149EDA`, orange `#FF561D`, white `#FFFFFF`, ink `#111111`; shades for hover: yellow `#D9C92A`, pink `#D52A6C`, blue `#0E7BAB`, orange `#DB3E0B`
- Type: Mada 900 uppercase headings (line-height 0.92), Mulish 500-800 body
- Borders 2-3 px ink; shadows hard offset with no blur (4 px / 6 px ink, 6 px pink "pop"); radius 12 px cards and fields, pill for buttons and chips
- Contrast: body text only ink on white or yellow; white on pink/blue/orange only at 19 px bold or 24 px+
