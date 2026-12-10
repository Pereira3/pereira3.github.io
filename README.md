# Personal Website

My personal website, live at **[pereira3.github.io](https://pereira3.github.io)**: the
things I build, from current experiments to finished personal and university work.

## About the site

- **Home**: who I am, my professional experience, and a quick way into each kind of project.
- **Integrated projects**: projects that run right in the browser, like _Are You Human?_.
- **Ongoing projects**: what I'm working on now, each with its latest changes.
- **Archived projects**: finished personal and university work.
- **Account**: the account for _Are You Human?_'s leaderboard, under the person button at the
  bottom of the sidebar.

You can switch between light and dark mode and pick a color theme from the buttons at the
bottom of the sidebar.

**Privacy**: there are no cookies, analytics or trackers. The only things saved are your
theme, color theme and sidebar choices, in your own browser. The one exception is _Are You
Human?_'s leaderboard, stored with [Supabase](https://supabase.com):

- Opening the leaderboard loads it from there. It shows only usernames and scores.
- Starting and finishing a run sends those two moments to Supabase, with nothing about
  you, so it can time the run itself and saved times can't be faked. They're deleted
  after a day, or when the run is saved.
- Saving a score needs an account: a username and a password, no email. Supabase stores
  the password hashed, so nobody can read it. The run's results (total time, typing speed,
  3-second hold) are saved under that username.
- Once you sign in, your browser keeps a sign-in token so you stay signed in. Sign out
  removes it.
- _Delete my account_, on the Account page, removes your account and all your scores.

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

| Topic                                   | What it does                                                                                 |
| --------------------------------------- | -------------------------------------------------------------------------------------------- |
| `portfolio`                             | Puts the repo on the site. Required.                                                         |
| `ongoing`                               | Shows it under **Ongoing projects**, with its own page listing its latest commits.           |
| `archived` + `university` or `personal` | Shows it under **Archived projects**, in that category.                                      |
| `integrated`                            | Shows it under **Integrated projects**. Its code must also be in `src/projects/registry.ts`. |
| `made-with-ai`                          | Adds the **Made with AI** label. Optional.                                                   |
| any other topic                         | A technology label (see the list below).                                                     |

Use exactly one of `ongoing`, `archived` or `integrated`. Projects are sorted by their
last push, newest first, to the minute, then by name; the year shown is that push's year. Only public repos in your account are read (forks included).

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
[src/projects/registry.ts](src/projects/registry.ts). Are You Human has no repo of its own,
so its title, note and **Made with AI** label are written there too.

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

### Color themes

The themes are listed in [src/data/palettes.ts](src/data/palettes.ts) and their colors are
in [src/styles/palettes.css](src/styles/palettes.css), which also says how to add one. Every
theme has a light and a dark version, switched by the sun/moon button.

### To implement

Test and see Speech viewer, screen reader accessibility, prefers-reduced-motion, keyboard only use, website on phone (mainly overall content fit), zoom (200%) and high contrast with forced-colors as true.

### Notes

Default color theme: Gray, modeled on GitHub's light and dark themes.
Black: #ffffff, #bfbfbf, #7f7f7f, #404040, #000000
