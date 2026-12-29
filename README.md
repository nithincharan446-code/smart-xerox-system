# SMART QR SCANNER & PRINTER XEROX SYSTEM

A React + Express + MySQL starter implementation for QR-based document intake at a print/Xerox shop.

## Included
- Responsive React customer upload portal, owner dashboard, QR display and order tracking.
- Temporary upload sessions (30 minutes), UUID order IDs and file size/type allow-list.
- Owner login with JWT and server-side protected dashboard endpoints.
- MySQL order/session storage.
- Socket.IO notification for new orders and status changes.
- Configurable file retention cleanup.
- Optional Windows polling agent for PDF print dispatch through SumatraPDF.

## Important implementation limits
- Physical printing is not marked complete by the website itself. The Windows agent marks a job completed only after the local SumatraPDF print command exits successfully. This is a software-level dispatch acknowledgement, not sensor-level proof that paper physically emerged. Confirm output at the printer during acceptance testing.
- The included Windows agent currently supports PDF printing only. Image printing, reliable page counting, printer toner/paper telemetry, duplex/color capability discovery and multi-printer routing require further device-specific integration.
- QR codes point to the current web origin. For use from customer phones, deploy the frontend and API on a public HTTPS domain and configure `VITE_API_URL`, `CLIENT_ORIGIN` and the shop URL appropriately. `localhost` QR codes only work on the device itself.
- Customer order tracking currently uses an unguessable UUID but does not yet have a separate customer tracking secret. Keep the API private behind HTTPS and consider adding a second tracking token before public production launch.
- File validation currently checks declared MIME type and extension/storage naming; production should additionally inspect file signatures, scan uploads for malware, and serve previews through a hardened isolated viewer.
- Page count is not extracted yet, so dashboard pages processed remains 0 rather than inventing a number.

## Requirements
- Node.js 20+
- MySQL 8+
- Windows 10/11 for the optional print agent
- SumatraPDF installed for PDF print dispatch

## Setup
1. Install MySQL and create the database:
   ```sql
   SOURCE database.sql;
   ```
2. Copy `server/.env.example` to `server/.env` and set a strong unique `JWT_SECRET`, `OWNER_PASSWORD`, and MySQL credentials. Never deploy with the example password.
3. In `client`, create `.env` if needed:
   ```env
   VITE_API_URL=http://localhost:5000
   ```
4. Install and run from the project root:
   ```bash
   npm install
   npm run dev
   ```
5. Open `http://localhost:5173`. API health check: `http://localhost:5000/api/health`.
6. Sign in with `OWNER_USERNAME` and `OWNER_PASSWORD` from `server/.env`.

## Windows print agent setup
1. Install SumatraPDF on the shop owner's Windows computer.
2. Sign in to the owner dashboard and obtain a JWT using the login endpoint (browser login stores it in localStorage; for the agent, retrieve it through browser devtools only on the trusted shop PC, or generate a dedicated long-lived agent credential in a future hardened release). Treat it as a password.
3. Copy `windows-print-agent/.env.example` to `.env`, set `API_URL`, `OWNER_JWT`, `SUMATRA_PDF` and optionally `PRINTER_NAME`.
4. Run:
   ```bash
   npm install
   npm start
   ```
5. Approve an order and click **Queue print**. The agent polls queued PDF jobs, dispatches them to Windows/SumatraPDF and reports process success/failure to the server.

## Development scripts
- `npm run dev` starts API and Vite client together.
- `npm run build` creates the frontend production build.
- `npm start` starts the API.

## Production checklist before accepting customer documents
- HTTPS for frontend and API; strict CORS origin; secure reverse proxy.
- Replace single-owner environment-password login with hashed users, refresh/revocation, CSRF strategy if cookie auth is adopted, and audit logging.
- Add content-signature validation, antivirus scanning, PDF sandboxing and encrypted backups if backups are required.
- Add per-session upload limits, per-IP/session throttles, CAPTCHA/abuse controls, signed download links, and a dedicated tracking token.
- Run cleanup on startup and schedule; monitor disk space and failed deletions.
- Test actual printer, driver, paper size, duplex, color mode, copies and paper-out scenarios on the target Windows machine.
