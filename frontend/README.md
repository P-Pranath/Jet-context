# JetContext frontend

## Run locally

Use Node.js 22.13+ and start the [FastAPI backend](../backend/README.md) on port 8000. From `frontend/`, copy `.env.example` to `.env`. Fill in the Supabase project URL and one public key. Leave `VITE_API_URL` empty to use the Vite development proxy.

```sh
npm ci
npm test
npm run dev
```

Open [localhost:5173](http://localhost:5173). Allow both `http://localhost:5173/login` and `http://localhost:5173/reset-password` in Supabase Auth for local testing.

## Deploy to Vercel

Use `frontend` as the root directory, Vite as the framework, `npm run build` as the build command and `dist` as the output. Set these variables for **Production** and any **Preview** environments you use.

| Variable | Value |
| --- | --- |
| `VITE_SUPABASE_URL` | The active project's HTTPS origin, without `/auth/v1` |
| `VITE_SUPABASE_PUBLISHABLE_KEY` | The project's public publishable key. For legacy projects use `VITE_SUPABASE_ANON_KEY` instead. |
| `VITE_API_URL` | The deployed FastAPI HTTPS origin, without `/api` |

All `VITE_` values are public. Keep the service role key, JWT secret, database credentials and model keys on the backend.

In Supabase Auth, enable email sign-in and new registrations. Set the site URL to `https://jetcontext.vercel.app` and allow `https://jetcontext.vercel.app/login` for confirmations and `https://jetcontext.vercel.app/reset-password` for password recovery. Rebuild after changing Vercel variables. Vercel builds check configuration and request public Supabase Auth settings. A rejected key stops the build. Check build warnings for unreachable projects or disabled email signup.

## AI settings

Deploy the [updated backend](../backend/README.md#upgrading-an-existing-deployment) first. Never configure an AI provider key in Vercel. Chat requires a personal key and a text chat model selected after sign-in. Users can skip setup to inspect CSVs. Refreshing, disconnecting or signing out clears the key. Do not paste a key into a question or CSV.

## Signup and email delivery

1. In Supabase Authentication, enable email signup and **Confirm email** if you want a confirmation link. With confirmation disabled, a successful signup signs the user in immediately.
2. For public signups, configure [custom SMTP](https://supabase.com/docs/guides/auth/auth-smtp) in Supabase with a verified sender. The built-in sender is restricted to project team members. Keep SMTP credentials out of Vercel frontend variables.
3. Under **Confirm signup**, set the subject to **Confirm your JetContext email** and use [the confirmation template](./emails/confirm-signup.html). Keep `{{ .ConfirmationURL }}` as the link target.
4. Test with a fresh address. If no email arrives, check Supabase Auth logs at the signup time for provider errors or rate limits, then check the SMTP provider for delivery, suppression or bounce events. Successful HTTP responses alone cannot establish delivery. Existing accounts may get a deliberately ambiguous signup response. Use sign-in, resend or password recovery as appropriate.

## Password recovery

In Supabase Auth, open the **Reset password** email template. Set the subject to **Reset your JetContext password** and paste [the template](./emails/reset-password.html) into the body. Keep `{{ .ConfirmationURL }}` intact so Supabase verifies the one-time link before redirecting. Vercel does not publish email templates.

After deployment, request a fresh link from [Forgot password](https://jetcontext.vercel.app/forgot-password). Open it in a separate browser and confirm it shows **Choose a new password**. Save the new password, sign out and test a fresh sign-in. Opening the same email link again should offer a new reset request.

## Check a deployment

1. Open [login](https://jetcontext.vercel.app/login). In browser Network, signup should contact `/auth/v1/signup` and login should contact `/auth/v1/token` on your Supabase project. For **Failed to fetch**, check that the project is active and the request hostname matches the project URL. For **Invalid API key**, check that the public key belongs to that project.
2. Confirm the email if prompted. The dashboard should load `/api/datasets` from FastAPI. If it fails, check the backend's `/health` response, database migration and matching Supabase settings.
3. Upload the [sample CSV](../README.md#try-a-three-row-csv), verify its profile, ask both questions and reload the chat to check history. Sign out and verify the dashboard redirects to login.
