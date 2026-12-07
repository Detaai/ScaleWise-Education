# ScaleWise Education CMS

## Website homepage administration

The browser admin at `/admin` offers **Edit homepage**, **Show or hide pages**, and **Private files**
using Supabase Auth.
Save a private draft, preview the last saved draft, and publish it when ready.
The same admin also has private file storage for approved administrators.
Other pages, bookings, and the Flask animal-record tools have not been migrated.
The older Node CMS below is separate and does not share this homepage data.

Setup:

1. Run the sibling `Server/database/homepage_supabase.sql` in the Supabase SQL
   Editor, followed by `server/supabase-web-admin.sql`. If the first script is
   run again, reapply the second script to restore browser-admin photo access.
2. Run `server/supabase-records-storage.sql` to create the private records bucket
   and administrator-only policies, then `server/supabase-menu-settings.sql` to
   set up the public menu settings and admin-only updates.
3. Create an account in Supabase Authentication and explicitly grant it access
   by inserting its user ID into `public.scalewise_admins` in the SQL Editor.
   Authentication alone does not grant administrator access. Keep service-role
   keys private and never put them in the website.
4. Run `npm ci` and `npm run build`, then serve the site over HTTP. Locally,
   open `/admin` or `/admin/index.html`. For GitHub Pages, the Actions workflow
   builds the admin bundle; deploy these changes before using `/admin` online.
   Set Pages **Source** to **GitHub Actions**.

The browser session lasts until sign-out or the browser session ends. Photo
replacements remain in storage; this editor does not delete old uploads.
The Flask app's backups do not include Supabase data or photos: arrange separate
Supabase backups. Publishing changes Supabase content, not the deployed files.
The separate Flask editor can still manage the same homepage using its server
credentials; see its README for details.

Open **Private files** in the admin to upload, view, download, rename,
and delete files. All approved administrators have access. Files are limited to
50 MB each; images and PDFs can be viewed in the browser, and other file types
can be downloaded. Files here are separate from homepage photos and the Flask
app's local uploads; existing files are not automatically copied. Deletion is
permanent. Supabase storage requires its own backup strategy.

Use **Show or hide pages** to choose which existing links appear in the main
menu. Saving applies the choice when visitors load or return to a page. Hidden
pages remain accessible by direct link and may still be linked elsewhere;
this is not a privacy or access-control feature. Adoptions is hidden by default
on a new setup; check it to show the link in the menu.

This project now runs as a Node.js/Express site with a SQLite-backed admin CMS.
The original HTML pages were imported into `data/scalewise.db`, while the
original files are preserved in `legacy-static-backup/`.

## Run locally

1. Install Node.js 22.13 or newer (the server uses Node's built-in SQLite module).
2. Copy `.env.example` to `.env`.
3. Set a strong `SESSION_SECRET`, `ADMIN_USERNAME`, and `ADMIN_PASSWORD` in
   `.env` before the first start.
4. Install dependencies:

   ```powershell
   npm.cmd install
   ```

5. Start the server:

   ```powershell
   npm.cmd start
   ```

Open `http://localhost:3000/` for the public site and
`http://localhost:3000/admin/login` for the CMS.

The initial admin account is created only when the SQLite database is first
created. Change its password immediately from **Admin > Account**.

## CMS features

### Public-page design

`css/site-theme.css` gives public pages the approved forest-green and gold
design, solid-green title panels, rounded cards, and consistent buttons.
The faded photo behind the opening text is reserved for the home page.
It is loaded by the static public pages and the CMS renderer, and exported
with publish packages. Admin layouts do not load it. Home-specific styling
lives in `css/home.css`; the approved home content is also stored in the CMS.

The crew cards use `js/home.js` to select a photo on each page load or
back/forward return, never on a timer. Each card stays matched to the animal
folder in its original image path, and avoids the previous visit's photo when
another is available. Add photos to `images/round-about/Animal 1/` (Charlie) or
`images/round-about/Animal 2/` (Mystery). Filenames can vary and numbering can
have gaps; PNG, JPG, JPEG, WebP, and GIF files are discovered automatically.
For Live Server development, run `npm.cmd run dev:photos` alongside Live Server.
It scans the folders every second and updates the generated photo list when
photos are added, renamed, or deleted. Refresh the page to see a new selection;
the watcher does not rotate photos while you are viewing the page.
Do not edit `images/round-about/manifest.json` manually.
The list is also regenerated automatically by `npm.cmd start`, `npm.cmd run build`,
`npm.cmd pack`, and the CMS publish-package export. For a static deployment,
run `npm.cmd run build` before uploading and include the generated manifest
alongside the photos. A deployed static site cannot discover files added after
the build without rebuilding and uploading the updated list.
For GitHub Pages, `.github/workflows/pages.yml` scans the photo folders and
deploys the static site on every push to `main`. In the repository's
**Settings > Pages > Build and deployment**, set **Source** to **GitHub Actions**
(instead of **Deploy from a branch**) to use this workflow. Push the workflow,
generator, and photos together. The workflow installs dependencies and builds
the admin bundle automatically; manual photo-list updates are not needed.
The Node CMS, database, and private
adoption uploads are not included in the generated Pages artifact.
An animal with only one photo keeps that photo. CMS and published pages also
support this behavior when their saved home content includes the crew cards;
editing `index.html` does not automatically update saved CMS content.

### Test home page

Open `http://localhost:3000/test-home.html` while the server is running to preview
the experimental home page. Edit `test-home.html` for content and
`css/test-home.css` for design changes; leave the shared `css/style.css`,
`js/script.js`, and animal images unchanged when experimenting.
The approved home-page design lives in `css/home.css`, which the test stylesheet
imports. Future experiments should use overrides in `css/test-home.css` without
editing `css/home.css`. The main page does not load the test stylesheet.
The test page is not linked from public navigation or included in the static
publish package. It requests search engines not to index it, but is not
password-protected. Approved changes must be applied to the main home page
separately; there is no automatic promotion.

- Edit page title, metadata, navigation label, and navigation order.
- Edit migrated page content as raw HTML blocks.
- Add, edit, delete, and reorder page-builder sections.
- Add hero banners, card grids, FAQ lists, image grids, and call-to-action bands.
- Upload images to `images/uploads/` and use their generated path in an image grid.
- Create and delete additional pages.
- Session-based admin login with bcrypt password hashing.
- Local PowerPoint library with an optional in-browser ONLYOFFICE viewer.
- Adoption portal with searchable animal listings, private enclosure-photo applications, tracking-code status lookup, and administrator listing/status management.

The public site keeps the original `.html` URLs, including `/index.html`, so
existing links continue to work. Pages are rendered dynamically from SQLite on
each request.

## Production notes

- Use a persistent filesystem for `data/scalewise.db`, `data/adoption-uploads/`, `images/uploads/`, and `images/adoptions/`.
- The adoption portal's applications and status lookup require the Node/SQLite server. The static GitHub Pages ZIP cannot receive applications or provide application-status lookups.
- Set `NODE_ENV=production`, a long random `SESSION_SECRET`, and a strong
  initial admin password.
- Put the Node process behind HTTPS and a reverse proxy such as IIS, nginx, or
  a managed Node host.
- The default Express session store is suitable for local development only.
  Use a persistent session store before running multiple production instances.
- Back up the SQLite database and uploaded images together.

Run the built-in smoke tests with:

```powershell
npm.cmd test
```

## In-browser PowerPoint viewer

The local admin can store `.ppt` and `.pptx` files under **PowerPoints**. To
open them inside the browser instead of launching the desktop app, install
Docker Desktop and start the included ONLYOFFICE container from the project
folder:

```powershell
docker compose -f docker-compose.onlyoffice.yml up -d
```

Then start the CMS and open **Admin > PowerPoints**. The presentation engine
is local and the original files remain outside the GitHub Pages publish
package.
