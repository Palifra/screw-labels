# Measure a part from a photo

Status: approved by the owner on 24 December 2026.

## Why

Someone in a workshop holds a screw and does not know what it is. Today the program has “Lay on 1:1”: put the part on the screen and compare it with bars. That works for short parts on a large screen, but not for an M8×80 on a phone. With this feature they put the part on a printed sheet, take a photo with the phone, and the program says what it measured and which parts of the catalogue fit. One tap chooses one of them, and the label is ready to print.

## Goals

- From one photo of one part on the sheet: the thread diameter, the length and the head, measured well enough to tell neighbouring sizes apart: M5 from M6, M8 from M10, 40 from 45 mm.
- A short list of candidates from the catalogue, best first, each with the numbers that were compared. Choosing one sets the selection, as a search result does.
- Works on a phone and on a computer, in all four languages, without the internet. The photo never leaves the device: not to the program's server, not anywhere.
- The normal page stays as fast as it is. The image library is loaded only when someone measures.

## Non-goals

- Thread pitch, material, strength class and drive type. The user chooses them, as today.
- A live camera view. The phone's own camera app is used.
- Recognising a part without the sheet, or with a cloud service or a trained model.
- Several parts in one photo.

## Anti-goals

These would make it a failure even if it works:

- A confident wrong answer. The measured numbers are always shown, the list is never cut to one when two are close, and nothing is printed without the user choosing.
- The photo being sent somewhere.
- A slower start of the page, or a larger download for people who never measure.

## Decisions taken with the owner

- **Library: OpenCV**, as `@techstark/opencv-js` (OpenCV 5.0, Apache 2.0, one 13 MB file with WebAssembly inside). It has ArUco markers, homography, perspective warp, thresholds and contours, and it also runs in Node.js, so the measuring can be tested in Vitest. The owner chose it over writing the image code by hand.
- **The sheet is A4, printed on an ordinary printer.** Not a Zebra label, which is too small for long screws. A small mat on a 50×50 label may come later with the same code.
- **First step: elongated parts** (screws, bolts, rods, pins, plugs, anchors) **and flat round parts** (nuts, washers). Head type and drive from a second photo are a later step, only if the first one works well on real photos.

## Calls made by the designer

These came up in the review and were settled without the owner; they can be changed.

- **Which types.** Measured: every type with a length, hex and flange nuts, and the round washers (DIN 125, 9021, 440, 127, 6798). Left out, because their outline from above says too little: cap nuts (DIN 1587, no hole), wing nuts (DIN 315), square nuts (DIN 557), circlips, split pins, and the eye and rope group. For them the dialog says that the part cannot be measured from a photo and points to “Lay on 1:1”.
- **Equal outlines are one place in the list.** A set screw, a pin, a spring pin and a wall plug of 8×40 look the same from above, and so do DIN 934, 985 and 6334 nuts. Such candidates are shown together as one entry with their names (“the same outline: …”), and the list holds at most five entries, not five types. The test passes when the right type is in the first or second entry.
- **Flat or elongated is decided by the hole**, not by the ratio of the sides: an outline with a through hole is a nut or a washer, every other one is elongated. A short M8×10 is wider than long and still a screw.
- **Long parts.** The field fits Letter as well as A4, so it is about 175×235 mm; on its diagonal a part of about 280 mm fits, and the dialog says so. A part that crosses the edge of the field is still measured for its diameter: the candidates are then rods and screws of that diameter, and the user chooses the length.

## The sheet

- One page, A4 portrait, generated as a PDF by a script at build time and served by the program (`/measure-sheet.pdf`). PDF, because browsers print a PDF at actual size by default, and an HTML page often at “fit to page”.
- Six ArUco markers, dictionary 4×4_50, ids 0 to 5: four in the corners and two in the middle of the long sides, each 18 mm with a white margin. They frame the field. The whole layout must fit the printable area of US Letter too (216×279 mm, about 6 mm margins) when printed at 100 %.
- A ruler line of exactly 100 mm with the text “100 mm”, to check the print. No other words, so that one sheet serves every language: the steps are explained on the screen. The PDF uses only lines, filled rectangles and digits in a base font, so the script needs no PDF library.
- The field is about 175×235 mm, so that markers, margins and the ruler fit on US Letter as well as on A4.
- A thin outline in the field shows where to put the part, with the minimum distance from the markers.

The positions of the marker corners in millimetres are one table in the code, used by both the PDF script and the measuring.

**Print check.** The dialog asks once: “Is the line on the sheet 100 mm long?” If the user enters another length (for example 97), the measurements are corrected by that factor, which is saved on the device (localStorage), like the screen calibration of “Lay on 1:1”.

## How the user does it

1. The button “Measure from photo” next to Search opens a dialog. The first time it shows the three steps: print the sheet (link to the PDF), check the 100 mm line, put the part on the field and take the photo from above, without flash, with the whole sheet in the picture.
2. “Take photo” opens the camera on a phone (`<input type="file" accept="image/*" capture="environment">`, which works on `http://` addresses where the camera API does not). On a computer the same button chooses a file; a file can also be dropped on the dialog.
3. While it works: a progress text. The first time, loading OpenCV takes a few seconds.
4. Result: the straightened photo of the field with the outline of the part and the measured sizes drawn on it, the numbers as text (for example “Ø 7.9 mm · length 40.3 mm · head Ø 13.1 × 7.9 mm”), and the candidates.
5. A tap on a candidate sets the selection, closes the dialog and shows the normal screen with that part, ready to print. A length that is not in the catalogue becomes an own length.
6. When it fails, the message says what to change: which markers are missing, “more than one part”, “too dark”, “no part found” or “this part cannot be measured from a photo”. The user can take another photo at once.

## Measuring

The vision part lives in `src/measure/` (OpenCV, used in a Web Worker in the page and directly in the tests). The comparison with the catalogue is pure and lives in `src/core/identify.ts`, without OpenCV, so it is tested like the rest of the core.

1. **Size:** the photo is scaled to at most 3000 px on its long side.
2. **Markers:** `ArucoDetector` with the 4×4_50 dictionary. At least three of the six markers must be found; their corners give the homography (`findHomography`, RANSAC) from the photo to the sheet in millimetres.
3. **Straighten:** `warpPerspective` of the field to 10 px per mm (about 1700×2500 px).
4. **Separate the part from the paper:** grey, light blur, threshold that handles uneven light (adaptive or Otsu on a background estimate, the builder chooses by testing), small holes closed. The largest dark region inside the field is the part. A second region of similar size fails with “more than one part”. A region that crosses the field border is measured for its diameter only, see “Long parts”.
5. **Elongated or flat:** an outline with a through hole (a light region inside it, larger than the noise) is flat, every other one is elongated.
6. **Elongated:** turn the outline so that its axis is horizontal and read its width at every 0.1 mm along it. The head is the end where the width is clearly larger than in the middle (more than 1.25 times). Measured: thread diameter (the high percentile of the width along the shank, because the outline is the crest of the thread), total length, head diameter and head height, and whether the head narrows towards the shank (countersunk). No head: rod, set screw, pin, plug.
7. **Flat:** outer outline and the hole inside it. Measured: across flats or the outer diameter (minimum and maximum width of the outer outline over all directions), whether it is hexagonal (`approxPolyDP`), and the hole diameter.
8. **Scale:** all sizes are multiplied by the print check factor.

A part is not flat: its top edge is closer to the camera than the paper, which makes it look a little larger. At the advised distance (about 30 cm) this is about 1 % for an M8. The builder may correct it with the measured height when the tests with real photos show that it matters.

## Candidates

`identify(measured, catalogue)` returns at most five selections, each with a score and the compared numbers.

- For an elongated part, every type and size with a length is compared: thread diameter against `d`, head diameter and height against the table, and the length, measured with or without the head as the type defines it (countersunk heads count in the length, others do not). For a type without a head only the diameter and the length.
- For a flat part: nuts by across flats and the hole (the hole of a nut is near the minor diameter, about 0.85 d), washers by the outer and inner diameter.
- A difference is weighed by how far apart the neighbouring sizes of that type are, so that 0.4 mm decides between M5 and M6 but less between M20 and M22.
- The length goes to the nearest length in the catalogue when it is within 1.5 mm; otherwise it becomes an own length, rounded to 0.5 mm.
- Of types that are one button in the list (DIN 933 and 931, the variants), the measured thread length decides if it can; otherwise both are shown.

## Errors and messages

New texts in all four language files. Kinds: markers missing (with how many were found), more than one part, no part, too dark or blurred, a part that cannot be measured, library failed to load. A part crossing the field edge is not an error, but the result says that only the diameter was measured. A failure never leaves the dialog in a state where another photo cannot be taken.

## Tests

- **Core (`identify`):** for every measured type and size of the catalogue, its own table values, slightly disturbed, give that type and size in the first or second entry.
- **Vision, synthetic:** a script draws the sheet with OpenCV, puts a part outline built from the catalogue sizes on it, and warps it with random perspective, rotation, blur, noise and uneven light. The pipeline must measure the diameter within ±0.3 mm and the length within ±1 mm. Also every failure kind.
- **Page (Playwright):** choosing a synthetic photo file shows the measured numbers and candidates, and a tap sets the selection. OpenCV is loaded only after the button is pressed.
- **Also needed, found in the review:** the page's security policy must allow WebAssembly (`'wasm-unsafe-eval'`), and the server must send `.wasm` and `.pdf` with their types.
- **Real photos:** the owner takes about ten photos of known parts on the sheet, in the workshop, and agreed that they are published in the repository. Before they are committed, location, camera and other metadata are removed from them. They become fixtures with the expected result and run in CI.
- **When it is good enough to release** (designer's call): on the real photos, the right part is in the first or second entry in at least 9 of 10, and the diameter is within ±0.3 mm in all of them. Until then the button is not in a release.

## Left to the builder

- The exact threshold method and its parameters, chosen by tests.
- The layout of the dialog, following the style of the existing dialogs.
- How the Web Worker and the OpenCV file are bundled by Vite, as long as the file is loaded only when measuring and cached.
- Whether the PDF script is part of `npm run build` or a separate step whose output is committed.

## Approaches considered

- **Own code without a library:** smallest and fully under control, but more work at the start and simpler markers. Not chosen: the owner prefers the proven library.
- **OpenCV.js:** chosen. Its size is acceptable because it is loaded only for measuring.
- **js-aruco2 for the markers and own code for the rest:** small, but the library is no longer maintained.
- **A trained model or a cloud service:** no data set of screws exists, and it would send photos away.
