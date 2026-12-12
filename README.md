# Your Little Helper

An ADHD-friendly planner journal. It's a website that anyone can add to their phone's home screen or computer dock, where it works like an app. No app store needed.

- **Today:** one task at a time, with only its next tiny step showing, plus a quick energy and time check-in.
- **Brain-dump box:** type tasks the way you'd say them. `pay bill for telus on friday, dec 16` becomes **Pay Telus Bill**, due Wed, Dec 16, about 10 minutes, filed under Bills & money, with a heads-up that Dec 16 is a Wednesday. A live preview shows what will be added before you press Enter.
- **Automatic priority:** tasks sort themselves into Do now, Up next, Soon and Whenever, and each one shows why.
- **Tiny steps, no AI needed:** the app recognises about 20 kinds of task (bills, emails, calls, bookings, job applications, interviews, paperwork, laundry, cleaning, groceries, errands, writing, studying, workouts, plans, gifts, repairs, research…) and uses a step template made for each one, stretched to fit how long the task takes. Edit a task's steps the way you like and tap **Save as my template**: similar tasks use your steps from then on.
- **Repeating tasks:** type it the way you'd say it: `pay rent monthly on the 1st $1850`, `take vitamins every day`, `team standup weekdays 9am`, `water plants every sunday`, `gym every 2 weeks`, `renew insurance yearly`, or pick days: `gym every mon, wed and fri`, `class tues & thurs 6pm`, `yoga mon/wed/fri`. Or set **Repeats** on any task ("On certain days…" lets you tap the days). Finishing one sets up the next one automatically (and a paid repeating bill goes in the money tracker each time).
- **Links:** paste a URL into the brain-dump box and it's saved on the task. The steps then say "open the link", and Today shows an **Open link** button.
- **Steps that fit the task:** schoolwork and learning (courses, academies, certificates, exams, essays and assignments, readings, webinars, "learn X") get steps like adding the course link, picking today's lesson, taking notes and doing the quiz. Work tasks get the goal, dependencies to chase, links and materials to gather, a first draft, a review and the hand-off. Quick habits get a short three-step version.
- **Optional Claude:** with Claude switched on (see below), Claude writes the steps and can re-rank the whole list.
- **Focus sprints, "Not now", and "I'm stuck"** to get moving when it's hard.
- **Money tab:** spending by week (last 8 weeks) or by month (last 6 months) with your budget marked as a line; tiles for spent, budget left, bills still due and what your recurring payments cost per month and per year; spending by category with optional per-category budgets; a list of recurring payments (add one in seconds, or type `netflix monthly $18.99`); and a log of everything you spent or earned, month by month.
- **Money tracker** on the Today page: bills ask for their amount (or type it, like `pay hydro bill dec 20 $64`). Marking a bill paid logs it, and you can log any other spending in a couple of taps. An optional monthly budget shows how you're tracking.
- **Quote of the day** at the top of the Today page: 365 quotes, one for each day of the year, the same for everyone on a given date. To refresh for a new year, replace the list in `quotes.js`.
- **Calendar, Journal** (mood, little joys, reflection) and **reminders.**
- **Break room:** a daily colouring page, memory match, word of the day, bubble wrap, and a one-minute breathing exercise.
- **Make your own theme:** pick your own background, card, text and accent colours, a pattern (stars, hearts, dots, grid, stripes, gingham, waves or plain), a font (including two easy-to-read ones, Lexend and Atkinson Hyperlegible) and corner shape. Changes show as you pick.
- **12 ready-made themes:** Scrapbook, Cherry bloom, Peach sorbet, Lemon gingham, Matcha, Ocean, Pastel grid, Kraft & gold, Clean & simple, and three dark ones: Night desk, Forest night, Cocoa.
- **Accounts:** email and password. Each person's journal is private to them and syncs across their devices.

It runs on two free services: **Supabase** (database and logins) and **GitHub Pages** (hosting).

---

## Setup

### 1. Database (Supabase): already done by Claude
The project is `little-steps` in the "alyisworking projects" organization, and the tables and access rules from `supabase/schema.sql` are already in place. `config.js` already has its URL and publishable key. Both are safe to publish, because the row-level security rules in `supabase/schema.sql` protect each person's data.

Two settings to check in the Supabase dashboard:
1. **Authentication > URL Configuration:** set **Site URL** to `https://alyisworking.github.io/your-little-helper/` and add the same address under **Redirect URLs**. Otherwise password-reset links go to `localhost`.
2. **Authentication > Sign In / Providers > Email:** turn **off** "Confirm email" if you don't want new people to wait for a confirmation email. (The free plan only sends a few emails an hour.)

### 2. Website (GitHub Pages)
1. In the repository, go to **Settings > Pages**.
2. Under "Branch", choose `main` and `/ (root)`, then **Save**.
3. After a minute your link appears: `https://alyisworking.github.io/your-little-helper/`

### 3. Install it like an app
- **iPhone/iPad:** open the link in Safari, tap **Share**, then **Add to Home Screen**. Open it from the Home Screen, then turn on notifications in **Themes & settings**.
- **Android:** open it in Chrome and tap **Install** (or menu > **Add to Home screen**).
- **Computer:** click the install icon in the address bar, or **Install the app** in the sidebar.

### 4. Optional: let Claude write steps and judge priority
Without this, the app uses its own built-in rules and step templates (see `parse.js`). To switch Claude on:
1. Get an API key at https://console.anthropic.com (billed per use; breaking down a task costs a fraction of a cent).
2. In Supabase, go to **Edge Functions > Secrets** and add `ANTHROPIC_API_KEY` with your key.
3. Deploy the function in `supabase/functions/little-steps-ai/` (Claude can do this for you through the Supabase connector).
4. In `config.js`, change `ai: false` to `ai: true`.

Only signed-in users can call the function, and it builds its own prompts, so your key can't be used for anything else.

## Privacy: invite only
- **Only people with the invite code can sign up.** The code is checked inside the database when an account is created, so it can't be skipped, and it's never stored on the account. Change it any time with `update public.invite set code = 'your-new-code';` in Supabase > SQL Editor (see `supabase/invite-only.sql`). Existing accounts keep working.
- **Each person sees only their own data.** Row-level security on every table (tasks, journal, money, settings, notification devices) only lets a signed-in person read or change their own rows. People who aren't signed in can't read anything.
- **No "try without an account"** while `inviteOnly` is on in `config.js`.
- The website's code is public on GitHub Pages, but it contains no one's data: everything lives in Supabase behind a sign-in.
- As the owner of the Supabase project, you can see all data in the Supabase dashboard.

## Sharing it with other people
Send them the link and your invite code, or use **Share with friends** in the app (paste your code into the box there and it's added to the invite message). Each person creates their own free account, and every journal, task, step and money entry is tied to that account. The database rules (row-level security) mean people using the app can never see each other's data.

Before you share widely:
1. In Supabase, go to **Authentication > Sign In / Providers > Email** and turn **off** "Confirm email". Supabase's free email sender only sends a few emails an hour, so confirmation emails would stop new people from joining. (Password-reset emails still use it, which is fine at small scale. For a bigger group, add your own email sender under **Authentication > Emails > SMTP Settings**.)
2. Make sure **Authentication > URL Configuration** has your GitHub Pages address as the Site URL and a Redirect URL (see step 1 of setup).
3. As the owner of the Supabase project, you can see everyone's data in the Supabase dashboard. Be upfront about that with the people you invite.
4. Free plan limits are generous for friends and family: 50,000 monthly active users and 500 MB of data.

Anyone who wants their own separate copy can also copy this repository and follow the setup steps with their own Supabase project.

## Good to know
- **Phone notifications:** in Themes & settings, tap **Turn on phone notifications** on each device. Supabase checks every minute and sends task reminders (set per task under "Remind me"), a morning nudge with your first tiny step, and an evening journal reminder, even when the app is closed. On iPhone, add the app to your Home Screen first (Safari > Share > Add to Home Screen) and turn notifications on from the installed app; this needs iOS 16.4 or later.
- **Title style:** in Themes & settings, choose Pay Telus Bill, Pay Telus bill, or keep exactly what you typed. The original wording is always kept on the task.
- **Without an account:** "Try it without an account" saves on that one device only. When you later sign in, the app offers to move those tasks into your account.
- **Forgotten passwords:** the sign-in screen has "Forgot password?". You can also manage people in Supabase under **Authentication > Users**.
- **Free plan:** 500 MB of database is plenty. Supabase pauses free projects after a week with no visits. Un-pause from the dashboard.

## Files
- `index.html`: page layout and styles
- `app.js`: the planner (tasks, priority, calendar, journal, reminders, accounts)
- `quotes.js`: the 365 daily quotes
- `parse.js`: the built-in brain that tidies brain-dumps and writes step templates (no AI)
- `games.js`: the Break room
- `config.js`: Supabase URL and key, and the Claude switch
- `supabase/schema.sql`: database tables (tasks, journal, settings, money) and access rules
- `supabase/functions/little-helper-push/`: sends phone notifications (runs every minute)
- `supabase/functions/little-steps-ai/`: optional Claude helper
- `manifest.webmanifest`, `sw.js`, icons: make it installable and quick to open offline
- `vendor/supabase.js`: Supabase's official library (v2.119.2)
