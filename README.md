# FOOTY254

FOOTY254 is a football predictions + betting application: AI match predictions
("PitchIQ"), a betting module (odds board, single/multi bet slips, jackpots,
a wallet funded via M-Pesa or card), and premium subscriptions.

- **Backend**: FastAPI + PostgreSQL (`main.py`, `api/`, `services/`, `database/`)
- **Frontend**: React + Vite + Tailwind (`footy254-dashboard/`)
- **ML pipeline**: `ml_pipeline/` (training, prediction generation)

## Run locally

### Backend

1. Create a PostgreSQL database.
2. Copy `.env.example` to `.env` and fill it in (see **Environment variables** below).
3. `pip install -r requirements.txt` (use a virtualenv; `--break-system-packages` if needed).
4. `python -m uvicorn main:app --reload`

Database migrations run automatically on startup (`RUN_MIGRATIONS_ON_STARTUP=true` by default).

### Frontend

```
cd footy254-dashboard
npm install
npm run dev
```

## Environment variables

All of these go in a `.env` file in the project root (see `.env.example`). None of
this is optional boilerplate — several real features silently do nothing without
the right value set, which is easy to mistake for a bug in the app itself.

### Core / database

| Variable | Required | Notes |
|---|---|---|
| `JWT_SECRET_KEY` | Yes | Must be a real random secret, 32+ chars. The app refuses to start in production with a short or placeholder value. |
| `FOOTY254_DB_HOST`, `FOOTY254_DB_PORT`, `FOOTY254_DB_NAME`, `FOOTY254_DB_USER`, `FOOTY254_DB_PASSWORD` | Yes | Your Postgres connection. |
| `FOOTY254_DB_SSLMODE` | No | Defaults to Postgres' own default. |
| `APP_ENV` | No | `development` (default) or `production`. Several checks (HTTPS-only cookies, stricter M-Pesa validation, etc.) only kick in when this is `production`. |
| `ENABLE_SCHEDULER` | No, default `true` | Controls the background job scheduler (fixture sync, odds generation/shading, settlement, subscription expiry, token cleanup). **If this is ever set to `false`, the Bet page will show no matches at all** — nothing ever populates fixtures or odds. Leave it unset/true for a normal local run. |

### Football data (fixtures, odds, predictions)

| Variable | Required | Notes |
|---|---|---|
| `FOOTBALL_API_KEY` | Yes, for any match data | Free key from [football-data.org](https://www.football-data.org/client/register). Without this, the fixture-sync job (`sync_job`, runs automatically if `ENABLE_SCHEDULER` is on) logs `FOOTBALL_API_KEY is not set` and downloads nothing — fixtures and odds tables stay empty, which is why the Bet page shows "No odds available right now" with no actual error. This is the single most common reason the betting board looks broken when nothing is actually wrong with the code. |

### M-Pesa (Daraja) — STK Push (deposits/subscriptions) + B2C (withdrawals)

Get these from your Daraja app at [developer.safaricom.co.ke](https://developer.safaricom.co.ke).

| Variable | Required | Notes |
|---|---|---|
| `MPESA_ENVIRONMENT` | No, default `sandbox` | `sandbox` or `production`. |
| `MPESA_CONSUMER_KEY`, `MPESA_CONSUMER_SECRET` | Yes | From your Daraja app. |
| `MPESA_SHORTCODE` | Yes | **In sandbox this must be exactly `174379`** — Safaricom's shared published test Paybill. Every sandbox app uses this same value; it is not assigned per-app. Setting it to anything else (e.g. your real till/paybill number) makes every STK push fail with an immediate `400 Bad Request` from Daraja, which is the most common cause of "Proceed to Payment" failing outright. In production, set your real live shortcode here. |
| `MPESA_PASSKEY` | Yes | In sandbox, use Safaricom's published sandbox passkey (from the Daraja docs' "Test Credentials" page for Lipa na M-Pesa Online). In production, your own passkey from the Daraja dashboard. |
| `MPESA_PARTY_B` | No | Only set this if you're on a Till (Buy Goods) number different from `MPESA_SHORTCODE`. |
| `MPESA_CALLBACK_SECRET` | Yes | Random string, 32+ characters — part of your callback URL path so it can't be guessed/spoofed. |
| `MPESA_CALLBACK_URL` | No | Defaults to `http://localhost:8000/mpesa/callback/{secret}`. **Confirmed: Daraja's sandbox rejects a `localhost`/non-public URL upfront**, before it even attempts to send a prompt — the STK push request itself fails immediately with `400.002.02 Bad Request - Invalid CallBackURL`, not just a missing callback later. For local development, run `ngrok http <your backend port>` and set this to the `https://...ngrok-free.app` URL it gives you — every time you restart ngrok's free tier it issues a new URL, so update this again each time. Once deployed, point it at your real domain instead. You can write this two ways: either leave the literal text `{secret}` in the URL and the app substitutes your `MPESA_CALLBACK_SECRET` automatically (e.g. `https://abc123.ngrok-free.app/mpesa/callback/{secret}`), or write out the real secret value yourself (e.g. `https://abc123.ngrok-free.app/mpesa/callback/aZ9xK3...`) — don't do both; a value already containing the real secret is used exactly as given, it is not modified further. |
| `MPESA_REQUEST_TIMEOUT_SECONDS` | No, default `30` | |

**B2C (withdrawals only)** — only needed if you want wallet withdrawals to work:

| Variable | Required | Notes |
|---|---|---|
| `MPESA_B2C_INITIATOR_NAME`, `MPESA_B2C_INITIATOR_PASSWORD` | No in sandbox (defaults to Safaricom's published `testapiuser`/`Safaricom999!*!`) | Required in production — your own initiator credentials from the Daraja portal. |
| `MPESA_B2C_SHORTCODE` | No in sandbox (defaults to `600000`) | Required in production. |
| `MPESA_B2C_CERT_PATH` | Yes, to use B2C at all | Path to Safaricom's public key certificate downloaded from your Daraja app's dashboard — a **different file for sandbox vs. production**. |
| `MPESA_B2C_COMMAND_ID` | No, default `BusinessPayment` | |

### Paystack (card payments, subscriptions only)

| Variable | Required | Notes |
|---|---|---|
| `PAYSTACK_SECRET_KEY` | Yes, to enable card payments | From your Paystack dashboard (test or live key). Card payments are simply hidden on the checkout page until this is set. |
| `PAYSTACK_CURRENCY` | No, default `KES` | |
| `PAYSTACK_RETURN_URL` | Yes, to enable card payments | Where Paystack redirects the customer back to after paying. |
| `PAYSTACK_TIMEOUT_SECONDS` | No | |

### Email (password reset, etc.)

`SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASSWORD` — see `config/settings.py` for the full list.

## Creating an administrator account

There is no "sign up as admin" flow in the app itself — admin rights (`is_admin`
on the `users` table) can only be granted with the bootstrap script
`scripts/create_admin.py`, run from the server/backend machine (not the browser):

```
python -m scripts.create_admin you@example.com
```

- If the account doesn't exist yet, you'll be prompted to create it (name, username, password) and it's created as an administrator directly.
- If the account already exists, it's promoted in place.
- To remove admin rights: `python -m scripts.create_admin you@example.com --demote`

Once promoted, log in normally — the sidebar's "Admin" link (and `/admin` in
the dashboard) becomes visible automatically for that account, backed by the
`require_admin` dependency used throughout `api/admin.py`.

## Deploying to production

A few things that only apply once `APP_ENV=production`:

- `MPESA_CALLBACK_URL` and the B2C result/timeout URLs must be real public HTTPS
  URLs — Safaricom will refuse to call back to `localhost` and the app itself
  refuses to start with `MPESA_SHORTCODE=174379` (the sandbox test shortcode) once
  in production mode.
- Cookies are only marked `Secure` when running behind HTTPS (`COOKIE_SECURE`
  defaults to `true` in production) — serve the app over HTTPS (e.g. via an
  nginx/Caddy reverse proxy terminating TLS) before relying on this.
- `JWT_SECRET_KEY` must be a real, unique secret — the app refuses to start
  otherwise.
