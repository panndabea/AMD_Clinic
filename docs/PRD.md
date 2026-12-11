# Doctor Zhivago — Product Requirements Document

**Version:** 0.1 · Hackathon Prototype  
**Platform:** Local desktop application  
**Target audience:** Older adults, particularly patients aged 65+  
**Prototype type:** High-fidelity, clickable UI prototype  
**Language:** English

---

## 1. Product Vision

**Your health. Your history. Your hardware.**

Doctor Zhivago is a private, AI-powered personal health archive that transforms medical conversations and scattered documents into an organized, understandable medical history.

Patients can revisit previous consultations, find relevant medical documents, identify missing records and prepare for their next doctor's appointment.

The AI is designed to run locally on AMD hardware, keeping sensitive medical information away from external AI services.

## 2. Problem Statement

Patients often receive medical information through multiple disconnected channels: doctor consultations, printed letters, emails, laboratory reports and prescriptions.

For older patients in particular, remembering, organizing and retrieving this information can become overwhelming.

When visiting a new doctor, patients may struggle to explain their medical history or provide the relevant documents.

Doctor Zhivago brings this information together in one accessible place.

## 3. Design Philosophy

**Powerful technology. Remarkably simple experience.**

The application should feel like a beautifully designed personal health folder rather than medical software or an AI chatbot.

### Visual direction

- Premium, warm and reassuring.
- Scandinavian minimalism meets modern healthcare.
- Generous whitespace and strong visual hierarchy.
- Large, readable typography.
- Subtle, purposeful animations.
- Flat surfaces with restrained shadows.
- No futuristic AI graphics, gradients, glowing effects or excessive cards.

### Design system

| Element | Specification |
|---|---|
| Background | Warm ivory `#F7F7F2` |
| Primary | Deep forest green `#294C38` |
| Secondary | Soft sage `#DDE7DA` |
| Text | Dark charcoal `#243129` |
| Surface | White `#FFFFFF` |
| Attention | Dark ochre `#92692E` |
| Typography | Inter or Atkinson Hyperlegible |
| Headings | 32–40 px |
| Body text | 18–20 px |
| Buttons | Minimum 56 px height |
| Border radius | 8–12 px |
| Icons | Simple Lucide icons with text labels |

### Accessibility principles

- High text and interface contrast.
- Clear keyboard navigation and visible focus indicators.
- No icon-only primary actions.
- No hidden navigation.
- No technical terminology in the patient experience.
- No unnecessary decisions or confirmation screens.
- Never communicate important information through color alone.
- Every screen must have one obvious primary action.

## 4. Core User Journey

**Open → Transcribe → Review → Organize → Share**

A patient opens Doctor Zhivago alongside an existing video consultation, starts transcription with everyone's agreement, reviews the generated information and saves it to their personal medical history.

Doctor Zhivago automatically connects the conversation with existing documents and identifies referenced records that are not yet available.

Later, the patient can prepare a package of relevant documents for another doctor.

## 5. Screens and Interactions

### Screen 01 — Home

**Purpose:** Immediately communicate what the application does.

Header:

*Good morning, Margaret.*

*How can we help you today?*

Three large, clearly differentiated actions:

**Transcribe a consultation**  
Keep a written record of your doctor's appointment.

**My health records**  
Find your consultations and medical documents.

**Add a document**  
Add a doctor's letter, test result or other medical document.

Below these actions, display one contextual reminder when relevant:

*Your previous MRI report is still missing.*

Footer:

*Private by design. Powered by AMD.*

### Screen 02 — Start Transcription

**Purpose:** Explain the process and obtain confirmation before transcription.

Heading:

*Let's keep a written record of your consultation.*

Supporting text:

*Doctor Zhivago turns your conversation into text so you can read it again later.*

Explain the intended behavior:

- Audio is processed locally.
- No audio or video recording is retained.
- The written transcript can be saved to your health records.

Confirmation:

*Everyone involved has agreed to the transcription.*

Primary button:

**Start transcription**

Secondary action:

**Go back**

The primary action becomes available after confirmation.

### Screen 03 — Transcription in Progress

**Purpose:** Allow patients to concentrate on their doctor.

Display:

- Large, softly animated audio waveform.
- Clear status: *Your conversation is being transcribed.*
- Elapsed time.
- Visible local processing indicator.

Primary button:

**Finish transcription**

Secondary action:

**Pause**

No distracting real-time transcript is required.

The transcription view should also work as a compact window alongside an existing video consultation.

### Screen 04 — Organizing Your Consultation

**Purpose:** Create the signature visual moment of Doctor Zhivago.

After transcription finishes, show a short, elegant animation illustrating how the conversation becomes structured information.

Processing stages:

- Preparing your transcript
- Identifying important information
- Connecting related documents
- Organizing your health records

The animation should visually transform lines of conversation into neatly arranged documents and a health folder.

Avoid artificial loading delays in the functional product.

### Screen 05 — Consultation Review

Heading:

*Your consultation is ready.*

Show the date and doctor's name.

Present three clearly separated sections:

**What you discussed**

A short, easy-to-read summary of the consultation.

**What your doctor recommended**

Information extracted from the doctor's actual statements.

**Documents mentioned**

A list of documents referenced during the conversation, including those not found in the patient's archive.

Allow the patient to open and review the complete transcript.

Primary button:

**Save to my health records**

Secondary action:

**Read full transcript**

Clearly identify generated summaries as AI-generated drafts that can be corrected.

### Screen 06 — My Health Records

**Purpose:** Make medical information accessible without requiring manual organization.

Display large, clearly labeled folders representing health topics:

- Back pain
- Blood pressure
- Regular health checks

Each folder displays the number of consultations and documents it contains.

If a referenced document is missing, display a subtle but clearly labeled reminder.

Primary interaction:

Clicking a folder opens its contents.

Secondary action:

**Add a document**

### Screen 07 — Health Topic

Example:

*Back pain*

Display a chronological timeline of consultations, examinations and documents.

Each entry includes:

- Date
- Document or consultation title
- Document type
- Availability status

Example:

**December 11 — Consultation with Dr. Weber**  
Consultation summary and transcript available.

**December 3 — Laboratory results**  
Document available.

**November 12 — MRI examination**  
Report mentioned, but not found in your records.

Missing documents appear as outlined placeholders within the timeline.

Patients can open documents, review transcripts and correct automatic categorization.

Primary button:

**Prepare for my next appointment**

### Screen 08 — Add a Document

**Purpose:** Make importing medical paperwork effortless.

Heading:

*Add a document to your health records.*

Offer two simple options:

- Choose a file
- Drag and drop a document

Supported prototype examples:

- PDF reports
- Scanned doctor's letters
- Laboratory results
- Prescription documents

After upload, Doctor Zhivago suggests:

- Document title
- Date
- Related health topic

Primary button:

**Add to my records**

The patient can correct the suggested information.

### Screen 09 — Prepare for an Appointment

**Purpose:** Deliver the central patient benefit.

Heading:

*Let's prepare for your next doctor's appointment.*

Ask the patient to select a health topic or describe the upcoming appointment in their own words.

Doctor Zhivago suggests relevant existing documents and consultation summaries.

Example:

*For your upcoming orthopedic appointment:*

- Previous consultation summary
- Orthopedic referral
- Previous examination results

Clearly display referenced but unavailable documents separately.

Patients can select or deselect every document.

Primary button:

**Create my appointment folder**

### Screen 10 — Ready to Share

Heading:

*You're ready for your next appointment.*

Show a neatly organized package containing the selected information.

Primary button:

**Save appointment folder**

Secondary action:

**Review selected documents**

Supporting message:

*You decide what to share and with whom.*

No information is automatically sent to another doctor.

## 6. Signature Wow Moments

### Wow Moment 01 — From Conversation to Folder

An unstructured medical conversation visually transforms into an organized health record.

The patient does not have to create folders, name files or manually organize information.

### Wow Moment 02 — The Missing Piece

A document mentioned during a consultation appears as an outlined placeholder in the patient's medical timeline.

When the patient adds the corresponding document, the placeholder transforms into a completed record.

### Wow Moment 03 — A Doctor's Appointment in One Click

Scattered documents and consultation summaries come together into one clean, portable appointment folder.

These animations should feel calm, deliberate and satisfying rather than flashy.

## 7. Prototype Requirements

The click dummy must demonstrate the complete journey using fictional patient data.

The following interactions must work:

- Navigate between all relevant screens.
- Confirm transcription consent.
- Start, pause and finish a simulated transcription.
- Review a sample transcript and summary.
- Save a consultation to a health topic.
- Open health folders and individual records.
- Simulate uploading a missing document.
- Show the updated health timeline.
- Select documents for an appointment.
- Display the completed appointment package.
- Return to the home screen.

Use consistent sample data throughout the journey.

All primary buttons should lead to meaningful next states. Avoid dead ends and nonfunctional navigation.

## 8. Out of Scope

The click dummy does not require:

- A functioning video calling system.
- Real patient data.
- Real-time AI inference.
- Actual audio capture.
- User registration.
- Cloud synchronization.
- Hospital software integrations.
- Medical diagnosis or treatment recommendations.
- Automatic document transmission.
- Production-ready security infrastructure.

Local processing, transcription, document analysis and export may be simulated for the click dummy and must be clearly identified as simulated in the demonstration.

## 9. Technical Direction

Recommended prototype stack:

- React
- TypeScript
- Vite
- Tailwind CSS
- shadcn/ui
- Lucide Icons
- Motion for subtle transitions
- Electron for launching the prototype through a desktop icon

The future functional application will use local AMD-powered AI for transcription, document analysis and information organization.

The secure transfer of consultation information between the doctor's device and the patient's personal archive remains a separate implementation requirement.

## 10. Success Criteria

An older patient should be able to:

- Understand the application's purpose immediately.
- Start a transcription without assistance.
- Find a previous consultation.
- Recognize which referenced document is missing.
- Add a document without manually organizing it.
- Prepare relevant records for another doctor.

The prototype should demonstrate these capabilities through a short, coherent journey with minimal instructions.

## 11. Product Positioning

Doctor Zhivago is not another medical chatbot, meeting recorder or digital filing cabinet.

It is a personal health archive that organizes itself, connects medical information and helps patients take their medical history wherever they need it.

**Your health history should travel with you.**