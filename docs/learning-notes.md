# Learning Notes

This PoC demonstrates an end-to-end integration between a Google Workspace form and Salesforce.

## Google Workspace

- Google Forms for structured external data collection.
- Google Sheets as a response store.
- Google Apps Script as an event-driven integration runtime.
- Installable spreadsheet form-submit triggers.
- Reading spreadsheet headers and row values.
- Accessing uploaded files from Google Drive.

## JavaScript and Apps Script

- Functions, objects, arrays, and conditional logic.
- Mapping external form fields to Salesforce API fields.
- Input validation and required-field checks.
- Regular expressions and parsing Drive file URLs/IDs.
- JSON serialization and parsing.
- `try/catch` error handling.
- HTTP requests with `UrlFetchApp`.
- Base64 encoding for file upload.
- Script Properties for configuration and secrets.

## Salesforce

- Custom objects and custom fields.
- Lookup relationship between Job Application and Candidate.
- Picklist values and unique external response identifiers.
- Salesforce REST API.
- OAuth 2.0 Client Credentials Flow.
- External Client App configuration.
- SOQL queries.
- Create and update operations.
- Salesforce Files and the `ContentVersion` object.
- Record linking through `FirstPublishLocationId`.
- Integration status and error tracking.

## Integration patterns

- Event-driven processing.
- External-to-Salesforce field mapping.
- Upsert-like matching using candidate email.
- Idempotency / duplicate prevention using a response identifier.
- File transfer between Google Drive and Salesforce.
- Separation of configuration from source code.
- Error visibility through integration status fields.

## Suggested next improvements

1. Add a stable response UUID rather than relying on a formatted timestamp.
2. Add retry handling with bounded attempts and backoff.
3. Add a reconciliation process for records left in Pending.
4. Add stronger idempotency around resume uploads.
5. Add structured, privacy-safe logging.
6. Add automated tests for header mapping, validation, duplicate handling, and error paths.
7. Consider asynchronous processing for larger files or higher submission volume.
8. Move to a managed integration platform if monitoring, governance, transformations, or scale requirements grow.
