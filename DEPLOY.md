# Putting Novus live

This takes about an hour the first time. You need accounts on Supabase,
Anthropic, Anam, Stripe and Vercel. Do everything in **test mode** first
(Stripe test keys, a test Supabase project), check a real call works end to
end, then repeat with live keys.

## 1. Supabase (database and logins)

1. Create a project at supabase.com. Pick the London (eu-west-2) region so
   student data stays in the UK.
2. Open **SQL Editor** and run every file in `supabase/migrations/` **in
   number order**, one at a time: `0001_init.sql` through
   `0011_stripe_statuses.sql`.
3. **Authentication > URL Configuration**: set **Site URL** to your live
   address (`https://novustutor.com`) and add
   `https://novustutor.com/auth/callback` under **Redirect URLs**. For local
   testing also add `http://localhost:3000/auth/callback`.
4. **Authentication > Providers > Email**: keep **Confirm email** on for the
   live site.
5. Copy from **Project Settings > API**: the Project URL, the `anon` key and
   the `service_role` key. The service role key is secret.

### Emails (needed before real students sign up)

Supabase's built-in email sender is for testing only: it sends just a couple
of emails an hour, and only to people on your Supabase team. Sign-up
confirmations and password resets won't reach students without your own
sender.

1. Create a free account with an email sender such as Resend (resend.com),
   add your domain, and follow its steps to verify it.
2. In Supabase, **Authentication > Emails > SMTP Settings**: turn on
   **Enable custom SMTP** and enter the sender's SMTP details. Use a sender
   like `Novus <hello@mail.novustutor.com>`.
3. Still under **Authentication > Emails**, open **Templates** and change the
   link in two templates as below. This sends people to Novus's own
   confirm page, where the link is only used when they press **Continue**.
   That stops email apps that scan links from using them up ("link expired"),
   and the links work in any browser.

   Ready-made, branded templates are in `supabase/email-templates/`:

   | Supabase template | Subject | Paste in the contents of |
   | --- | --- | --- |
   | **Reset password** | Reset your Novus password | `reset-password.html` |
   | **Confirm signup** | Confirm your email for Novus | `confirm-signup.html` |

   For each one, set the **Subject**, switch the body to **Source** (HTML)
   if there's a choice, delete what's there, paste the whole file in, and
   **Save**.

   These use the **Site URL** from step 3 above, so make sure it matches the
   address you're testing on (`http://localhost:3000` when testing on your
   laptop, `https://novustutor.com` once live).

## 2. Anthropic

Create an API key at console.anthropic.com and add some credit. Set a monthly
spend limit under **Billing** so a bug can never run up a big bill.

## 3. Anam (the avatar)

In the Anam dashboard, create an API key and copy the avatar ID and voice ID
you want to use.

## 4. Stripe (payments)

1. In **Product catalogue**, create three products (Bronze, Silver, Gold),
   each with a **monthly recurring** price: £20, £40 and £60. Copy each
   price ID (`price_...`).
2. **Developers > Webhooks > Add endpoint**:
   - URL: `https://novustutor.com/api/billing/webhook`
   - Events: `checkout.session.completed`, `customer.subscription.created`,
     `customer.subscription.updated`, `customer.subscription.deleted`,
     `invoice.payment_failed` (puts failed payments in Admin > Error log)
   - Copy the signing secret (`whsec_...`).
3. **Settings > Billing > Customer portal**: turn it on so students can
   cancel or change plan themselves.

## 5. Vercel (hosting)

1. At vercel.com, **Add New > Project** and import the `sjw2323/novus` GitHub
   repo. Vercel detects Next.js automatically.
2. Under **Environment Variables**, add every variable from `.env.example`
   with your real values.
3. Deploy. Then add your own domain under **Settings > Domains**, and update
   the Supabase redirect URLs and Stripe webhook URL to match it.

## 6. Make yourself an admin

Sign up on the live site with your own email, then run this in the Supabase
SQL Editor (with your email in place of the example):

```sql
update profiles set is_admin = true
where id = (select id from auth.users where email = 'you@example.com');
```

The **Admin** link then appears in the app's top bar.

## 6b. The back office

- Lives at `novustutor.com/admin`, and at `admin.novustutor.com` once that
  domain is added in **Vercel > Project > Settings > Domains** (Vercel runs
  the DNS, so it connects by itself).
- The first visit asks you to scan a QR code with Google Authenticator; after
  that every new login asks for the 6-digit code.
- **Lost your phone?** In Supabase, open **SQL Editor** and run
  `delete from auth.mfa_factors where user_id = (select id from auth.users where email = 'you@example.com');`
  then log in again and scan a fresh QR code.
- Discount codes are made in Stripe from Admin > Discounts; checkout shows a
  "promo code" box automatically.

## 7. Check it works

- [ ] Sign up, confirm the email, and land on the dashboard.
- [ ] Log out, use **Forgot password**, open the email and press
      **Continue**: you can set a new password and log in with it. Try it
      once with the link opened on your phone, too.
- [ ] Start the free trial call: the tutor should greet you first, by name.
- [ ] Talk over the tutor mid-sentence: it should stop and listen.
- [ ] Pause mid-sentence for a second: it should wait, not jump in.
- [ ] Subscribe with Stripe's test card `4242 4242 4242 4242`: your plan
      shows on the dashboard and profile.
- [ ] Have a short paid call, hang up, then check **Flashcards** (Silver and
      Gold) and that the dashboard shows topic mastery.
- [ ] Close the tab mid-call, reopen the dashboard: the call shows as
      completed, not active.
- [ ] Open **Profile > Manage billing** and cancel: the plan updates.

## Tuning the conversation

- **Tutor replies too slowly:** set `TUTOR_MODEL=claude-haiku-4-5` in Vercel
  for faster, slightly less thorough replies.
- **Tutor cuts students off:** lower `ANAM_END_OF_SPEECH_SENSITIVITY`
  (try `0.25`). **Waits too long:** raise it (try `0.5`).

Redeploy after changing a variable for it to take effect.
