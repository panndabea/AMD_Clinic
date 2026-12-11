> Archived notes for the original Margaret prototype. Superseded by the Lukas knowledge-base integration; see the current README and docs/DEMO.md.

# Doctor Zhivago

**Your health. Your history. Your hardware.**

A local, English-language desktop prototype of a private personal health archive. Built from the [Doctor Zhivago PRD](docs/PRD.md) for a fictional patient, Margaret Bennett.

## Run

Requires Node.js 22.12+ (tested with Node.js 24) and npm.

```sh
npm ci
npm run dev
```

Open **http://127.0.0.1:5173**. The server binds to the local device only.

For a native desktop window:

```sh
npm run desktop
```

Stop the web development server first: both commands use port 5173. To open the compiled app, run `npm run build` followed by `npm run desktop:preview`.

On macOS, `npm run package:mac` creates **release/Doctor Zhivago.app**, which opens directly from Finder without a development server. The first desktop run or package build downloads Electron if its runtime is not installed yet.

## What works

- All ten PRD screens, with keyboard navigation, focus indicators, responsive layouts and reduced-motion support.
- Consent, simulated transcription, pause/resume, elapsed time and the conversation-to-folder animation.
- Full sample transcript, editable summary and recommendations, and saving the consultation to its health topic.
- Searchable health topics, chronological records, document previews and corrected categorization.
- A missing MRI placeholder that becomes an available record when the sample or an actual file is added.
- File selection and drag and drop for PDFs, images and text, with editable document details.
- Topic-based appointment suggestions, individual document selection, a package preview and a real ZIP download.
- PDF overview and fictional PDF records in the ZIP; imported files are included with their original bytes.
- Local persistence across reloads. **Margaret's profile → Start the demo again** restores the fictional timeline.

## Demo boundaries

Transcription, AI summaries, document analysis, categorization suggestions and AMD inference are **simulated**. The app does not access the microphone or camera, call an AI service, send records, or provide diagnoses. All built-in patient records are fictional, and the demonstration date is fixed to 11 December 2026 for a consistent story.

Record metadata is stored in localStorage. Imported files are stored in IndexedDB. Browser and Electron have separate stores. This is a prototype, with no encryption at rest, account system, synchronization or production security guarantees. Use fictional documents when demonstrating it. All fonts and assets are served locally.

## Check

```sh
npm test
npm run build
npx playwright install chromium
# With npm run dev running in another terminal:
npx playwright test
```

Unit tests cover saving corrections, completing the missing report, changing topics and excluding unavailable/unselected records. Browser tests cover the full journey, persistence, original-file export, WCAG checks, keyboard focus and a narrow window. Screenshots, test traces and example downloads are saved in the ignored `artifacts/` directory.

Stack: React, TypeScript, Vite, Lucide, local Inter font, Electron, jsPDF and JSZip. Export code is loaded only when downloading a folder.

See [the three-minute demo](docs/DEMO.md) for a presentation walkthrough.
