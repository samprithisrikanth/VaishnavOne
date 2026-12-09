# Vaishnav One — implementation handoff

## Data and model architecture

- `server/models/User.js` is the authentication/user schema.
- `server/models/Record.js` is the generic collection-model factory.
- `server/models/schemaRegistry.js` defines the typed fields and indexes for every operational collection. Unknown collection names and undeclared fields are rejected. The schemas do not prefill absent business fields with empty strings or zeroes.
- Operational collections are created by MongoDB when the first real document is saved. This is expected on a new empty database.
- `npm run bootstrap:admin` creates only the first Super Admin. `npm run seed:demo` explicitly creates repeatable local workflow examples and test accounts; it is not run at startup and refuses to run with `NODE_ENV=production`.

## Workflow routing

- Complaints: submitter's assigned department → HOD queue → HOD assigns an active same-department staff/maintenance user → assignee updates Assigned → In Progress → Pending Verification with a resolution note → HOD/Campus Admin verifies → requester receives the final status notification.
- Events: Event Coordinator/Staff submits to HOD → HOD approval sends to Campus Admin → Campus Admin final approval publishes and notifies students. HOD-created proposals enter the Campus Admin stage.
- Gate passes: student submits canonical `departure_at` and `expected_return_at` timestamps → same-department HOD/Campus Admin reviews → approved pass issues QR → Security verifies campus exit and later return.
- Hall booking: user submits date/time, hall and participant count → server checks capacity and overlaps with bookings/events → HOD/Campus Admin reviews → requester is notified. Approval rechecks conflicts.
- Latecomers: Security/authorized staff records arrival and ID-card state; record scope follows student department.

## AI and evidence

- OpenRouter is primary and xAI Grok is fallback; credentials stay in `server/.env`.
- Help chatbot uses a short role/module prompt and limited history.
- AI complaint creation can upload up to five image/PDF proof files, create the complaint record and save attachment metadata. Evidence viewing uses short-lived signed URLs and checks the requesting user's relationship to the complaint.
- AI event drafting uses available hall capacity/time data. Submitting an AI proposal creates a pending event; it is not public before institutional approval. Poster export is a local SVG file.
- AI insights use aggregate operational metrics.

## UI behavior

- Shared dialogs render in a body portal with high stacking order.
- Toast notifications provide success/error feedback instead of browser alerts for the workflows updated here.
- HOD complaint dashboard shows open complaints in the HOD's department, including unassigned complaints. Staff only see items assigned to themselves.

## Setup

1. Copy root `.env.example` to `.env`.
2. Copy `server/.env.example` to `server/.env`; configure MongoDB URI, a 32+ character JWT secret, bootstrap Super Admin email/password, and optional AI/GPS values.
3. From root run `npm ci` and `cd server && npm ci`.
4. For an empty production database, from root run `npm run bootstrap:admin`. For a local walkthrough, first run `npm run seed:demo:check`, set `DEMO_PASSWORD` in the shell, and run `npm run seed:demo` instead.
5. Start the API with `npm run server` and frontend with `npm run dev` in separate terminals.
6. For the empty-database path, sign in as Super Admin, create departments, then create/assign Campus Admin, HOD, Staff, Student, Security, Maintenance and Event Coordinator users. Create halls/classrooms before requesting bookings/events. For a local walkthrough, use one of the demo login emails listed in README.md and the shell's `DEMO_PASSWORD` value.

## Legacy gate-pass migration

For databases containing the old `departure_date` + `departure_time` fields, back up MongoDB then run `cd server && npm run migrate:gatepass`. The script uses the native collection so it can read legacy fields that are intentionally disallowed by the new strict schema.

## Verification

Backend JavaScript syntax and frontend TypeScript/TSX transpilation were checked in the build workspace. Full runtime validation still requires installing dependencies, connecting to a real MongoDB instance, and configuring valid API keys and geofence coordinates. Do not treat the application as production-certified until the end-to-end role workflows have been exercised in that environment.
