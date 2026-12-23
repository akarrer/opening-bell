# Opening Bell

A classroom stock-market simulator. Each student gets a pretend $10,000 and trades real
stocks, ETFs, mutual funds and crypto at real prices, in English or Spanish. Teachers see each section and all sections together.

## Run it on your own computer

It takes about five minutes. You need an internet connection, for live prices.

### Windows

1. **Install Node.js 24** from https://nodejs.org.
2. **Download the app.** On this page, press the green **Code** button, then **Download ZIP**.
3. **Unzip it.** Right-click the ZIP and choose **Extract All**. Don't run it from inside the ZIP.
4. **Double-click `start-dev.cmd`** in the unzipped folder. The first time, it gets what the app needs, which can take a
   few minutes. Then the app opens in your browser.

Keep the black window open while you use the app. Press Ctrl+C there to stop it. To start it again, double-click
`start-dev.cmd` again. If Windows warns you about the file, choose **More info**, then **Run anyway**.

### Mac or Linux

Do steps 1 to 3, open a terminal in the folder that has `package.json` in it, and type these one at a time. This hasn't
been tested on a Mac or Linux yet.

```
npm install
npm run dev -- -p 3010
```

Then open http://localhost:3010.

### Optional: a made-up demo school

This adds 3 classes and 84 pretend students. Stop the app first. Open a terminal in the folder that has `package.json`
in it (on Windows, right-click an empty space there and choose **Open in Terminal**), type this, then start the app again.
On a Mac or Linux, type `npm` instead of `npm.cmd`.

```
npm.cmd run seed
```

### If you get an error

| What you see | What to do |
|---|---|
| `Could not read package.json` | The terminal is in the wrong folder. Open the folder that has `package.json` in it, sometimes one folder further in. |
| `npm` or `node` `is not recognized` | Install Node.js 24, close the terminal, and open a new one. |
| `'next' is not recognized` | Type `npm.cmd install`, wait for it to finish, then try again. |
| `running scripts is disabled on this system` | Type `npm.cmd` instead of `npm`. |
| `registerHooks`, or "too old" | Your Node.js is too old. Install version 24. |
| `EADDRINUSE` | Something else is using port 3010. Double-click `start-dev.cmd`, which finds a free one, or type `npm.cmd run dev -- -p 3011` and open http://localhost:3011. |
| Anything else | Delete the `node_modules` folder and start again from `start-dev.cmd`. Your classes are kept in `.data`, so leave that folder alone. |

### Sign in

- **With the demo school:** the teacher's email and password, the class codes and a student sign-in are in
  `.data/demo-login.json`.
- **Without it:** press **Teacher sign in**, then **Create account**. Make a section, then join it as a student in a
  private window with its code.

### Good to know

- Your copy is separate from everyone else's. To play in one class together, the app has to be hosted in one place.
- Use made-up names. A copy on your own computer is for trying the app, not for real student information.
- `.data/` holds the database **and the key that decrypts names**. Back both up together. Never share or commit them.

## Commands

| Command | What it does |
|---|---|
| `npm run seed` | Fills an empty database with a made-up demo school. Stop the app first. Sign-in details go to `.data/demo-login.json`. |
| `npm test` | Trading, privacy and analytics tests |
| `npm run check-analytics` | Rebuilds every analysis number from raw orders and compares |
| `npm run smoke` | Checks a running local app end to end with throwaway accounts |
| `npm run ten-students` | Ten made-up students use a running local app in real browsers at once, each with their own habits, two of them in Spanish. Needs Chrome or Edge |
| `npm run classroom-demo` | Shows one teacher and three made-up students using a running local app at the same time, in four windows. Needs Chrome or Edge |
| `npm run check-names` | Checks that every well-known name in search still trades |
| `npm run check-feed` | Checks that live prices still load |

## Before real students use it

Read `docs/PRIVACY.md` and `docs/BACKEND.md`. The school must approve it, hosting needs a data agreement,
and the built-in price feed is unofficial, so a school rollout needs a licensed one.

The Math tab, the students' Math page and the lessons they go with: `docs/MATH_UNITS.md`.

More: `docs/CONTRACT.md` (how the pieces fit), `docs/DESIGN.md` (look and feel).
