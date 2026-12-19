# Mail relay (Google Apps Script)

Tandem sends invite and password-reset emails through a small Google Apps Script web app that runs
in **your** Google account and sends from **your** Gmail. It's free, needs no card and no domain.
A personal Gmail account can send to about **100 recipients a day**, plenty for two people.

The API calls the relay over HTTPS with a secret token. Without the right token the relay refuses
to send. This takes about 10 minutes, once.

> You'll create one secret here: the **relay token**. Treat it like a password. Never commit it,
> never paste it in chat or in an issue. It goes in exactly two places: the script's Script
> Properties and the `MAIL_RELAY_TOKEN` variable in Render.

## 1. Create the token

On your computer, in a terminal:

```bash
openssl rand -hex 32
```

It prints 64 characters. Keep that window open; you'll paste it twice below.

## 2. Create the script

1. Sign in to the Gmail account the emails should come **from**.
2. Open <https://script.google.com> and click **New project**.
3. Click **Untitled project** at the top and rename it to `Tandem mail relay`.
4. In the editor, select everything in `Code.gs` and delete it.
5. Paste the full contents of [`Code.gs`](Code.gs) from this folder. Click **Save** (the disk icon).

## 3. Store the token in Script Properties

1. Click the gear icon (**Project Settings**) on the left.
2. Scroll to **Script Properties** and click **Add script property**.
3. Property: `RELAY_TOKEN`. Value: the 64-character token from step 1.
4. Click **Save script properties**.

## 4. Allow it to send email

1. Go back to the editor (the `< >` icon on the left).
2. In the function menu at the top choose `checkSetup`, then click **Run**.
3. Google asks for permission. Click **Review permissions**, choose your account.
   You may see "Google hasn't verified this app": click **Advanced**, then
   **Go to Tandem mail relay (unsafe)**. It's your own script, so this is expected.
4. Allow **Send email as you**.
5. The execution log should show `RELAY_TOKEN set: true` and the number of emails left today.

## 5. Deploy it as a web app

1. Click **Deploy ▸ New deployment**.
2. Click the gear next to **Select type** and choose **Web app**.
3. Description: `Tandem relay`.
4. **Execute as: Me** (your account sends the email).
5. **Who has access: Anyone**. The API isn't signed in to Google, so this must be "Anyone"; the
   token is what protects it.
6. Click **Deploy** and copy the **Web app URL**. It looks like
   `https://script.google.com/macros/s/<long id>/exec`.

## 6. Put the values in Render

In the Render dashboard, open the `tandem-api` service ▸ **Environment** and set:

| Variable | Value |
|---|---|
| `MAIL_TRANSPORT` | `apps-script` (already set by `render.yaml`) |
| `MAIL_RELAY_URL` | the Web app URL from step 5 |
| `MAIL_RELAY_TOKEN` | the token from step 1 |

Save. Render redeploys the API.

## 7. Check it

Open the app, sign out, and use **Forgot password** with your own email. The email should arrive
within a minute (check spam the first time and mark it "Not spam").

If nothing arrives, open the Render logs and search for `Mail relay`. The log says why, without
showing the token or the address:

| Log says | Fix |
|---|---|
| `unauthorized` | `MAIL_RELAY_TOKEN` in Render differs from `RELAY_TOKEN` in Script Properties. |
| `relay_not_configured` | `RELAY_TOKEN` is missing or shorter than 32 characters. |
| `quota_exceeded` | Gmail's daily limit was reached. It resets within 24 hours. |
| `unexpected response` | The URL is wrong, or access isn't **Anyone**. Redeploy (step 5). |
| `TimeoutError` | Google was slow. Try again; the user can request a new email. |
| `TypeError (ENOTFOUND)`, `TypeError (ECONNREFUSED)` or another `TypeError (…)` | The API couldn't reach the relay. Check that `MAIL_RELAY_URL` is the full `https://script.google.com/macros/s/…/exec` URL with no typo. |

In the script editor, **Executions** (the list icon on the left) shows each call and any error.

## Changing the script or the token

- **New token:** create one (step 1), update `RELAY_TOKEN` (step 3) and `MAIL_RELAY_TOKEN` in Render.
- **Edited `Code.gs`:** **Deploy ▸ Manage deployments**, edit (pencil) the existing deployment,
  set **Version: New version**, **Deploy**. The URL stays the same. (A *new* deployment gets a new
  URL, which you'd then have to copy into Render again.)

## What the relay accepts

`POST` JSON `{ "token", "to", "subject", "html", "text" }`:

- `token` must equal `RELAY_TOKEN` (compared in constant time).
- `to` must be exactly one email address.
- `subject` up to 200 characters; `html` and `text` up to 100,000 characters each.

It answers `{ "ok": true }` or `{ "ok": false, "error": "<code>" }`. Apps Script replies with a
redirect to the result; the API follows it. Error codes never include the address.
