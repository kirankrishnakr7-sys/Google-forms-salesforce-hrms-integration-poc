# Security Policy

## Reporting a vulnerability

Do not publish credentials, OAuth tokens, Salesforce org URLs, applicant personal information, Google Drive links, or resume files in issues or pull requests.

For a suspected security issue, contact the repository owner privately through GitHub rather than opening a public issue containing sensitive details.

## Deployment security checklist

- Store Salesforce client credentials in Apps Script Script Properties.
- Use a dedicated Salesforce integration user with least-privilege access.
- Restrict Google Sheet and Drive access to authorized users.
- Use synthetic data in development and demonstrations.
- Rotate exposed credentials immediately.
- Review logs before sharing them; redact email addresses, phone numbers, record IDs, and file URLs.
