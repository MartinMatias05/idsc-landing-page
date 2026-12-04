# Landing Page Module — IDSC College Management System

## About the Module

The **Landing Page Module** is the public-facing entry point of the College Management System developed for **Infotech Development System Colleges, Inc. (IDSC), Ligao City**.

The module provides public information about the institution, including:

- College identity and contact information
- Main navigation
- News and announcements
- Enrollment information
- IDSC Pulse content
- Programs and academic tracks
- Admission requirements and process
- Tuition and payment information
- About IDSC
- Facilities

The Landing Page is designed to provide visitors with a clear starting point for accessing the different services and modules of the College Management System.

The final module serves a public content API and a password-protected Admin workspace. Production stores website edits, the visitor total, and Admin sessions in MongoDB Atlas. Local development can use JSON files for edits and visits.

## Run the project

Use Node.js 20.19 or later in the 20.x release line, or Node.js 22.12 or later, with npm 10 or later. Run `npm run install:all` and `npm run dev` from the project directory. The website runs at `http://localhost:5173` and the API docs at `http://localhost:3001/docs`.

To enable admin sign-in, run `node server/generate-admin-hash.cjs` and enter the password at the hidden prompt. Set `IDSC_ADMIN_EMAIL` and `IDSC_ADMIN_PASSWORD_SCRYPT` in `server/.env`, then restart the API and open `/admin/login`. Keep those values in server configuration.

## Deploy with Netlify, Render and MongoDB Atlas

1. In Atlas, use a cluster in a region near the Render service and create a database user with `readWrite` on `idsc_landing`. Add the Render service's outbound IP ranges to the Atlas IP access list. [Render Atlas setup](https://render.com/docs/connect-to-mongodb-atlas)
2. In Render, set the web service root directory to `server`, the build command to `npm ci`, the start command to `npm start`, and the health check path to `/api/v1/health`. Set `NODE_VERSION=24`, `NODE_ENV=production`, `MONGODB_URI` to the Atlas driver connection string and `FRONTEND_URL` to the exact Netlify origin. `MONGODB_DB` defaults to `idsc_landing`. Keep the Atlas URI, Admin email and password hash in Render's environment settings. Set `TRUST_PROXY_HOPS` only when the API always receives requests through a known, fixed number of trusted proxies.
3. In the existing Netlify project, set `RENDER_API_ORIGIN` to the new HTTPS web service origin without a path. Netlify forwards `/api/*` to that service. Set `VITE_ENABLE_ADMIN=true` and rebuild to publish the Admin sign-in page.

Use `/api/v1/health` to verify the Render service directly and through Netlify. An Express response of `200` with `{"status":"ok"}` confirms the database is reachable. A JSON `503` points to a failed database readiness check. An HTML `Service Suspended` response comes from hosting and requires checking the web service status. After recovery, verify that `/api/v1/site` returns JSON and that `/api/admin/session` returns `401` when signed out.

The backend limits the saved content document to 12 MiB, keeps one total for all visitors, retains up to 500 activity entries, and caps Admin sessions at 256. Keep large media on Netlify or a separate media host and use image links in Admin. Atlas Free has a hard storage cap, so monitor **Logical Size** and set an alert before the limit. Render's workspace bandwidth allowance still applies to API responses and public network traffic from Render to Atlas. [Atlas Free limits](https://www.mongodb.com/docs/atlas/reference/free-shared-limitations/) · [Render bandwidth](https://render.com/docs/outbound-bandwidth)

To verify MongoDB persistence and storage limits against a test deployment, set `MONGODB_VERIFY_URI` to its connection URI and run `npm --prefix server run db:verify`. The command creates and drops its own randomly named test database and requires permission to do both.

---

## Users

| User | What they do in this module |
|---|---|
| Visitors | View public information about IDSC |
| Prospective Students | Explore programs, admission requirements, enrollment information, and payment instructions |
| Parents/Guardians | Review admission, enrollment, and institutional information |
| Students | Access public information and links to student-related systems |
| Faculty/Staff | Access public institutional information and links to applicable systems |
| Administrators | Maintain and review public landing-page content through the module's backend during development |

---

## Features

### Public Website

- Responsive landing page
- IDSC branding and navigation
- Search interface
- Apply Now call-to-action
- News and announcements
- Enrollment information
- IDSC Pulse section
- Statistics section
- Programs and tracks
- Admission information
- About IDSC
- Facilities information
- Footer and institutional links

### API

- REST API under `/api/v1`
- OpenAPI contract
- Swagger UI
- Mock/in-memory data
- RFC 9457 Problem Details for API errors
- CORS configuration
- Contract and HTTP tests
- No database dependency for the midterm implementation

### Frontend

- React
- Vite
- Responsive component structure
- Figma-based visual implementation
- Centralized API service layer
- Centralized external-system configuration

---

## Part of the College Management System

The Landing Page is one of the eight modules of the College Management System.

| Module | Repo |
|---|---|
| Landing Page | idsc-landing-page |
| Student | |
| Faculty |  |
| Registrar |  |
| Finance |  |
| Library |  |
| Clinic |  |
| Inventory |  |

The Landing Page does **not** directly access another module's database or source code.

Integration between modules is handled through defined API or external-system boundaries.

---

## Team

| Role | Member | Github |
|---|---|---|
| Backend | Edrei Purtogal | @EdPortugal05 |
| Frontend | Martin Matias | @MartinMatias05 |
| Documentation | Kimi Gaerlan | |

### Additional Project Contribution

The primary responsibility of **Martin Matias** is frontend development. Backend implementation and support may also be contributed when required to keep the module functional and integrated.

---

## Technology Stack

| Part | Technology |
|---|---|
| Frontend | React + Vite |
| Backend | Node.js + Express |
| API Contract | OpenAPI 3.1 |
| API Documentation | Swagger UI |
| Testing | Node.js Test Runner + Ajv |
| API Linting | Redocly CLI |
| Icons | Lucide React |
| Version Control | Git + GitHub |
| Data | MongoDB Atlas in production, JSON in local development |

No database is required for the Landing Page midterm implementation.

---

## Project Structure

```text
.
├── client/
│   ├── public/
│   │   └── assets/
│   └── src/
│       ├── components/
│       ├── config/
│       ├── hooks/
│       ├── lib/
│       ├── pages/
│       ├── sections/
│       ├── services/
│       └── styles/
│
├── server/
│   ├── openapi.yaml
│   ├── app.js
│   ├── server.js
│   ├── errors.js
│   ├── routes/
│   ├── services/
│   ├── data/
│   ├── middleware/
│   └── tests/
│
├── docs/
│   ├── api-overview.md
│   ├── architecture.md
│   ├── data-model.md
│   ├── design-system.md
│   ├── integration.md
│   └── decisions/
│
├── CONTRIBUTING.md
├── package.json
├── redocly.yaml
└── README.md
