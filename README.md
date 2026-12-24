# Personal Website

My personal website, live at **[pereira3.github.io](https://pereira3.github.io)**: the
things I build, from current experiments to finished personal and university work.

## About the site

- **Home**: who I am, my professional experience, and a quick way into each kind of project.
- **Notes**: personal notes, knowledge and some IT know-how.
- **Apps**: projects that run right in the browser: _Are You Human?_, _News_ and
  _Spotify Stats_.
- **Projects**: what I'm working on now, each with its latest changes.
- **Archive**: finished personal and university work.
- **Account**: the account for _Are You Human?_'s leaderboard.

The menu is a slim rail down the left side, and a bar along the bottom on a phone. It
holds Home, the entries you keep in it (Notes, Apps, Projects, Archive and Search, to
start with), _More_ and Settings; the others are under _More_ (Account, to start with),
and on a phone Settings is there too. If a window is too small for the names, the bar
shows icons alone. Apps, Projects and
Archive each open a page of tiles, one per project. **Search** (or Ctrl+K) opens a box to
type the name of any page, project or note and jump to it. **Settings** switches between
light and dark mode, picks a color theme, and chooses which entries stay in the bar.

**Privacy**: there are no cookies, analytics or trackers. The only things saved are your
theme, color theme, which entries the menu keeps in its bar and which News sources you ticked, in your own browser, plus a note that the welcome
already played, forgotten when you close the tab. The one exception is _Are You
Human?_'s leaderboard, stored with [Supabase](https://supabase.com):

- Opening the leaderboard loads it from there. It shows only usernames and scores.
- _Copy result_ asks it where your run places, sending only the run's results.
- Starting and finishing a run sends those two moments to Supabase, with nothing about
  you, so it can time the run itself and saved times can't be faked. They're deleted
  after a day, or when the run is saved.
- Saving a score needs an account: a username and a password, no email. Supabase stores
  the password hashed, so nobody can read it. The run's results (total time, typing speed,
  3-second hold) are saved under that username.
- Once you sign in, your browser keeps a sign-in token so you stay signed in. Sign out
  removes it.
- _Delete my account_, on the Account page, removes your account and all your scores.

_News_ shows headlines from the public news feeds of The New York Times, The Next Web and IGN. Your
browser asks each outlet you tick for them directly, so that outlet sees the request. The
sources you tick are saved only in your browser.

_Spotify Stats_ reads your Spotify data export (the zip, or the folder it unpacks to) in
your browser's memory, on your device. It is never uploaded or saved, and closing or reloading the page clears it.

Nothing else you do on the site is sent anywhere.

Built with React, TypeScript and Vite, and hosted on GitHub Pages.

---

## For the maintainer

How to run, update and extend the site.

### Run it locally

```bash
npm install
npm run dev
```

Then open the address it prints (usually http://localhost:5173).

### Checks

Code is linted with [oxlint](https://oxc.rs) (catches likely bugs) and formatted with
[Prettier](https://prettier.io). [Husky](https://typicode.github.io/husky) runs both
automatically on every commit and push, and the deploy runs them again.

```bash
npm run lint      # lint
npm run format    # format
```

### Updating the site

Every commit to this repo rebuilds and deploys the site. Changes made in your other repos
(a new description or topics, a new "portfolio" repo, new commits in an ongoing project,
a new profile picture)
only show after the next deploy, so to pick them up without committing here:

1. Open this repo on GitHub and go to the **Actions** tab.
2. Pick **Deploy to GitHub Pages** in the list on the left.
3. Click **Run workflow**, keep the `main` branch, and click the green **Run workflow**.

The site is updated about a minute later. If the run fails (for example, GitHub's API was
down), the live site stays as it was; run it again later.

### Adding a project

Every project comes from its repo on GitHub. On the repo's page, click ⚙ next to **About**:

- **Description**: the text shown on the project's card and page.
- **Topics**: what the site shows and where:

| Topic                                   | What it does                                                                  |
| --------------------------------------- | ----------------------------------------------------------------------------- |
| `portfolio`                             | Puts the repo on the site. Required.                                          |
| `ongoing`                               | Shows it under **Projects**, with its own page listing its latest commits.    |
| `archived` + `university` or `personal` | Shows it under **Archive**, in that category.                                 |
| `integrated`                            | Shows it under **Apps**. Its code must also be in `src/projects/registry.ts`. |
| `made-with-ai`                          | Adds the **Made with AI** label. Optional.                                    |
| any other topic                         | A technology label (see the list below).                                      |

Use exactly one of `ongoing`, `archived` or `integrated`. Projects are sorted by their
last push, newest first, to the minute, then by name; the year shown is that push's year. Only public repos in your account are read (forks included).

An integrated or ongoing project's page is at `/<repo name>` in lowercase, like
`/locruss`, and an archive category's at `/university` or `/personal`. A repo whose name
the site already uses (`notes`, `account`, `apps`, `projects`, `archive`, `university`, `personal`, `assets`, `cards`,
`index`, `404`, or another project's) gets `-project` added instead, so a new repo never
breaks a page. Renamed addresses, like `/personal-website` for this site's repo, are in
`SLUG_RENAMES` in [src/data/catalog.ts](src/data/catalog.ts).

A project whose repo is in someone else's account, like Houdina, can't get your topics, so
it's written by hand in `otherRepos` in [src/data/projects.ts](src/data/projects.ts), with
the same fields and topics as above.

The site picks up changes on the next deploy: any commit to this repo, or a manual run
(see [Updating the site](#updating-the-site)). The build lists anything to fix, such as a
missing status or a topic with no label.

#### Show details

A project's **Show details** panel ("What I did", facts and links) is the only thing written
here, in [src/data/projects.ts](src/data/projects.ts), under the repo's exact name. It can
also give a nicer `title` when the repo's name doesn't read well (e.g. `React_EPManagement`
shows as "EP Management"). A project with no entry simply has no **Show details** button.

#### Integrated projects

They run inside this site, so their code lives in `src/projects` and they're listed in
[src/projects/registry.ts](src/projects/registry.ts). Are You Human, News and Spotify Stats
have no repo of their own, so their title, note and **Made with AI** label are written
there too. Their code, like the
Notes and Account pages', downloads separately, to keep the first load small, and is
fetched as soon as the browser is idle, so opening them doesn't wait (see
[src/utils/lazyNamed.ts](src/utils/lazyNamed.ts)).

#### Spotify Stats

Opens a Spotify data export (account data or extended streaming history), as the zip
Spotify sends or as the folder it unpacks to, and shows its statistics in eighteen views: hours, artists, tracks, habits, each month and year's favourites, discoveries, records, playlists, skips, devices, countries and more. It can also make lists of tracks to turn into playlists (as a CSV file, or as Spotify links to paste into the Spotify app) and a summary picture to share; both are built on the device and saved by the browser.
The page is in [src/projects/SpotifyStats](src/projects/SpotifyStats); the numbers come
from an engine written in Rust, in [spotify-stats](spotify-stats), compiled to WebAssembly
and run in a worker. The built engine isn't kept in git, so build it before running or
building the site (it needs Rust; the script says what's missing):

```bash
npm run build:engine   # once, and again after changing spotify-stats/
npm run dev            # or: npm run build
```

Privacy: the export never leaves the visitor's device. It is read in the page's
memory by the engine, which can't reach the network; nothing is uploaded or
saved in the browser, and closing the export or the page forgets it. IP addresses, the
user name and browser details are skipped while reading, files such as search history,
messages and payments are never opened (in a folder, the page reads only the files the
engine asks for by name), and text from the export is only ever shown as plain text.
Spotify sends the account data and the extended streaming history as separate zips: the
page opens several zips and folders together as one export, and more can be added to an
open one (the page keeps the browser's handles to the picked files in memory for that,
never their contents).
Test only with fake exports from `spotify-stats/crates/fixtures`, never a real one (see
[spotify-stats/CLAUDE.md](spotify-stats/CLAUDE.md)).

#### Technology labels

GitHub only allows lowercase letters, numbers and hyphens in topics, so names like C# or
Next.js are written differently there (`csharp`, `nextjs`). The label shown on the site for
each topic is in [src/data/topicLabels.ts](src/data/topicLabels.ts), which lists every
known topic. To use a new technology:

1. Add the topic to the repo on GitHub, written as GitHub allows.
2. If its label isn't simply the topic with each word capitalized (`my-tool` → My Tool),
   add a line for it to `topicLabels.ts`, such as `csharp: "C#"`.

A topic missing from the file still shows on the site, capitalized, and the build lists it
so you can check the label.

### Personal Notes

Each note is a Markdown file in its section's folder in [src/notes](src/notes): _Personal Notes_ in `personal`, _Good to
Know_ in `good-to-know`, _Interesting Websites_ in `websites`. For example,
`src/notes/good-to-know/windows.md`. Sections are listed in
[src/data/notes.ts](src/data/notes.ts), which says how to add one. A note's first line,
`# Title`, is its name, and the rest is its text. Notes are listed by title in each
section. Each `##` heading starts a segment, a box of its own titled by the heading. They
can use `###` headings, paragraphs, `-` and `1.` lists, `>` quotes,
code blocks between ` ``` ` lines, and inline `` `code` ``, `**bold**`, `*italic*`,
`[links](https://...)` and plain `https://...` addresses. Line breaks are kept, an extra
blank line adds space, and links open only if they're `https`. Each note has its own address, `/notes/<file name>`, so a
link to it opens that note. Several notes can be open at once; the address shows the one
opened last. Each code block has a **Copy** button. File names must differ across
sections.

### Color themes

The themes are listed in [src/data/palettes.ts](src/data/palettes.ts) and their colors are
in [src/styles/palettes.css](src/styles/palettes.css), which also says how to add one. Every
theme has a light and a dark version, switched in the settings menu. Links in notes take a
color between the theme's two accents (`--link`); Gray and Black, which have no color of
their own, use a soft violet.

### Link previews

A link to the site pasted in Discord, WhatsApp, Slack and the like shows a card with the
page's title, the text under its title and its menu icon, drawn like an app icon. A
note's card has the note's title and first paragraph. The cards are listed in
[src/data/pageCards.ts](src/data/pageCards.ts), which says how to give a project its own
picture or text. New projects and notes get a card on their own. When the site is built, it writes a
copy of its page for every address with that page's card, since those apps don't run the
site. A shared link may keep its old card for a while, as the apps remember it.

### Notes

Default color theme: Gray, modeled on GitHub's light and dark themes.
Black: #ffffff, #bfbfbf, #7f7f7f, #404040, #000000
