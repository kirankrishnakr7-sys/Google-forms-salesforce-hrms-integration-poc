/**
 * Google Forms -> Google Sheets -> Salesforce HRMS integration PoC.
 *
 * Configuration is stored in Apps Script Script Properties:
 * SF_CLIENT_ID, SF_CLIENT_SECRET, SF_MY_DOMAIN, optional SF_API_VERSION.
 *
 * Confirm Salesforce object/field API names and picklist values against
 * the target org before deploying this reference implementation.
 */

const CONFIG = {
  candidateObject: 'Candidate__c',
  applicationObject: 'Job_Application__c',
  responseIdField: 'Google_Form_Response_ID__c',
  integrationStatusField: 'Integration_Status__c',
  integrationErrorField: 'Integration_Error__c',
  apiVersionDefault: 'v65.0',
  maxResumeBytes: 5 * 1024 * 1024
};

function getSalesforceContext() {
  const props = PropertiesService.getScriptProperties();
  const clientId = props.getProperty('SF_CLIENT_ID');
  const clientSecret = props.getProperty('SF_CLIENT_SECRET');
  const myDomain = (props.getProperty('SF_MY_DOMAIN') || '').replace(/\/$/, '');
  const apiVersion = props.getProperty('SF_API_VERSION') || CONFIG.apiVersionDefault;

  if (!clientId || !clientSecret || !myDomain) {
    throw new Error('Missing SF_CLIENT_ID, SF_CLIENT_SECRET, or SF_MY_DOMAIN Script Property.');
  }

  const tokenResponse = UrlFetchApp.fetch(myDomain + '/services/oauth2/token', {
    method: 'post',
    payload: {
      grant_type: 'client_credentials',
      client_id: clientId,
      client_secret: clientSecret
    },
    muteHttpExceptions: true
  });

  const status = tokenResponse.getResponseCode();
  const body = tokenResponse.getContentText();
  if (status < 200 || status >= 300) {
    throw new Error('Salesforce OAuth failed (' + status + '): ' + body);
  }

  const token = JSON.parse(body);
  if (!token.access_token || !token.instance_url) {
    throw new Error('OAuth response did not contain access_token and instance_url.');
  }

  return {
    accessToken: token.access_token,
    instanceUrl: token.instance_url.replace(/\/$/, ''),
    apiVersion: apiVersion
  };
}

function sfRequest(method, endpoint, payload) {
  const context = getSalesforceContext();
  const options = {
    method: method.toLowerCase(),
    headers: {
      Authorization: 'Bearer ' + context.accessToken,
      Accept: 'application/json'
    },
    muteHttpExceptions: true
  };

  if (payload !== undefined && payload !== null) {
    options.contentType = 'application/json';
    options.payload = JSON.stringify(payload);
  }

  const url = context.instanceUrl + '/services/data/' + context.apiVersion + endpoint;
  const response = UrlFetchApp.fetch(url, options);
  const status = response.getResponseCode();
  const body = response.getContentText();

  if (status < 200 || status >= 300) {
    throw new Error('Salesforce API error (' + status + '): ' + body);
  }

  return body ? JSON.parse(body) : null;
}

function escapeSoql(value) {
  return String(value).replace(/\\/g, '\\\\').replace(/'/g, "\\'");
}

function findSalesforceRecord(objectName, fieldName, value) {
  const soql = 'SELECT Id FROM ' + objectName +
    ' WHERE ' + fieldName + " = '" + escapeSoql(value) + "' LIMIT 1";
  const result = sfRequest('get', '/query?q=' + encodeURIComponent(soql));
  return result.records && result.records.length ? result.records[0] : null;
}

function extractDriveFileId(fileUrl) {
  const value = String(fileUrl || '').trim();
  const patterns = [
    /\/d\/([a-zA-Z0-9_-]+)/,
    /[?&]id=([a-zA-Z0-9_-]+)/
  ];

  for (let i = 0; i < patterns.length; i++) {
    const match = value.match(patterns[i]);
    if (match && match[1]) return match[1];
  }

  if (/^[a-zA-Z0-9_-]+$/.test(value)) return value;
  throw new Error('Could not identify a Google Drive file ID from the resume link.');
}

function uploadResumeToSalesforce(candidateId, driveFileUrl) {
  const fileId = extractDriveFileId(driveFileUrl);
  const file = DriveApp.getFileById(fileId);
  const blob = file.getBlob();
  const bytes = blob.getBytes();

  if (bytes.length > CONFIG.maxResumeBytes) {
    throw new Error('Resume exceeds the 5 MB upload limit.');
  }

  const base64Data = Utilities.base64Encode(bytes);
  const fileName = file.getName();
  const title = fileName.replace(/\.[^.]+$/, '');

  const result = sfRequest('post', '/sobjects/ContentVersion', {
    Title: title,
    PathOnClient: fileName,
    VersionData: base64Data,
    FirstPublishLocationId: candidateId
  });

  return result.id;
}

function processJobApplication(data) {
  if (!data.email || !data.responseId) {
    throw new Error('Email and Google Form response identifier are required.');
  }

  const existingApplication = findSalesforceRecord(
    CONFIG.applicationObject,
    CONFIG.responseIdField,
    data.responseId
  );

  if (existingApplication) {
    return { duplicate: true, applicationId: existingApplication.Id };
  }

  const candidateFields = {
    Name: data.fullName || 'Candidate',
    Email__c: data.email,
    Phone__c: data.phone || null,
    Salesforce_Skills_Experience__c: data.skills || null,
    Current_Location__c: data.location || null,
    LinkedIn_URL__c: data.linkedin || null,
    Application_Source__c: 'Google Form'
  };

  if (data.currentCtc !== '') candidateFields.Current_CTC__c = Number(data.currentCtc);
  if (data.expectedCtc !== '') candidateFields.Expected_CTC__c = Number(data.expectedCtc);

  let candidate = findSalesforceRecord(CONFIG.candidateObject, 'Email__c', data.email);
  let candidateId;

  if (candidate) {
    sfRequest('patch', '/sobjects/' + CONFIG.candidateObject + '/' + candidate.Id, candidateFields);
    candidateId = candidate.Id;
  } else {
    const createdCandidate = sfRequest('post', '/sobjects/' + CONFIG.candidateObject, candidateFields);
    candidateId = createdCandidate.id;
  }

  const applicationFields = {
    Candidate__c: candidateId,
    Job_Title__c: data.jobTitle || 'Salesforce Developer',
    Application_Date__c: Utilities.formatDate(new Date(data.timestamp), 'UTC', 'yyyy-MM-dd'),
    Application_Status__c: '- New',
    Google_Form_Response_ID__c: data.responseId,
    Integration_Status__c: 'Pending'
  };

  const application = sfRequest('post', '/sobjects/' + CONFIG.applicationObject, applicationFields);
  return {
    duplicate: false,
    candidateId: candidateId,
    applicationId: application.id
  };
}

function getHeaderValue(headers, row, candidates) {
  const normalizedHeaders = headers.map(function(header) {
    return String(header || '').replace(/\s+/g, ' ').trim().toLowerCase();
  });

  for (let i = 0; i < candidates.length; i++) {
    const target = candidates[i].replace(/\s+/g, ' ').trim().toLowerCase();
    const index = normalizedHeaders.indexOf(target);
    if (index !== -1) return row[index];
  }

  for (let j = 0; j < normalizedHeaders.length; j++) {
    for (let k = 0; k < candidates.length; k++) {
      const targetPart = candidates[k].toLowerCase();
      if (normalizedHeaders[j].indexOf(targetPart) !== -1) return row[j];
    }
  }
  return '';
}

function handleGoogleFormSubmission(e) {
  if (!e || !e.range) {
    throw new Error('This function must be run by the spreadsheet On form submit trigger.');
  }

  const sheet = e.range.getSheet();
  const rowNumber = e.range.getRow();
  const lastColumn = sheet.getLastColumn();
  const headers = sheet.getRange(1, 1, 1, lastColumn).getValues()[0];
  const row = sheet.getRange(rowNumber, 1, 1, lastColumn).getValues()[0];

  const timestamp = getHeaderValue(headers, row, ['Timestamp']);
  const responseId = Utilities.formatDate(
    new Date(timestamp),
    'UTC',
    "yyyy-MM-dd'T'HH:mm:ss.SSS'Z'"
  );

  const data = {
    timestamp: timestamp,
    responseId: responseId,
    fullName: getHeaderValue(headers, row, ['Full Name']),
    email: getHeaderValue(headers, row, ['Email']),
    phone: getHeaderValue(headers, row, ['Phone number', 'Phone']),
    skills: getHeaderValue(headers, row, ['Please list your key Salesforce skills']),
    location: getHeaderValue(headers, row, ['Current Location']),
    currentCtc: getHeaderValue(headers, row, ['Current CTC']),
    expectedCtc: getHeaderValue(headers, row, ['Expected CTC']),
    linkedin: getHeaderValue(headers, row, ['LinkedIn URL']),
    resumeUrl: getHeaderValue(headers, row, ['Upload Resume'])
  };

  let applicationId = null;

  try {
    const result = processJobApplication(data);
    if (result.duplicate) {
      console.log('Duplicate form response skipped: ' + responseId);
      return;
    }

    applicationId = result.applicationId;

    if (!data.resumeUrl) {
      throw new Error('Resume upload link is missing from the form response.');
    }

    uploadResumeToSalesforce(result.candidateId, data.resumeUrl);

    sfRequest('patch', '/sobjects/' + CONFIG.applicationObject + '/' + applicationId, {
      Integration_Status__c: 'Success',
      Integration_Error__c: null
    });

    console.log('Successfully processed Job Application: ' + applicationId);
  } catch (error) {
    if (applicationId) {
      try {
        sfRequest('patch', '/sobjects/' + CONFIG.applicationObject + '/' + applicationId, {
          Integration_Status__c: 'Failed',
          Integration_Error__c: String(error && error.message ? error.message : error).substring(0, 32000)
        });
      } catch (statusError) {
        console.error('Could not update failed status: ' + statusError);
      }
    }
    throw error;
  }
}
