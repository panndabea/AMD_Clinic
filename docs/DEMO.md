# Doctor Zhivago: a three-minute cardiology demo

Lukas Brenner and all ten source PDFs are fictional. The date is fixed to 11 December 2026, with a cardiology visit on 18 December at 09:30. The interface uses prepared source facts that mirror the gold-validated extraction pipeline (`python3 pipeline/run.py --eval` -> OVERALL PASS against `data/gold/patient_01.json`); the local models behind it run on this machine via `scripts/demo-up.sh`, and wiring the UI live to those endpoints is the next step.

1. **Home.** Choose “Prepare for my appointment.”
2. **Before your visit.** See the ECG flagged as 22 months old, against a 12-month checklist limit, and the missing heart ultrasound report. These are deterministic checks of the YAML recipe.
3. **Check a source.** Open the ECG report, expand a fact to read its source quote, and view the original PDF.
4. **Choose the records.** Six relevant records are selected, including the latest medication plan and the 2009 allergy passport. Open “Other records” to see older history, the unselected psychotherapy note, and the unrelated dermatology report. The patient can change every selection.
5. **Create the folder.** Review the one-page brief. It uses bisoprolol 5 mg from the September plan, rather than 2.5 mg from the older plan. Every fact has a source.
6. **Save the folder.** Download the ZIP containing a one-page brief, source notes, and the six original PDFs. The private “Not shared” list is kept out of the export. Nothing is sent to a doctor.
7. **Optional missing-piece demonstration.** Return home, add the sample heart ultrasound report and check that its missing warning disappears. The old ECG warning remains. The added sample has no clinical findings and is not part of the original ten documents.
8. **Optional transcription.** Use “Transcribe consultation” in the navigation. Confirm agreement, start, pause/resume, finish, review the simulated conversation with Dr. Wolff and save it under Heart health.

For another demonstration, open Lukas's profile and choose “Start the demo again.” Browser and desktop copies use separate local storage.

## Browser test harness (for AI-assisted QA)

Headless Chrome 159 (chrome-headless-shell, user-space in ~/.local/browsers/)
runs with CDP on port 9222; the pi `chrome-devtools` MCP server attaches via
`--browserUrl http://127.0.0.1:9222`. Launch:

    ~/.local/browsers/chrome-headless-shell/linux-*/chrome-headless-shell-linux64/chrome-headless-shell \
      --headless --no-sandbox --disable-gpu --remote-debugging-port=9222 \
      --user-data-dir=/tmp/chrome-demo-profile about:blank &

Requires the `--no-sandbox` flag (unprivileged user namespaces are
AppArmor-restricted on this image). pi needs `/reload` after mcp.json changes.

## Visible browser for the live demo

Full Chrome (Google Chrome for Testing 159, user-space in ~/.local/browsers/)
runs NON-headless, maximized, with CDP on port 9222 so the pi `chrome-devtools`
MCP server can drive the same window the audience sees:

    CHROME=$(find ~/.local/browsers/chrome -maxdepth 5 -name chrome -type f | head -1)
    "$CHROME" --no-sandbox --disable-gpu --remote-debugging-port=9222 \
      --user-data-dir=/tmp/chrome-demo-profile --start-maximized \
      http://localhost:5173 &

Everything else identical to the headless harness above.
