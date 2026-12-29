# VaishnavOne workflow and security review

## Release decision

The tested local workflows pass. Production readiness still depends on separate signing keys, account credentials, mail delivery, and persistent uploads. The hosted API health check reported a connected database. This review did not deploy code or change campus records.

## Password recovery

The old request handler skipped active accounts outside one domain. The link also targeted the public college page, while the reset form only mounted at `/workspace`. The local browser origin was missing from the API allowlist.

Recovery now uses the active account's registered sign-in email on any domain. A personal contact email cannot redirect recovery. The message has an HTML button, a copyable URL, a plain-text version and an expiry notice. Opening it loads the workspace and removes the token from the address bar. Only a hash of the token goes into the database. A new request replaces the old token. A successful reset consumes it and revokes old sessions. The request response is generic for active, inactive and unknown accounts, consistent with [OWASP recovery guidance](https://cheatsheetseries.owasp.org/cheatsheets/Forgot_Password_Cheat_Sheet.html).

The local SMTP authentication check succeeded. Mail delivery was simulated for the workflow tests. The browser check used an inert preview. No external test email was sent. HTTP 202 acknowledges a request. It cannot establish inbox delivery.

## Local verification

The suite uses an isolated MongoDB replica set and test identities. Run `npm --prefix server test` from the repository root. Individual test cases are in [the workflow suite](server/tests/workflows.test.js) and [the medical workflow script](server/scripts/test-apollo-workflow.js).

| Area | Checks |
| --- | --- |
| Accounts and recovery | Profile access for all 11 roles, admin provisioning, active login emails, deactivation, request limits, expiry, replacement, replay protection, delivery failure cleanup, password change and session revocation |
| Campus security | Visitor registration, approval, entry and exit, duplicate actions, gate pass approval, QR issuance, exit and return windows, ID card handoff |
| Complaints | Submission, assignment, staff progress, review, resolution and evidence permissions |
| Hall and event booking | Availability, conflicting proposals, admin approval, publication, registration, department scope and duplicate registrations |
| Academic services | Classroom allocation conflicts, assignments, signed downloads, answers, student leave approval, timetable and substitute acceptance |
| Mentoring and scholarships | Allocation, meeting scheduling and acknowledgment, scholarship review, publication and student registration |
| Medical services | Department review, one-time pass, check-in, rest and later departure, duplicate rejection, announcement approval and privacy |
| Library and canteen | Book issue and return, feedback response, cash orders, payment, readiness, collection and canteen notifications |
| Communications | Meeting recipients, department notices and per-user notification access |

All 30 tests, the production build and TypeScript checks passed. The browser showed the expected reset form after following the email button. The production startup path also passed against a temporary database. Both npm dependency audits reported zero known vulnerabilities after the upgrades. Lint still reports 137 errors and 12 warnings, including type, unused-code and React hook issues. These tests do not cover every role and action combination, camera and GPS hardware, live UPI, external AI responses, or simultaneous production traffic.

## Before release

1. Check that the deployed API uses a unique, high-entropy `JWT_SECRET`. The local setup had copied the public example. Production startup now refuses that placeholder. Replacing a signing key invalidates sessions and signed file links in that environment.
2. The local bootstrap, caretaker and demonstration settings reused one password. Remove unnecessary bootstrap credentials, use separate strong credentials for legitimate accounts and disable demo users on any shared deployment. Editing setup variables does not change passwords already stored in MongoDB.
3. Deploy the frontend first, then the API. The running frontend used `https://vaishnavone-server.onrender.com/api` at review time. The repository Blueprint assumes a different API service name. Use the correct `VITE_API_URL` for the chosen deployment. Check `APP_URL` and `CLIENT_ORIGIN` on the API.
4. Confirm the mail provider configuration. [Render free services block outbound SMTP](https://render.com/docs/free). If that applies, use the optional [HTTPS email transport](https://resend.com/docs/api-reference/emails/send-email) with a verified sender. See [the configuration guide](README.md#password-recovery-and-account-provisioning). No provider was switched on the hosted service.
5. Use persistent storage for evidence and assignments, and add malware scanning and retention controls. Upload checks for file signatures, permitted locations, extensions and ownership cannot establish that a file is safe.
6. Plan for a shared rate limiter if the API runs on multiple instances. Current limits reset on process restart. Browser sessions still use local storage. Include session storage, file access and the handling of sensitive records in the production security review.
