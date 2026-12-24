# Architecture and Processing Flow

## High-level flow

```mermaid
flowchart TD
    A[Applicant submits Google Form] --> B[Google Sheets response row]
    B --> C[Installable on-form-submit trigger]
    C --> D[Read headers and submitted row]
    D --> E[Validate required email and response identifier]
    E --> F{Application already exists?}
    F -- Yes --> G[Stop duplicate processing]
    F -- No --> H[Find Candidate by Email]
    H --> I{Candidate found?}
    I -- Yes --> J[Update Candidate]
    I -- No --> K[Create Candidate]
    J --> L[Create Job Application: Pending]
    K --> L
    L --> M[Read resume from Google Drive]
    M --> N[Create ContentVersion linked to Candidate]
    N --> O[Update Job Application: Success]
    M --> P[On error, update Failed and error details]
    N --> P
```

## Components

| Component | Responsibility |
|---|---|
| Google Forms | Applicant-facing data capture |
| Google Sheets | Stores form response rows |
| Google Apps Script | Event handling, mapping, validation, orchestration |
| Salesforce External Client App | OAuth client configuration |
| OAuth 2.0 Client Credentials | Server-to-server access token acquisition |
| Salesforce REST API | SOQL queries and record create/update |
| Candidate__c | Stores candidate profile information |
| Job_Application__c | Stores each job application and integration status |
| ContentVersion | Stores resume content as a Salesforce File |

## Record handling

### Candidate matching

The integration searches by `Candidate__c.Email__c`. If a matching record exists, the Candidate is updated; otherwise, a new Candidate is created.

### Duplicate application protection

The integration checks `Job_Application__c.Google_Form_Response_ID__c` before creating a Job Application. The field should be configured as Unique in Salesforce to provide an additional database-level safeguard.

### Resume storage

The uploaded Drive file is read by Apps Script and sent to Salesforce as a `ContentVersion`. `FirstPublishLocationId` is set to the Candidate record ID so the file is linked to the Candidate.

### Status handling

- `Pending`: Job Application created; remaining integration steps are in progress.
- `Success`: resume upload and final status update completed.
- `Failed`: an error occurred after a Job Application record was available for status update.

## Authentication sequence

1. Apps Script reads the client ID, client secret, and Salesforce My Domain from Script Properties.
2. Apps Script requests an OAuth access token using the Client Credentials grant.
3. Salesforce returns a short-lived access token and instance URL.
4. Apps Script uses the bearer token for REST API requests.
5. The script obtains a new token when needed by repeating the client-credentials request.

No refresh token is used in the Client Credentials grant.
