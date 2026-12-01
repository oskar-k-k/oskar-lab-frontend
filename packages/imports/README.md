# Shared file imports

`@oskar-lab/imports` is independent of TravelTime, React, authentication and the backend.
An import has three explicit layers:

1. `ImportFormat<Document>` defines extensions, media types, a content signature and a decoder (PDF, or a future CSV/JSON decoder).
2. `defineTemplate<Document, DTO>` binds a provider, document kind, version, exact recognizer and parser to that format.
3. `createImporter<DTO>` decodes each candidate format once, requires exactly one matching template and returns `{ template, data }`.

Register additional masks by adding them to the registry passed to `createImporter`.
Multiple kinds for a provider get distinct IDs and DTO discriminants, for example
`booking.com/hotel/offline-de/v1` versus a future flight confirmation mask. New formats
can supply other document models; the registry is not tied to PDF text. The registry
tests include an independent CSV decoder to demonstrate the extension boundary;
there is no production CSV import until a real format and mask have been specified.

Recognizers must use sufficient document-specific markers. Parsers must validate
mandatory fields and reject changed or ambiguous layouts, not choose the closest
match. Missing values are represented explicitly. Recognition identifies a supported
layout, not the authenticity of a document or the validity of a reservation.

## Initial provider

The German and English Booking.com offline hotel PDF masks uses exact labels and bounded page
columns. It extracts accommodation name/address, reservation number, separate
check-in/check-out date components and time windows, and night count. Date years
may be absent; the mask never derives them from cancellation deadlines or today's
date. Timezone stays null. No phone, guest names, email, PIN, payment information,
or document links enter the DTO. Flight confirmations, scans, other language confirmations,
rotated pages and unrecognized variants are intentionally unsupported.

TravelTime separately maps this DTO to a draft after the user supplies missing years
and a timezone. Dates must match the documented night count. Check-in `from` and
check-out `until` become `NOT_BEFORE` / `NOT_AFTER`, never actual arrival/departure
times. The full source time windows remain visible in the import review and are
retained in the draft notes when both bounds are present. Saving uses
the existing authenticated booking API; no provider credentials or bypass are added.

## Browser adapter and limits

Import `@oskar-lab/imports/browser` lazily from client code. `importBookingFile` uses
PDF.js 6 (Apache-2.0) in a caller-owned, same-origin worker bundled with the app.
Only text is read. It does not render the PDF, follow document links, run embedded
actions, perform OCR or call a third-party API. Limits: 5 MiB, 10 pages, 50,000 text
items, 200,000 characters and 15 seconds of decoding. Workers are terminated on
completion, cancellation and timeout. Do not log document data or persist it in
browser storage. File bytes are not uploaded by the importer. Applications are
responsible for their own authentication and user confirmation before persisting DTOs.

## Tests

`npm run check` includes synthetic layout, registry and TravelTime mapping tests.
Private source PDFs and extracted text must never be committed. To check a local
sample geometry fixture without logging its data, set `IMPORT_SAMPLE_GEOMETRY`
to a private file containing the normalized `PdfDocument` and run the mask tests.
