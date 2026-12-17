# Driving School App

A full-stack operations and booking platform for driving schools. It gives
learners a simple way to book and track lessons while giving authorized staff
separate tools to manage bookings, availability, customer
communication, and day-to-day operations.

## Why It Matters

Many driving schools still coordinate lessons through calls, messages, and
spreadsheets. This project brings that workflow into one system, reducing
manual administration and giving customers a clearer booking experience.

## Highlights

- Guided public booking flow with service, date, time, and customer details
- Booking review, downloadable booking cards, and reference-based tracking
- Separate client and staff applications with no admin code in the client build
- Secure admin login with JWT authentication and password hashing
- Isolated company workspaces with owner-managed staff accounts
- Live booking summaries, status management, editing, and deletion
- Availability checks that prevent conflicting time-slot selection
- Poster creation tools for driving-school marketing content
- Contact messages stored in PostgreSQL with optional SMTP email delivery
- Responsive React interface backed by a REST API

## Technology

| Area | Technology |
| --- | --- |
| Client | React, React Router, Vite, Sass, Axios |
| Admin | React, React Router, Vite, Sass, Axios, html2canvas |
| API | Node.js, Express, JWT, bcryptjs, Nodemailer |
| Data | PostgreSQL |
| Deployment | Vercel, GitHub Pages, GitHub Actions |

## Project Structure

```text
driving-school-app/
|-- web/                 Client-only booking and tracking app
|-- admin/               Separate protected admin app
|-- api/                 Express API and PostgreSQL integration
|-- scripts/dev-all.js   Combined development runner
|-- package.json         Root development commands
`-- README.md
```

## Local Development

### Requirements

- Node.js 22 or later
- PostgreSQL
- npm

Install dependencies:

```bash
npm --prefix web install
npm --prefix admin install
npm --prefix api install
```

Create `api/.env` from `api/.env.example` and provide your local database,
JWT, allowed frontend URLs, and optional SMTP settings. Create local `.env`
files from `web/.env.example` and `admin/.env.example` when custom deployment
URLs are needed.

Run commands from the repository root:

```bash
npm run dev:all     # Client, admin, and API together
npm run dev:web     # Client only on port 5173
npm run dev:admin   # Admin only on port 5174
npm run dev:api     # API only on port 5000
```

API health is available at `/api/health`.

### Register A Company

1. Start the admin app and API with `npm run dev:all`.
2. Open `http://localhost:5174/register`.
3. Create the company owner account.
4. Sign in at `http://localhost:5174/login` after registration.

Each registration creates a separate company workspace and booking link. The
owner can open **Team** in the admin app to create staff accounts. Every staff
account receives the owner's `school_id`, so the team shares bookings while
remaining isolated from all other companies.

Owners should give each staff member the admin URL, email, and temporary
password privately. Staff can manage company bookings but cannot create or
remove other staff accounts.

## Deployment

The three applications are independently deployable. GitHub Pages hosts the
client from `web/`. In Vercel, configure separate projects with Root Directory
set to `admin` and `api`. Set `VITE_API_URL` and `VITE_CLIENT_URL` on the admin
project. On the API project, set `FRONTEND_URL` to a comma-separated list of
the client and admin origins so CORS accepts both deployments. The deployed
registration page is available at `/register` on the admin project's domain.

The GitHub Pages workflow builds from `web/` and reads `VITE_API_URL` from the
repository's GitHub Actions secrets. Set it to the production HTTPS API URL ending in
`/api`. The workflow checks the API and database connection before publishing the site.

## Configure The School Website

Run `npm --prefix api run migrate` against the existing PostgreSQL database before starting the updated API. The migration adds school settings, enquiries by school, booking change requests, reminders and online deposits. It keeps existing bookings and enquiries. Legacy enquiries without a school ID remain in the database and are excluded from tenant inboxes until the operator assigns their school.

Sign in as the owner and open **School website**. Enter the school’s public name, contact details, service areas, lesson prices, policies and payment instructions. Use the weekly schedule for regular slots, closed dates for holidays, and dated changes to account for instructor or vehicle availability. Enquiries appear in **Enquiries** even when email forwarding is unavailable. Staff approve or decline booking changes from the booking card.

The public school link includes its school ID. The root URL selects the only active school when there is one. If it should point to a particular school in a multi-school deployment, set `DEFAULT_SCHOOL_ID` to that school’s ID.

Set `PUBLIC_CLIENT_URL` to the public site root including its deployment path. Configure SMTP to send booking acknowledgements, secure links, status updates, reminders and deposit receipts. To enable the included GitHub Actions reminder schedule, set `REMINDER_ENDPOINT` to the complete HTTPS URL for `/api/reminders` and add the same `REMINDER_JOB_SECRET` to the API and GitHub Actions secrets. The endpoint sends up to four due reminders per run.

Run `npm --prefix api run configure:driveeasy` after migrating to populate DriveEasy’s missing website settings and initial catalogue manually. The Vercel production API applies the migration and configures the default school through its existing active DriveEasy owner account. Set `DRIVEEASY_OWNER_EMAIL` if the production owner uses another sign-in email. The GitHub Pages workflow waits for the live DriveEasy profile and service catalogue. Adjust prices, hours and policies in **School website**.

For online deposits, configure Payfast Custom Integration. Set `PAYFAST_SCHOOL_ID` to DriveEasy’s school ID and add `PAYFAST_MERCHANT_ID`, `PAYFAST_MERCHANT_KEY` and `PAYFAST_PASSPHRASE` from the same Payfast account to the API environment. Set `PUBLIC_API_URL` and `PUBLIC_CLIENT_URL` to public HTTPS URLs. Payfast posts its notification to the API’s `/api/payments/webhook` endpoint. Start with `PAYFAST_SANDBOX=true` and sandbox credentials. After checkout and receipt delivery are verified, use the live account credentials and `PAYFAST_SANDBOX=false`. Staff issue refunds through the merchant dashboard. [Payfast Custom Integration](https://developers.payfast.co.za/documentation)

Run `npm --prefix api test` for the unit checks. With `BOOKING_TEST_POSTGRES=1`, the API test also uses a temporary schema on a loopback PostgreSQL database and simulates Payfast and SMTP.

## Engineering Focus

This project demonstrates full-stack product development across responsive UI,
REST API design, authentication and authorization, relational data, deployment
automation, environment management, and customer-facing workflows.
