# CallLedger

SEBI-registered research analysts write stock calls with their own Claude. CallLedger lets them edit and publish the call, checks the price every trading day, emails their clients, and keeps a dated record.

There is no AI in this app and no AI key.

## Put it live

You need Node 20 or newer, a free Vercel account, and a Gmail account with 2-step verification.

1. Open a terminal in this folder and run:

       npx vercel login
       npx vercel link

   Accept the default answers. This creates the project.

2. On vercel.com open the project, go to **Storage**, create a **Neon** Postgres database (free plan) and connect it to this project. Pick a US East region if asked. This adds `DATABASE_URL` for you.

3. Create a Gmail app password at https://myaccount.google.com/apppasswords

4. Run this to make your settings:

       node -e "const r=()=>require('crypto').randomBytes(24).toString('hex');console.log('SESSION_SECRET='+r()+'\nCRON_SECRET='+r()+'\nDEMO_PASSWORD='+r().slice(0,12)+'\nSMTP_USER=you@gmail.com\nSMTP_PASS=your-app-password')"

   Replace the last two values with your own. In the Vercel project open **Settings, Environment Variables**, and paste all the lines into the first name box. Save. Keep a copy of `DEMO_PASSWORD`.

5. Run:

       npx vercel --prod

6. Open the short production address, such as `your-project.vercel.app`. The long address with random letters may ask visitors to log in to Vercel. Log in with username `demo` and your `DEMO_PASSWORD`.

The tables are created the first time the app opens.

## Connect it to Claude

1. In CallLedger open **Connect Claude** and copy the MCP link.
2. In Claude open Customize, then Connectors, and add a custom connector. If it asks for a type, pick Web.
3. Name it CallLedger, paste the link and add it. Leave the login fields empty.
4. Start a new chat with CallLedger switched on and send:

   > Draft a BUY call on HDFC Bank in CallLedger. Check the price first, then ask me for my entry, target, stop and reasons.

Claude's free plan allows one custom connector.

## What Claude can do

| Action | What it does |
|---|---|
| get_price | Latest price and 1 year high and low |
| create_draft | Saves a new call as a draft |
| update_draft | Changes a draft |
| list_calls, get_call | Reads calls and their history |

Claude cannot publish, and it cannot change a published call. The analyst does that in the app.

## How a call closes

- The price check runs at about 5 pm India time, Monday to Friday. "Check prices now" runs it by hand.
- It uses each day's high and low, starting the day after the levels were set. On the first day it uses only the latest price.
- If one day touches both the target and the stop, the stop counts.

## Known limits

- Prices come from Yahoo Finance's public chart feed. That is fine for a demo. A paid product needs a licensed feed.
- A stock split after publishing would need the levels changed by hand.
- The MCP link holds a private key, so treat it like a password. Sign-in through OAuth is the next step.
- There is no sign-up page, and each analyst can have 20 clients.
- Vercel's free plan is for non-commercial use. Move to a paid plan before charging anyone.
