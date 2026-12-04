# ORENTA website

A component-based homepage built with HTML, CSS and vanilla JavaScript.

## Company services

ORENTA provides:

- Warehousing
- Distribution
- Freight forwarding
- Last-mile delivery

ORENTA's leadership brings 20 years of logistics experience.

## Confirmed freight coverage

### Air freight

ORENTA provides worldwide air cargo service, loading customers' goods for
transportation from any location to destinations around the world. Specific
air freight origin and destination routes have not yet been provided.

### Sea freight

Confirmed shipping origins:

- China
- India
- Dubai, United Arab Emirates

Confirmed destinations:

- Rwanda
- Bukavu, Democratic Republic of Congo
- Goma, Democratic Republic of Congo
- Uganda

The origin and destination lists are documented separately; no additional
locations or specific origin-to-destination pairings are assumed.

## Contact and quote requests

The cargo tracking card looks up shipment records through a Supabase Edge
Function. Customer and cargo details stay in a private database table; the
lookup function returns only the tracking status, route, dates and event
timeline. This is status tracking, not live GPS tracking. ORENTA staff update
shipment milestones through the private staff dashboard at
`/SHANANA-Cargo-Website/admin.html`.

When a customer submits the quote form, the server creates a reference in the
format `ORIGDEST-RANDOM`, where `ORIG` and `DEST` are the two-letter ISO country
codes and `RANDOM` is a cryptographically generated suffix. For example,
China-to-Uganda would begin `CNUG-`. The site then shows the reference and
offers a prefilled WhatsApp message for the customer to review and send.

The quote form requires customer consent before sending request details to the
private database. If the backend has not been configured or is unavailable,
the site does not claim to save the request or issue a tracking code; it offers
the WhatsApp contact flow instead.

## Set up secure cargo tracking

The website is static, so it cannot safely store shipment data or generate
private tracking codes by itself. A Supabase project provides the private
database and server-side Edge Functions. Create the project in an ORENTA-owned
Supabase account; never share its service-role key in chat or commit it to Git.

1. Install the Supabase CLI, create a project, then link this repository:

   ```powershell
   supabase login
   supabase link --project-ref YOUR_PROJECT_REF
   ```

2. Push the database migrations and deploy the server functions:

   ```powershell
   supabase db push
   supabase functions deploy create-shipment-request
   supabase functions deploy track-shipment
   supabase functions deploy manage-shipments
   ```

3. Configure the allowed website origins for the functions. Include the
   production origin and the local origin used during development:

   ```powershell
   supabase secrets set "ALLOWED_ORIGINS=https://edisonshema25eba-hash.github.io,http://localhost:5500,http://127.0.0.1:5500"
   ```

4. In `js/supabase.js`, set `SUPABASE_URL` to the project URL and
   `SUPABASE_PUBLISHABLE_KEY` to the project's publishable key. The browser
   sends it only as an `apikey` header. It is not a service secret; database
   row-level security denies direct table access. The service-role key must
   remain server-side in Supabase and must never be copied into this repository.

5. Configure staff access in Supabase:

   - In **Authentication → Users**, create an account for each staff member.
     Verify the email address and add its address to the staff allowlist below.
   - Disable public sign-ups in **Authentication → Settings** so staff accounts
     can only be created by an administrator.
   - In **Authentication → URL Configuration**, set the production site URL and
     allow the full staff dashboard URL as a redirect URL:
     `https://edisonshema25eba-hash.github.io/SHANANA-Cargo-Website/admin.html`.
     Add the local dashboard URL too if you test password recovery locally.
   - To deliver password reset messages reliably, configure a sender and
     credentials under **Authentication → SMTP Settings**. The built-in email
     service is rate-limited and may not deliver to arbitrary addresses. Check
     the Supabase Auth logs and the recipient's spam folder if a reset message
     does not arrive.
   - Set the comma-separated email allowlist as an Edge Function secret:

     ```powershell
     supabase secrets set "ADMIN_EMAILS=manager@example.com"
     ```

     Only verified accounts on this list can access shipment records. Never
     put this allowlist or a password in frontend code.
   - Staff can use **Forgot your password?** on the staff sign-in page to
     request a reset email. If email delivery is not configured, an
     administrator can set a new password for the staff account in
     **Authentication → Users**.

6. Publish the site from the `edison-work` branch. Staff can open
   `https://edisonshema25eba-hash.github.io/SHANANA-Cargo-Website/admin.html`,
   sign in, search shipments, and save status, location, delivery-date, and
   timeline-note updates. Notes are shown to customers who have the tracking
   code, so do not include private details.

The staff dashboard reads the real private `shipments` table through the
authenticated `manage-shipments` Edge Function. Updates are validated on the
server and appended atomically to the event timeline; the browser never gets
the service-role key or direct table access. The Supabase Table Editor remains
available as a technical fallback.

The Edge Functions validate submitted values, generate unique references with
secure random bytes, and access the shipment table with the server-only
service-role key. Row-level security is enabled with no public table policies.
Do not treat the route prefix as secret; the random suffix is what makes a
reference difficult to guess.

The two functions are public endpoints because customers do not sign in.
They never expose the service-role key or direct table access; tracking returns
only the limited public shipment fields. CORS restricts browser origins but is
not authentication, so add the anti-abuse protection below before wide public
use.

The tracking form can be previewed before the backend is configured, but it
will clearly report that online tracking is unavailable. The quote form keeps
the WhatsApp fallback; it does not claim that a request was stored or assign a
tracking code until the backend returns successfully.

Public submissions are still open to automated spam. Before advertising the
form widely, add a challenge such as Cloudflare Turnstile or server-side
rate-limiting to the request function.

Published contact details:

- Phone and WhatsApp links connect to ORENTA's contact number; only icons are
  displayed on the site.
- Email: `orenta09@gmail.com`
- Office: Sukisa Business Center, 6th Floor, near Makuza Plaza, KN 2 St,
  Kigali, Rwanda
- Delivery availability: 24/7
- Office visits: working days during office hours

The website is currently hosted on GitHub Pages as a preview. A branded domain
has not yet been provided or configured.

## Run locally

The page uses `fetch()` to load its HTML components, so serve the project over
HTTP instead of opening `index.html` directly with `file://`.

With Python installed, run this command from the project folder:

```powershell
python -m http.server 5500
```

Then open <http://localhost:5500/>. VS Code Live Server is also suitable.

## Share the development preview

The `edison-work` branch is published automatically with GitHub Pages:

<https://edisonshema25eba-hash.github.io/SHANANA-Cargo-Website/>

After pushing changes to `edison-work`, wait for the **Deploy website to GitHub
Pages** workflow to finish before sharing the updated preview.

## Project structure

- `index.html` contains the document shell and the ordered component containers.
- `components/` contains the independent HTML sections.
- `supabase/migrations/` defines the private shipment database table.
- `supabase/functions/` contains server-side request creation and tracking
  lookup functions.
- `js/supabase.js` contains the public project URL/key configuration and
  invokes the Edge Functions; never put the service-role key here.
- `components/partner.html` lists confirmed freight locations, flags and
  worldwide air-freight availability.
- `components/contact.html` provides contact details and a WhatsApp quote
  request form.
- `css/style.css` defines shared styles and imports each section stylesheet.
- `css/` contains the styles for individual components, including
  `css/contact.css`.
- `js/components.js` fetches the component HTML and starts the page after all
  components load.
- `js/main.js` initializes page behavior, the shipment request form and the
  interactive sea/air route preview. Sea route selections are illustrative;
  confirm exact origin and destination pairings with ORENTA.
- `js/navigation.js` handles the responsive navigation menu.
- `Assets/` contains the existing project images and other assets.

## Add a component

1. Add the section markup in `components/your-section.html`.
2. Add its styles in `css/your-section.css`.
3. Import the stylesheet in `css/style.css` with
   `@import url("your-section.css");`.
4. Add `<div data-component="components/your-section.html"></div>` to
   `index.html` where the section should appear.

The component loader automatically fetches every element with a
`data-component` attribute.

## Flag icon attribution

The local country flag SVGs and country-picker flag images are provided by
[FlagCDN](https://flagcdn.com/) and are based on vector files from Wikimedia
Commons. FlagCDN requests a backlink to [Flagpedia](https://flagpedia.net/).

The quote form's country names and ISO codes are adapted from
[umpirsky/country-list](https://github.com/umpirsky/country-list) and provided
under its MIT license in `licenses/umpirsky-country-list-MIT.txt`.

## Repository workflow

This project is part of the collaborative SHANANA Cargo Website repository.
The [reference website](https://grandlacs-logistics.com/) is listed in the
repository's original project notes.

Team branches:

- `main`: stable production version.
- `dev`: integration and testing branch.
- `john-work`: John's development branch.
- `edison-work`: Edison's development branch.
- `member3-work`: third member's development branch.

Each member works on their own branch and submits completed work to `dev`
through a pull request. After testing and review, approved changes can be
merged into `main`.
