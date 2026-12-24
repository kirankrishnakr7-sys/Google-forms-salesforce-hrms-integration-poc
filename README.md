# Google Forms → Salesforce HRMS Integration PoC

A proof of concept that captures job applications through Google Forms, reads the linked Google Sheets response row with Google Apps Script, creates or updates Candidate records in Salesforce, creates a Job Application record, and uploads the applicant's resume to Salesforce Files.

## Architecture

`Google Form → Google Sheets → Apps Script installable form-submit trigger → Salesforce REST API`

The integration uses OAuth 2.0 Client Credentials Flow through a Salesforce External Client App. Salesforce access tokens are requested by the script; credentials are stored in Apps Script Script Properties, not in source code.

## Features

- Reads submitted form data from the spreadsheet event.
- Maps sheet columns by header text rather than relying only on fixed column positions.
- Finds an existing Candidate by email and updates it, or creates a new Candidate.
- Prevents duplicate Job Application creation using the Google Form response identifier.
- Creates a Job Application linked to the Candidate.
- Uploads the resume to Salesforce Files using `ContentVersion` and links it to the Candidate.
- Tracks integration progress using `Pending`, `Success`, and `Failed`.
- Stores error details on the Job Application when processing fails after the application record exists.
- Enforces a 5 MB resume upload limit in the current implementation.

## Salesforce data model

### Candidate__c

| Field | Type / purpose |
|---|---|
| Name | Candidate name |
| Email__c | Email; used to find an existing Candidate |
| Phone__c | Phone |
| Salesforce_Skills_Experience__c | Long Text Area |
| Current_Location__c | Text |
| Current_CTC__c | Number |
| Expected_CTC__c | Number |
| LinkedIn_URL__c | URL |
| Application_Source__c | Picklist; integration value: `Google Form` |

### Job_Application__c

| Field | Type / purpose |
|---|---|
| Name | Auto Number, configured as `APP-{0000}` |
| Candidate__c | Lookup to Candidate__c |
| Job_Title__c | Text |
| Application_Date__c | Date |
| Application_Status__c | Picklist; integration value: `- New` |
| Google_Form_Response_ID__c | Text (255), configured Unique |
| Integration_Status__c | Picklist: `Pending`, `Success`, `Failed` |
| Integration_Error__c | Long Text Area |

**Important:** API names and picklist values are case-sensitive. Confirm that the target org uses these exact values before deploying.

## Google Form fields

The form used for this PoC captures:

1. Full Name
2. Email
3. Phone number
4. Key Salesforce skills and 1–2 sentence experience
5. Current Location
6. Current CTC
7. Expected CTC
8. LinkedIn URL
9. Upload Resume

The linked response spreadsheet is named `Salesforce Developer Job Applications`. The script identifies columns using the form response headers. If you rename a question, update the corresponding header matching logic in the script.

## Setup

### 1. Salesforce

1. Create the `Candidate__c` and `Job_Application__c` objects and fields listed above.
2. Configure the picklist values exactly as documented.
3. Set `Google_Form_Response_ID__c` as Unique.
4. Create a Salesforce External Client App for the integration.
5. Enable OAuth 2.0 Client Credentials Flow and assign a dedicated integration user in the Run As setting.
6. Grant the integration user API access and the object/field permissions required to create and update Candidate and Job Application records, query records, and create Salesforce Files.
7. Copy the client ID, client secret, and My Domain base URL for configuration.

### 2. Google Apps Script

1. Open the Google Form response spreadsheet.
2. Open **Extensions → Apps Script**.
3. Add the integration source from `Code.gs`.
4. In **Project Settings → Script Properties**, add:

| Property | Value |
|---|---|
| `SF_CLIENT_ID` | External Client App consumer key |
| `SF_CLIENT_SECRET` | External Client App consumer secret |
| `SF_MY_DOMAIN` | Salesforce My Domain base URL, e.g. `https://your-domain.my.salesforce.com` |
| `SF_API_VERSION` | Optional Salesforce REST API version, e.g. `v65.0` |

Never put real credentials, tokens, org URLs, or applicant data in source control.

### 3. Install the trigger

In Apps Script **Triggers**:

- Function: `handleGoogleFormSubmission`
- Event source: **From spreadsheet**
- Event type: **On form submit**

Authorize the requested Google permissions. The script uses the spreadsheet submit event and Google Drive access to read the uploaded resume.

### 4. Test

1. Submit a test response using a test email and a small PDF resume.
2. Confirm a Candidate record is created or updated.
3. Confirm a linked Job Application is created.
4. Confirm the resume appears under Candidate → Related → Files.
5. Confirm Integration Status becomes `Success`.
6. Submit a second response with the same email but a new form response; confirm the Candidate is reused and a separate Job Application is created.
7. Confirm duplicate event processing for the same response identifier does not create a second Job Application.
8. Test a controlled failure and confirm the Job Application records `Failed` and an error message.

Use synthetic applicant information for testing.

## Integration status lifecycle

`Pending → Success` when the application and resume upload complete.

`Pending → Failed` when processing fails after a Job Application record is available to update.

## Security

- Store credentials only in Apps Script Script Properties.
- Do not commit Script Properties exports, OAuth tokens, applicant data, resume files, or private Salesforce URLs.
- Use a dedicated Salesforce integration user with least-privilege permissions.
- Rotate the client secret according to your organization's policy.
- Restrict access to the response spreadsheet and uploaded resumes.
- Avoid logging full form payloads or file contents.

## Current PoC boundaries

- This is a synchronous, event-triggered integration, not a queued enterprise integration.
- The current resume upload implementation enforces a 5 MB limit.
- A failure after Salesforce creates a record may require manual review; a production implementation should add robust retry/idempotency handling and reconciliation.
- The response identifier is derived from the submitted row's timestamp in the current design. For production, prefer a stable unique response key generated and stored with the submission.
- Google Drive and Salesforce permissions, OAuth policies, API versions, and platform limits can change. Validate them in the target environments before production use.

## Repository contents

- `Code.gs` — Apps Script integration implementation.
- `docs/architecture.md` — component flow and record lifecycle.
- `docs/learning-notes.md` — technologies and concepts demonstrated.
- `.gitignore` — excludes local and sensitive files.

## Disclaimer

This repository is a learning/portfolio proof of concept. It is not a managed or production-certified HRMS product.
