# Changelog

Versions follow `<version>.<plan>.<ticket>`: one patch version per Jira ticket.

## 1.2.12 — 2027-01-01

- The server can now save the settings of a CV in PDF (title, phone number and up to 6 projects) and serve the CV in French or English, through `/api/portfolio/cv`. No page of the dashboard uses it yet. The privacy page describes these settings, which are part of the account export. This version has a database migration.

## 1.2.11 — 2027-01-01

- Groundwork for the CV in PDF: each template now gives the CV its own style (place of the name, section headings, rules, spacing and where the accent colour goes), with the colours and fonts of the portfolio, always readable on a white page. The text is the same whatever the template. No page uses it yet.
- The CV in PDF now writes in full the letters that the chosen font lacks, such as Ł or the Vietnamese ones, instead of dropping them or their accents.

## 1.2.10 — 2027-01-01

- Groundwork for a CV in PDF made from the portfolio: the server can now write one on one or two A4 pages, in French or English, with text that applicant tracking systems read in order, and it says what it had to leave out. No page uses it yet.

## 1.2.9 — 2026-12-31

- After importing a CV, the new `/cv-import` page of the dashboard compares the proposal with the portfolio. Nothing is chosen in advance: profile, path and skills are kept or replaced, links and projects are added one by one, and values to check are marked. A published portfolio is changed only after a confirmation, and the previous version can be restored for 7 days. For 24 hours you can come back to the proposal without sending the CV again.

## 1.2.8 — 2026-12-31

- Administrators: when CV import is configured, the administration page shows how many CV imports this server sent to the AI today, failed ones included, and how many neurons they used, against the daily limits. The figures start again at 00:00 UTC.

## 1.2.7 — 2026-12-31

- When CV import is configured, the home page of the dashboard has an « Importer un CV » button. The CV is sent only after the student agrees that its text goes to Cloudflare Workers AI. The proposal is kept for 24 hours and the portfolio is left unchanged: no screen shows or applies the proposal yet.

## 1.2.6 — 2026-12-30

- Groundwork for importing a CV in PDF: the server can now apply a proposal to the portfolio, keeping or replacing each section and adding only the chosen links and projects, and go back to the previous content for 7 days. That previous content is part of the account export. No page uses it yet. This version has a database migration.

## 1.2.5 — 2026-12-30

- Tests: the check that the Tab key reaches the project on its full page now waits for the frame to take focus. It could fail when the project was busy.

## 1.2.4 — 2026-12-30

- When CV import is configured, the privacy page says what is sent to Cloudflare, what is kept and for how long. Without that configuration, nothing changes.

## 1.2.3 — 2026-12-30

- Groundwork for importing a CV in PDF: the server can now propose a portfolio from it, with the consent of the student, and keeps the proposal for 24 hours without changing the portfolio. One import per hour and per account, 100 per day in total. No page uses it yet. This version has a database migration.

## 1.2.2 — 2026-12-30

- Tests: the check that the notification of a template stays inside the screen no longer depends on how far the animations of the page have run. It failed on Arum, about one run in three.

## 1.2.1 — 2026-12-30

- Groundwork for importing a CV in PDF: the server can now read its text, with the e-mail address, the phone number and the links set apart. Nothing in the dashboard uses it yet.

## 1.2.0 — 2026-12-30

- Server settings for CV import with Cloudflare Workers AI: `CLOUDFLARE_ACCOUNT_ID`, `CLOUDFLARE_AI_TOKEN` and `CLOUDFLARE_AI_MODEL`, optional, all three or none. No page uses it yet. ⚠️ If your `.env` already has only some of them, the server no longer starts: set all three or remove them.

## 1.1.16 — 2026-12-29

- Feedback messages now carry the browser, with its major version, and the system they were sent with. The dialog shows both before sending, and the privacy page says so. The administration and the account export include them.

## 1.1.15 — 2026-12-29

- CI: the Chrome security tests of the templates run in one job per template, so the checks finish sooner.

## 1.1.14 — 2026-12-29

- New template, Arum, for Pro accounts: a large arum lily on a burgundy opening, the menu in a side column, leaf-shaped pictures and a path drawn as a growing stem. Its colours follow the chosen accent.
- Home page: Arum joins the templates of the example. The text now says that a playable project must be a 100% static web page, as on GitHub Pages, and that it runs without internet access.

## 1.1.13 — 2026-12-29

- New tab icon: the letter n sheltering an egg. The dashboard now has it too.

## 1.1.12 — 2026-12-29

- Dashboard home: after publication, the steps that are still to do stay listed until everything is done.

## 1.1.11 — 2026-12-29

- New home page: the example portfolio opens in a frame that you can browse, in each of the six templates, with a phone view on wide screens.
- The home page also shows the GitHub import, the two languages, the shared link, the free plan’s figures, frequent questions and a small game.
- Changing the template applies to the example only: `?template=` is still ignored on published portfolios.

## 1.1.10 — 2026-12-29

- The home page, the legal pages and the dashboard now have a share image, so a link to them shows a preview.

## 1.1.9 — 2026-12-29

- Templates neon, nuage, commit and bureau: a click anywhere on a project’s card opens the project, not only a click on its title.

## 1.1.8 — 2026-12-28

- Profile, path and skills pages: a new look, with the same possibilities as before and help texts that say what to write in each field.
- These three pages show a preview of your site, beside them on a wide screen and behind a button on a phone. It is refreshed at each save.
- While something is left to do, a button takes you to the next step: on the profile, after you save your name, headline and texts, once the headline is no longer the default one; on path and skills, after you add your first item.
- Projects, path and skills: a short message at the bottom of the screen confirms each item added, changed, moved or deleted.
- Profile links: “Move up” and “Move down” are now arrows, as in the other lists. Screen readers announce each move and removal.
- Production: the error tracker's container is named `bugsink`.

## 1.1.7 — 2026-12-28

- Projects and GitHub import: both screens take the new look, with the same possibilities as before.
- Projects: a preview of your site sits beside the list, shows your Projects page and is updated at each save. On phones it opens from a button above the list.
- Projects: the list says whether each project is playable or only a link, and when it has no thumbnail. The form that sends or replaces its files has a “Cancel” button.
- Projects, path and skills: “Move up” and “Move down” are now arrows, and the forms of these lists open in a framed card.

## 1.1.6 — 2026-12-28

- Appearance and publication: the page takes the new look, with the same settings as before, and the button to use next is the only one highlighted: save, publish or copy your link.
- Appearance and publication: on phones, the preview is at the top of the page, behind a button that shows it.
- Appearance and publication: a draft whose headline is still the default one now says so, with a link to your profile. You can publish anyway.

## 1.1.5 — 2026-12-28

- Legal notice, privacy and terms pages: the same colours and fonts as the dashboard, in light and dark, with an “On this page” list of their sections beside the text, above it on narrower screens. Their text has not changed.

## 1.1.4 — 2026-12-28

- Dashboard: the sign-in, portfolio creation, account, administration, “page not found” and error screens, the report page and the feedback window take the new look, with the same possibilities as before.
- Portfolio creation: a list at the top shows both steps and where you are.
- Report page: the form no longer moves down when the robot check appears.

## 1.1.3 — 2026-12-28

- Home: while your portfolio is not online, the home page now guides you step by step (profile, path, skills, projects, appearance, publication), shows what is done and puts forward the next thing to do. Only your name and your headline are needed to publish, and you can publish from there.
- Home: once your portfolio is online, the home page shows its address, a “Copy my link” button, a link to visit it and the views of the last 30 days.
- Preview: the home page shows a preview of your site. There and on the Appearance page, it starts in phone width on a narrow screen and can be opened in a new tab.

## 1.1.2 — 2026-12-28

- Dashboard: a new look in light and dark, with new colours, buttons, fields, notices, dialogs and switches.
- Dashboard: the navigation is now a side panel. On phones it opens from a “Menu” button in the top bar, and sign-out and the legal links are in it.
- Dashboard: new fonts, Familjen Grotesk and Instrument Sans, served by the dashboard itself.

## 1.1.1 — 2026-12-28

- Templates: four new free templates, Néon, Commit, Nuage and Bureau, each with its own pages, achievements page and unlock notification. ⚠️ Run the database migrations when updating (the server image does it when it starts).
- Templates: the Signature template is now reserved to Pro accounts. A portfolio that already uses it keeps it.
- Appearance: Figtree and Familjen Grotesk join the fonts you can choose.

## 1.0.0 — 2026-12-28

- First stable release: GitHub sign-in, the dashboard, two portfolio templates, playable projects, the public site, moderation and feedback, as detailed in the 0.x entries below. The production server is not set up yet.

## 0.6.10 — 2026-12-27

- Feedback: a “Send feedback” button on every page of the dashboard opens a form to write to the publisher. It shows what goes along with the message (the current page, your username and your e-mail address), and keeps your text if the sending fails.
- Administration: the administration page lists the feedback messages, those to handle first, with their author, date and page, and lets you mark them handled.

## 0.6.9 — 2026-12-27

- Feedback: the API now takes a message to the publisher from any signed-in account, with the dashboard page it is about (`POST /api/feedback`, 10 messages an hour), and administrators list the messages and mark them handled (`/api/admin/feedback`). ⚠️ Run the database migrations when updating (the server image does it when it starts).
- Privacy: feedback messages are included in your data download, erased with your account and described on the privacy page.

## 0.6.8 — 2026-12-27

- Error tracking: the server can now report its unexpected errors, with its version, to a Bugsink instance. Expected refusals (4xx and deliberate 503) raise nothing, and an event holds no error message, cookie, token, e-mail address, IP address or typed content. A loop of errors is limited, and a tracker that is down or not configured changes nothing for the application. ⚠️ Off by default: to turn it on, start Bugsink (`docker-compose.bugsink.yml` in production) and set `BUGSINK_DSN`, as described in `docs/deployment.md`.
- Reports: with error tracking on, a new report sends its number, its reason and a link to the administration page, once per portfolio or project that has no open report. The message and the address of the reporter are not sent.
- Privacy: when error tracking is on, the privacy page describes what is recorded, for how long, and names Discord as the service that carries the alerts.

## 0.6.7 — 2026-12-27

- Deployment: the site can now run in production behind a Cloudflare Tunnel. A change on `main` that passes every check is deployed automatically, and a version that does not answer is replaced by the last one that did, its database changes undone. Going back to an earlier version is a single command. The server, Cloudflare and GitHub settings are described in `docs/deployment.md`. ⚠️ On a production server, add to `.env` the variables of the “Production server only” block of `.env.example`, and set `TRUST_PROXY_HOPS=1` and `LEGAL_NETWORK_PROVIDER=Cloudflare`.
- Security: over HTTPS, the portfolios, the playable projects and the dashboard now tell browsers to keep using HTTPS.
- Security: the dashboard now loads only its own files, the portfolio preview and the Turnstile check.

## 0.6.6 — 2026-12-27

- Security: the dependencies, the Dockerfiles and both production images are now scanned for known vulnerabilities, leaked secrets and unsafe settings, on every change and once a week. A serious problem that has a fix stops the publication of the images.
- Security: CodeQL also analyses the code and the CI workflows, as long as the repository is public.
- Security: the dashboard image now declares the non-root user it already ran as.
- Security: both production images now update the Alpine packages of their base image when they are built, and the dashboard image runs nginx 1.30.9 without the unused nginx modules.

## 0.6.5 — 2026-12-26

- Administration: the page now counts the accounts at each step of the beta (sign-up, first publication, link shared) with the median delay since sign-up. “Link shared” means a click on “Copier mon lien”, and portfolios published before their publication date was recorded are counted but left out of the delay.
- Privacy: the date of your first click on “Copier mon lien” is now recorded with your portfolio, included in your data download, erased with your account and described on the privacy page. Nothing about visitors is collected. ⚠️ Run the database migrations when updating (the server image does it when it starts).

## 0.6.4 — 2026-12-26

- Registration is open to everyone with a GitHub account and a verified e-mail: the first sign-in creates the account. The home page and the sign-in page say so, and the sign-in page links to GitHub to create a GitHub account.
- Creating a portfolio now requires ticking “I am at least 15 years old and I accept the terms of use”. The date is recorded with your account, included in your data download, erased with the account and described on the privacy page.
- Whoever runs the site can close registration with the new `REGISTRATION` variable (`open` by default, `closed` to stop creating accounts). Existing accounts can still sign in. ⚠️ Any other value stops the server from starting: leave the variable unset, or set it to `open` or `closed`.
- Sign-in: after too many requests from one network, you now come back to the sign-in page with a message asking to try again in a minute, instead of a raw technical answer.
- API: `POST /api/portfolio` now requires `acceptsTerms: true`.

## 0.6.3 — 2026-12-26

- Projects: a playable project now has a full page of its own, `/<username>/projects/<slug>/play`, where it takes the whole screen under a thin banner with its name, a link to the portfolio, restart, full screen and report. The address can be shared, and the save is the same as on the project page.
- Projects: the project page offers “Open full page” and “Copy link”.
- Projects: opening the address of a project's files directly now leads to its full page instead of the project page.
- Projects: going back with the browser no longer risks overwriting a newer save with the one the project page started with.
- Security: on the full page a project cannot go full screen by itself, so it cannot hide the banner and pass for another page.

## 0.6.2 — 2026-12-26

- Achievements: each template now draws its own notification and cards.
- Signature: a locked card rises, flips over, then the emoji lands on it like a sticker; the emojis of locked cards show as silhouettes. With reduced motion, the unlocked card appears directly.
- Minimal: a flat notification and cards separated by thin rules.

## 0.6.1 — 2026-12-26

- Tests: an automated security suite tries every write route without a session, from another account and from another origin, compares the headers of each origin exactly, renders hostile content in a real browser, sends trapped archives, and checks that each security rule of the specification names a test.
- CI: the security suite runs as its own job.

## 0.6.0 — 2026-12-26

- Security: limits now follow what a request does. Signed-in requests are counted per account, so students behind the same school address no longer share a quota; public requests stay counted per address, and a missing or invalid session counts on the address without touching the account.
- Security: a write refused for its origin no longer uses up the limit of what it targets, such as reports or views, so another site cannot block them from a visitor's address.
- Security: the files of playable projects (6,000 requests a minute from one address) and previews (30 a minute) are now limited too.
- New thresholds: 60 sign-in requests a minute, 10 project uploads an hour, 30 GitHub imports an hour, 30 pictures an hour (avatar and project pictures together), 10 reports an hour and 120 views a minute. The full table is in the specification.
- Dashboard: after too many requests, the wait is given in seconds or in minutes, instead of a large number of seconds.
- API: a refused request answers 429 with the standard `Retry-After` header; the headers such as `Retry-After-signIn` are gone.
- Privacy: the legal pages now say the IP address is kept in memory and erased about an hour at most after your last request.

## 0.5.3 — 2026-12-25

- Portfolios: “Made with” at the bottom of every page is now a link to the product, in the language of the page.
- Accessibility: headings follow each other in order, project pictures have a text alternative, and the open menu keeps the keyboard focus. The default light accent of the Signature template is slightly darker, and a few texts are easier to read.
- Accessibility: when your system asks for less motion, the Signature template now stops its animations, which it used to keep.
- Phones and zoom: long words, long names and very full portfolios no longer push a page wider than the screen, and the project terminal fits its window.
- Loading: pages no longer jump while pictures, fonts and playable projects load, and pictures further down are loaded later.
- A portfolio with very little content no longer shows empty rows or a button to projects that do not exist, and its contact page says that no contact details were added. Project cards show eight technologies and count the others.
- The achievement notification moves to the top of the screen while a link of the footer has the keyboard focus, instead of covering it.

## 0.5.2 — 2026-12-25

- Dashboard: administrators get an Administration page listing the reports, filtered by status, each with its reason, date, target and the number of reports on that same target. Other accounts do not see it.
- Dashboard: an administrator can classify a report, suspend the reported portfolio with a reason that its owner will see, and lift a suspension.
- Dashboard: what a visitor or an owner typed is shown as plain text, never as a link. The reported pages open in a new tab, and a deleted target gets no link and no suspension, since its username may have been taken by someone else.
- API: each report now gives `targetReports`, the number of reports on the same target.

## 0.5.1 — 2026-12-25

- Visitors can report a portfolio or a project without an account, from a link at the bottom of every page. The form is in French and English: a reason, an optional message and an optional e-mail address.
- A report keeps the username, and the address and title of the project, so it can still be examined after they are deleted.
- Security: the report form is checked by Cloudflare Turnstile and takes 5 reports a minute from one address. Portfolios load nothing from Cloudflare.
- Privacy: the e-mail address only serves to answer about the report, is never shown to the person reported and is erased with the report, 30 days after it has been handled. The legal pages say what a report stores.
- API: the reports listed to administrators give the reporter's e-mail address, except to an administrator whose own portfolio is reported.
- ⚠️ Before updating a production server, set `TURNSTILE_SITE_KEY` and `TURNSTILE_SECRET_KEY` (a Turnstile widget restricted to the host of `APP_ORIGIN`), or it will not start. The database migration of this version must be applied: the server does it when it starts; otherwise run `pnpm --filter backend migration:run`.

## 0.5.0 — 2026-12-25

- Search engines can now find published portfolios: the site has a sitemap listing each published portfolio with its visible pages and projects, in their languages. Drafts, suspended portfolios, hidden pages and projects, the achievements page and previews are never listed. An unpublished portfolio leaves the sitemap within an hour.
- The dashboard, the sign-in page and the addresses that serve playable projects ask search engines not to index them.
- A server that does not run in production asks search engines to index nothing.

## 0.4.11 — 2026-12-25

- Dashboard: add, replace or remove the picture of a project from its edit form, with a preview before it is saved. It is shown in your project lists, on the project page and in the image made for link previews, and a new picture appears straight away.
- Pictures follow the same rules as the avatar: JPEG, PNG, WebP or GIF, 10 MB at most, no SVG, and their metadata (GPS position included) is removed. The whole picture is kept, without enlarging a small one; lists crop it, so a landscape picture (16:10) works best.
- The picture of a hidden project or of a draft portfolio is visible to you only.
- Minimal template: a small or tall project picture is no longer enlarged to the full width of the page.

## 0.4.10 — 2026-12-25

- Dashboard: import your public GitHub repositories as projects from the Projects page. Search them by name and pick the ones to add, with their description, language and last update; those already imported are marked, and the selection stops at the places left in your plan.
- Dashboard: each repository comes with its result (imported, already there or refused, with the reason). If GitHub is unavailable or its limit is reached, your selection is kept so you can try again.
- Dashboard: a project can be made playable from a folder of one of your public GitHub repositories, or from a ZIP file as before, both when creating it and later. Only folders with an index.html are offered. Hidden files are left out, as are files of a type that is not accepted, which are listed.

## 0.4.9 — 2026-12-25

- A ZIP file or a profile picture sent over a slow connection is no longer cut after 5 minutes: the upload can last up to one hour. If nothing arrives for one minute, it stops and you can try again.

## 0.4.8 — 2026-12-25

- Dashboard: send a ZIP file to make a project playable, or replace its files, with the button or by dragging it onto the project. A file that is not a ZIP or is too large is refused before anything is sent, and one that changed or moved since you picked it has to be picked again.
- Dashboard: a new project can be created from a ZIP alone, without a demo address.
- Dashboard: the upload shows its progress, then the check of the files, and can be cancelled. When replacing files, the current version stays online until the new one is ready.
- Dashboard: a refused ZIP comes with an explanation of what to fix, external resources that will be blocked are listed, and a short help says how to prepare the ZIP of a built project.
- Dashboard: after a cut connection you can try again without creating the project twice.
- Dashboard: the Projects page shows the storage you use and the limit of your plan.
- If you leave while the server is still checking your files, nothing is put online.
- API: the quota of the projects also gives the size limits and the storage used, and a refused upload carries a `code` naming the reason, with the file at fault.

## 0.4.7 — 2026-12-25

- The home page of the dashboard now shows how many times the pages of your portfolio were viewed over the last 30 days. Every page displayed counts as one view, your own visits included. Link previews made by social networks and messaging apps do not count, and nothing is counted while your portfolio is a draft or suspended.
- Privacy: counting views stores nothing about your visitors, no IP address, browser details, cookie or identifier. Only a number per day is kept for your portfolio.
- ⚠️ When updating a server, set `TRUST_PROXY_HOPS` to `1` behind a Cloudflare Tunnel, even with the dashboard image: that image no longer counts as a proxy. With `2`, visitors could get around the rate limits.

## 0.4.6 — 2026-12-25

- New legal notice, privacy and terms of use pages, in French and English, readable without an account. They are linked from the home page, the sign-in page and the dashboard.
- The privacy page says which data is kept, what for and for how long, what stays in your browser, and how to download or delete your account.
- ⚠️ Before updating a production server, set `LEGAL_PUBLISHER`, `LEGAL_CONTACT_EMAIL` and `LEGAL_HOST`, or it will not start. Also set `LEGAL_NETWORK_PROVIDER` if a CDN or a tunnel relays the traffic, and read the three pages.

## 0.4.5 — 2026-12-25

- The API can list the public repositories of your GitHub account and import up to 30 of them at once as projects, with their name, description, languages, link to the code and demo address. You get a result for each repository.
- A repository can be imported only once, imports count towards the project limit of your plan, and only an `https` demo address is kept.
- When GitHub is down, too slow or limits requests, the API says which one and asks you to try again later.

## 0.4.4 — 2026-12-24

- `docker compose up` now also starts Bugsink, a local error tracker, on http://localhost:8000. It can send its alerts to a Discord channel. The server does not report its errors to it yet.
- ⚠️ When updating a development setup, copy the `BUGSINK_*` variables from `.env.example` into your `.env` and fill in the secret key and the password: `docker compose` refuses to start without them.

## 0.4.3 — 2026-12-24

- On the free plan, a playable project can now be 50 MB instead of 25 MB, for the ZIP archive and for the unpacked files alike. The limits of 100 MB in total and 5 projects do not change.
- On the Pro plan, a playable project can now be 250 MB instead of 100 MB, and the limit for all your projects together goes from 2 GB to 500 MB. Files already online stay there, even above that limit, but an upload is refused if the total would be over it.
- ⚠️ Run the database migrations when updating (the server image does it when it starts).

## 0.4.2 — 2026-12-24

- Sharing a link to your portfolio or to one of your projects on a social network or in a messaging app now shows a preview picture in your colors and fonts, in French or in English: your name, headline and avatar, or the project's name, description, picture and your name.
- The preview picture follows your changes to your texts, colors, fonts and pictures. Social networks and messaging apps keep their own copy for a while, so a link already shared may show the old one.
- Very long texts are cut with "…" in the preview picture. Emoji and characters the fonts do not have, such as Chinese or Japanese ones, are left out of it.
- Drafts, suspended portfolios and hidden projects have no preview picture.

## 0.4.1 — 2026-12-24

- Security: the server no longer copies database queries, the values they contain or internal error details into its logs when a portfolio page, a 404 page or a playable project cannot be served. Only a short error code or type is kept.
- Security: the logs of the dashboard no longer contain what follows the `?` of an address, such as the codes used to sign in with GitHub, nor the address of the previous page.
- The logs of the dashboard no longer show nginx's error messages for individual requests: a server that does not answer appears as a 502 or 504 in the access log.

## 0.4.0 — 2026-12-24

- Dashboard: a new Projects page to add a project that is already online, with its description in French and English, technologies, type, contributors, repository and demo, then edit or delete it.
- Dashboard: it shows how many projects your plan allows and how many you have. Once the limit is reached, adding is disabled with an explanation.
- Dashboard: change the order of your projects, publish or hide each one, and feature it on your home page, directly from the list.
- Dashboard: open the public page of a published project, or its preview while your portfolio is a draft. Changing the page address of a published project warns you that the old link will stop working.

## 0.2.23 — 2026-12-24

- Playable projects are now locked in: a project can no longer send requests to the internet, open windows, start downloads, change the address of your page, use the camera, microphone or location, or read your visitor's clipboard.
- ⚠️ What no longer works inside a playable project: libraries loaded from a CDN, Google Fonts, external APIs, IndexedDB, cookies, `new Worker('file.js')`, links to other sites and downloads. Put every file your project needs in its ZIP archive, and upload it again.
- Games keep their best scores in the visitor's browser, separately for each project, up to about 250,000 characters. In your own games, save while playing: what is written only when the page closes is lost.
- ⚠️ Scores saved before this version are not carried over.
- ⚠️ The "Open in a tab" button is gone. Opening the address of a project directly now leads to its page in your portfolio.
- One domain name is now enough: playable projects can live on subdomains of the portfolios' domain.

## 0.2.22 — 2026-12-24

- Dashboard: add a profile picture to your portfolio from the Profile page. Choose a JPEG, PNG, WebP or GIF image of 10 MB and 25 million pixels at most, check the preview, then save; you can replace it or remove it at any time.
- Your picture is cropped to a square and resized. An animated image becomes a still one.
- Security: the location and other details recorded by your camera are removed from the picture, and the file you sent is not kept.
- While your portfolio is a draft, only you can see your picture.

## 0.2.21 — 2026-12-24

- Dashboard: a new Appearance page to choose your template, light or dark mode, fonts, light and dark colors, the pages to hide and achievements (off by default), and to go back to the template's values at any time.
- Dashboard: a warning tells you which text and background colors are too close to read comfortably. You can still save.
- Dashboard: a live preview shows your real portfolio, playable projects included, with your settings before you save them, at computer or phone width.
- Dashboard: publish your portfolio from the same page, see what is still missing, copy your link, and unpublish after a confirmation. A suspended portfolio is shown as such.

## 0.2.20 — 2026-12-24

- Administration through the API: administrators can list the reports about portfolios and projects, filter them by state and close them. To everyone else, these routes do not exist.
- Administrators can suspend a portfolio, with a reason: its pages, images, previews and playable projects are gone at the next visit. The owner can still sign in, read the reason, download their data and delete their account, but cannot publish or preview.
- Lifting a suspension leaves the portfolio as a draft: its owner publishes it again when ready.
- Deleting a portfolio, a project or an account no longer deletes the reports about it. A closed report is erased 30 days later; an open one is never erased automatically.
- The first administrator is named with a command on the server, see the README, section "Administrators".
- ⚠️ Run the database migrations when updating (the server image does it when it starts).

## 0.2.19 — 2026-12-24

- Production Docker images: one for the server and one for the dashboard, built and tested on every change, and published to the GitHub container registry from `main` with the version and the commit.
- The server image applies the database migrations when it starts. If one fails, or if a required variable is missing, it stops with a clear error and serves nothing. The variables are listed in the README, section "Docker images".
- ⚠️ The server now refuses to start without `DB_HOST`, `DB_USERNAME`, `DB_DATABASE`, `MINIO_ENDPOINT`, `MINIO_ACCESS_KEY` and `MINIO_BUCKET`, and with an invalid port number. Check your `.env` against `.env.example`.
- Stopping the server lets the requests in progress finish before it exits.
- ⚠️ Before the first publication, set the repository variables `APP_NAME` and `SITE_ORIGIN`: they are built into the dashboard image.

## 0.2.18 — 2026-12-24

- The product now has a home page, in French and in English, that explains what you get and takes you to sign-in. It works without JavaScript, on a phone, in light and dark.
- The home page can show a real published portfolio with up to three of its projects. ⚠️ To show it, set `EXAMPLE_PORTFOLIO` in `.env` to the username of a published portfolio (`firedrox` with the demo data).
- The "page not found" page now offers a way back to the home page and, under a published portfolio, to that portfolio.
- The "page not found" page follows the language of the address (`?lang=en`), not only that of your browser.

## 0.2.17 — 2026-12-24

- Dashboard: a new Path page for your studies, jobs and goals, with their place, dates, description and technologies, in French and, if you wish, in English. A step can be marked as ongoing, and inconsistent dates are pointed out before anything is saved.
- Dashboard: a new Skills page to manage your skills by category. The same skill cannot appear twice in a category.
- Dashboard: reorder steps, skills and whole categories with the mouse or the keyboard, also with a screen reader. The new order is saved at once; if that fails, the previous order comes back and the page says why.
- Dashboard: deleting a step or a skill asks for confirmation, and the list brings itself up to date when something was already changed in another tab.

## 0.2.16 — 2026-12-23

- Publish your portfolio through the API, and take it back to draft whenever you want. Publishing needs a name and a headline in your default language, and tells you what is missing. ⚠️ Run the database migrations when updating.
- Once you unpublish, your pages, images and playable projects are gone at the next visit. A browser that had already shown your profile picture could keep displaying it for up to 5 minutes; it now asks again every time.
- Change the colors, fonts, hidden pages and template of your portfolio through the API. Settings that are not valid are refused and nothing is saved; changing template keeps your content and settings, and you keep your template even if it is no longer offered.
- The API gives the default colors and fonts of each template.
- The date of your first publication is recorded once and included in your data export. It stays empty for portfolios that were already published.
- Security: a suspended portfolio cannot be published or taken back to draft by its owner.

## 0.2.15 — 2026-12-23

- Upload a playable project through the API: send a ZIP of your static site to create a project, or add it to a project you already have. You are told which external addresses in your files will be blocked.
- Replace a project's files at any time: visitors get the new version without a broken moment, and the old one stays online if anything goes wrong. You can also remove the files, unless they are all the project has to show.
- Uploads follow your plan: 25 MB per project and 100 MB in total on the free plan.
- Security: nobody can upload to or remove files from another account's project, and each account sends one upload at a time, at a limited rate.
- Files that nothing uses any more, such as those of deleted accounts, are now cleared from storage automatically. Run the database migrations: the cleanup only deletes from a storage bucket that the database has first claimed as its own. A bucket holding files the database does not know is not claimed automatically (see `docs/spec.md`).
- An upload is given up when a storage call gets no answer for a minute, or when its files are still not saved an hour after it began. The previous version stays online.

## 0.2.14 — 2026-12-23

- Dashboard: a new Profile page to edit your name, headline, introduction, location and public e-mail address, in French and, if you wish, in English. It says what visitors see when an English text is missing, shows the length limits and, on a published portfolio, reminds you that saving changes the site at once.
- Dashboard: set what you are looking for, from when and for how long, or remove your availability.
- Dashboard: add, remove and reorder your links with the mouse or the keyboard. Only `https` addresses are accepted, and the page explains why an address is refused.
- Dashboard: a failed save keeps what you typed, and leaving the page or signing out with unsaved changes asks for confirmation first.

## 0.2.13 — 2026-12-23

- Manage your study and work path through the API: add the steps of your school, your jobs and what comes next, in French with an optional English version, then change, reorder or delete them. A step with no end date is shown as ongoing.
- Manage your skills through the API, grouped by category and in the order you choose. The same skill cannot appear twice in a category.
- A portfolio holds up to 30 steps, 100 skills and 20 technologies per step.
- Security: nobody can read or change the steps and skills of another account.

## 0.2.12 — 2026-12-23

- Preview your portfolio through the API before publishing it: a private address shows every page, in both languages, with your images and playable projects, and can try a template or settings without saving them. It works for 15 minutes.
- Security: nobody can guess a preview address, search engines are told not to index it, and links leaving it do not reveal it. The public addresses of a draft stay unavailable.
- Security: achievements are off in a preview, and each account keeps at most five previews at a time.

## 0.2.11 — 2026-12-22

- Dashboard: the account page now shows your linked GitHub account and downloads your data as a ZIP, showing how much has been received. If the download fails or stops moving, you can try again.
- Dashboard: delete your account from the same page. It lists what will be erased, offers to download your data first and asks you to type your username, or your e-mail address if you have no portfolio.
- Dashboard: the account page is also open to an account that has not created a portfolio yet.

## 0.2.10 — 2026-12-22

- Export your data through the API: a ZIP holding your account and portfolio as readable JSON, your images and the files of your playable projects. A file that can no longer be found is listed in the archive instead of stopping the export.
- Delete your account through the API by typing your exact username, or your e-mail address if you have no portfolio. Your data, your files, your public pages and your sessions are removed for good.
- Security: one export at a time per account, and account deletion has its own limit on how many attempts one address can send.

## 0.2.9 — 2026-12-22

- Manage your projects through the API: add a project with a link to it, then change, reorder, feature, hide or delete it. Each one gets a readable address made from its name, which you can change.
- The number of projects follows your plan: five on the free plan, hidden ones included.
- Security: project addresses must use `https`, and nobody can read or change the projects of another account.
- Hiding a project now hides its image at once. It used to stay visible for up to five minutes.

## 0.2.8 — 2026-12-22

- Dashboard: after your first sign-in, two steps create your portfolio. Choose a username, checked while you type and shown in your future address, then a template from its preview. It works with the keyboard, a screen reader and on a phone.
- Dashboard: the home page says that your portfolio is still a draft nobody can see, with its future address.
- ⚠️ Building the dashboard now also reads `SITE_ORIGIN`, to show portfolio addresses. When updating, make sure it is set, in `.env` or in the environment, when you build.

## 0.2.7 — 2026-12-22

- Fill in your profile through the API: your name, headline, short bio, about text, location, public e-mail address and default language. Texts exist in French and English, the English ones being optional, and a change only touches what you send.
- Say what you are looking for (internship, apprenticeship, job or freelance work), from when and for how long, or remove it from your portfolio.
- Choose up to 10 links and the order they are shown in.
- Security: links must use `https` and cannot carry a user name or password, and the public e-mail address cannot add a subject or other recipients to the message a visitor writes.

## 0.2.6 — 2026-12-22

- Security: the server can check and unpack a ZIP archive holding a static site. It refuses unsafe paths, links, encrypted, hidden or duplicated files, file types a static site does not need and archives without `index.html` at the root, stops as soon as the unpacked size passes the limit, and keeps nothing of a refused or partly stored archive.
- External scripts, styles, images, fonts and media loaded by the pages of an archive are reported as warnings.

## 0.2.5 — 2026-12-22

- Create your portfolio through the API by choosing a username and a template. It starts as a draft: nobody can see its public address until it is published.
- The API says whether a username is available, invalid, reserved or already taken, lists the templates your plan can use, and describes your portfolio.
- Security: username checks have their own limit on how many one address can send.

## 0.2.4 — 2026-12-22

- Achievements: a portfolio that turned them on now has a hidden page at `/<username>/achievements`, with the visitor's progress and one card per secret. Locked cards only give a hint. The page is in no menu and asks search engines to ignore it.
- Achievements: a small notification announces each secret found, one at a time, without blocking the page or moving the keyboard focus. It follows the reduced motion setting.
- Templates can give the achievements page their own design with an optional `achievements.liquid`. Signature has one; other templates show the default page in their layout.

## 0.2.3 — 2026-12-22

- Security: signing out now closes every session of your account, on all your devices. A copy of your session cookies, even taken before you signed out, no longer works.
- ⚠️ When updating, run `pnpm --filter backend migration:run`. Everyone has to sign in again once.

## 0.2.2 — 2026-12-22

- Dashboard: you can now sign in with GitHub from the application, see your e-mail address and plan, and sign out. It is in French, follows your light or dark theme, and works with the keyboard and on a phone.
- Opening a dashboard page while signed out asks you to sign in, then takes you back to that page.
- A failed sign-in, an expired session or an unreachable server is explained in plain words, with what to do next.

## 0.2.1 — 2026-12-22

- Sign in with GitHub: the account is created on the first sign-in with your primary, verified e-mail address, and found again afterwards even if your GitHub name or address has changed.
- You stay signed in for seven days at most, and can sign out at any time.
- Security: session cookies stay on the application and never reach portfolios or playable projects. In production, another subdomain of the same domain cannot plant a session. No GitHub access token is kept.
- Security: the API limits how many requests one address can send, more strictly for sign-in, and refuses changes sent from any other address, including another subdomain of the same domain.
- ⚠️ The server no longer starts without the new settings. When updating, add `JWT_ACCESS_SECRET` and `JWT_REFRESH_SECRET` (two different random values of at least 32 characters), `GITHUB_CLIENT_ID` and `GITHUB_CLIENT_SECRET` (from a GitHub OAuth app whose callback URL is `<APP_ORIGIN>/api/auth/github/callback`) to `.env`, and `TRUST_PROXY_HOPS=1` if the server is behind a proxy.

## 0.2.0 — 2026-12-22

- Achievements: a new `achievements` setting, off by default, tracks the secrets a visitor finds on a portfolio, such as the Konami code or opening every project. Progress stays in the visitor's browser, separately for each portfolio, and nothing is sent to the server.
- The firedrox demo portfolio has achievements turned on. ⚠️ Run `pnpm --filter backend seed:demo` again to get the setting on an existing demo.

## 0.1.7 — 2026-12-21

- Signature template: styles for portraits, long names and projects without an image.

## 0.1.6 — 2026-12-21

- Minimal template: a light, typographic design with the same pages and content, and no effect.
- Both templates are tested with full, empty and hostile content.

## 0.1.5 — 2026-12-21

- Signature template: the design of addrien.fr as Liquid and CSS, in light and dark, readable without JavaScript.
- Shared components: project terminal, animated hero background and project player.
- A test forbids scripts, inline styles and external resources in every template.

## 0.1.4 — 2026-12-21

- Playable projects run on their own origin, one per project, inside a sandboxed frame.
- Unpublishing a project or its portfolio also hides every one of its files.

## 0.1.3 — 2026-12-21

- Portfolios are rendered on the server: home, about, projects, project page and contact, in French or English.
- Hidden pages, unpublished portfolios and unknown usernames answer a 404 page.
- Colours, fonts and hidden pages follow the settings of the portfolio.
- Outside production, `?template=<slug>` shows the same content with another template.

## 0.1.2 — 2026-12-21

- Two demo portfolios with `pnpm --filter backend seed:demo`: a real one in French and English, and a fictional student in French.
- Two small games written for the demo, Orbite and Paires. Each keeps its best score in the browser.
- Images and playable projects are kept in the object storage.

## 0.1.1 — 2026-12-21

- Database schema: plans, accounts, templates, portfolios, projects and reports, created by a reversible migration.
- The database itself refuses invalid usernames, project slugs and links that are not https.

## 0.1.0 — 2026-12-21

- Project skeleton: NestJS backend with `GET /api/health`, React application shell, templates workspace.
- Local MariaDB and object storage with Docker Compose, secrets generated by `pnpm run env:init`.
- Continuous integration: lint, tests and build on `main` and `dev`.
