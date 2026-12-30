# PaceMark safe classroom sessions (staged rollout)
 
The legacy six-digit sessions and direct unscoped access are replaced by
`sessionsV2/<128-bit-random-QR-token>`. Firebase anonymous Authentication
provides a private ID with no sign-up or student email/password. All root/list
access and legacy paths are denied. The creator device owns a session and can
view its data. A student joins a numbered seat; the claim and private membership
map are committed atomically. A student may read only the session's non-personal
settings, own seat, own membership, and the class percentage when enabled or
when the lesson ends. Students cannot set the timer, attendance, or summary,
claim an occupied seat, write another seat, or write after a session ends.
Student access expires within 24 hours. The teacher may reset a seat if its
device is lost. Teacher names stay in the teacher's tab (the existing saved
roster list is local to that browser), not in Firebase; no names in QR or
student view. The teacher's dashboard calculates and publishes the class
percentage; keep it open during the lesson for fresh totals.
The shared QR is a bearer invitation; share only with the intended class.
It does not verify a student's real identity. Abuse/quota protection (App
Check, rate limiting) and administrative retention review are separate work.

## Local checks: never use real student data
1. `npm ci` / `npm run lint` / `npm run build`.
2. `npm run test:rules` uses the demo project with database and authentication emulators, with
   synthetic teacher/student identities, concurrent seat claims, and actual
   anonymous sign-in plus real-time classroom flow. Java 21+ is required with the pinned
   Firebase CLI 15.
3. To test the UI use Firebase auth + database emulators and the client with
   `VITE_FIREBASE_EMULATOR=1`; this build uses a demo configuration and must
   never be deployed as production.

## Production cutover (requires authenticated Firebase console)
- Confirm the live project's rules and whether the database is dedicated to
  PaceMark. Do not inspect live names/rosters. Export/back up rules only;
  do not delete existing data or overwrite another product's rules.
- Confirm Firebase Anonymous Authentication is enabled (it is needed to
  preserve QR without sign-up) and that its quotas are appropriate for a
  class; if not, enable it with owner approval.
- Git-triggered Vercel builds are disabled in `vercel.json`. Build and
  manually verify an isolated preview. Do not create live sessions in a
  preview while permissive rules are present; use the local emulator.
- Coordinate a quiet cutover, since open legacy classes cannot continue under
  the new deny-by-default rules. Publish the reviewed rules in Firebase and
  manually deploy the exact tested client commit to the production Vercel
  project in the same maintenance window. Leave old data inaccessible; don't
  restore insecure rules as a rollback. If a new client fails, retain
  protection and fix/redeploy the compatible client instead.
- Verify custom domain and create a new **synthetic** teacher session. Scan
  its new QR on a different browser, select a seat, toggle progress and SOS,
  confirm owner dashboard aggregation and negative access in a controlled
  test. Confirm failed legacy access without querying actual records.
  End synthetic session. Real student names must not be sent to Firebase.
