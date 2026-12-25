/**
 * Tandem Finance mail relay (P9, FOR-104).
 *
 * A Google Apps Script web app that sends email from the Gmail account that deploys it.
 * The Tandem API POSTs JSON: { token, to, subject, html, text }.
 * It answers JSON: { ok: true } or { ok: false, error: "<code>" }.
 *
 * Setup: see README.md in this folder. The shared secret lives in Script Properties
 * (RELAY_TOKEN), never in this file.
 */

var SENDER_NAME = 'Tandem Finance';
var MAX_SUBJECT = 200;
var MAX_BODY = 100000; // characters, per html and per text
var EMAIL_PATTERN = /^[^\s@,;<>"]+@[^\s@,;<>"]+\.[^\s@,;<>"]+$/;

function doPost(e) {
  try {
    var body = JSON.parse((e && e.postData && e.postData.contents) || '{}');

    var expected = PropertiesService.getScriptProperties().getProperty('RELAY_TOKEN');
    if (!expected || expected.length < 32) return reply_(false, 'relay_not_configured');
    if (typeof body.token !== 'string' || !constantTimeEquals_(body.token, expected)) return reply_(false, 'unauthorized');

    var to = typeof body.to === 'string' ? body.to.trim() : '';
    if (to.length > 254 || !EMAIL_PATTERN.test(to)) return reply_(false, 'invalid_recipient');

    var subject = typeof body.subject === 'string' ? body.subject.replace(/[\r\n]+/g, ' ').trim() : '';
    var html = typeof body.html === 'string' ? body.html : '';
    var text = typeof body.text === 'string' ? body.text : '';
    if (!subject || subject.length > MAX_SUBJECT) return reply_(false, 'invalid_subject');
    if (!text || text.length > MAX_BODY || html.length > MAX_BODY) return reply_(false, 'invalid_body');

    if (MailApp.getRemainingDailyQuota() < 1) return reply_(false, 'quota_exceeded');

    MailApp.sendEmail({ to: to, subject: subject, body: text, htmlBody: html || undefined, name: SENDER_NAME });
    return reply_(true);
  } catch (err) {
    var message = String((err && err.message) || err);
    // Never echo the exception: it can contain the address. Return a fixed code instead.
    if (/too many times|quota/i.test(message)) return reply_(false, 'quota_exceeded');
    if (err instanceof SyntaxError) return reply_(false, 'invalid_json');
    return reply_(false, 'send_failed');
  }
}

/** A plain GET (for example opening the URL in a browser) does nothing. */
function doGet() {
  return reply_(false, 'method_not_allowed');
}

function reply_(ok, error) {
  var payload = ok ? { ok: true } : { ok: false, error: error };
  return ContentService.createTextOutput(JSON.stringify(payload)).setMimeType(ContentService.MimeType.JSON);
}

function constantTimeEquals_(a, b) {
  if (a.length !== b.length) return false;
  var diff = 0;
  for (var i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

/**
 * Run this once from the editor (Run ▸ checkSetup). Google asks you to allow sending email;
 * the log shows whether RELAY_TOKEN is set and how many emails you can still send today.
 */
function checkSetup() {
  var token = PropertiesService.getScriptProperties().getProperty('RELAY_TOKEN');
  Logger.log('RELAY_TOKEN set: ' + Boolean(token && token.length >= 32));
  Logger.log('Emails left today: ' + MailApp.getRemainingDailyQuota());
}
