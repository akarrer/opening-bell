# Opening Bell

A classroom stock-market simulator. Each student gets a pretend $10,000 and trades real
stocks, ETFs, mutual funds and crypto at real prices, in English or Spanish. Teachers see each section and all sections together.

## Run it on your own computer

It takes about five minutes. You need an internet connection, for live prices.

1. **Install Node.js 24** from https://nodejs.org. The app is built for version 24.
2. **Download the app.** On this page, press the green **Code** button, then **Download ZIP**, and unzip it.
3. **Open a terminal in the folder** that has `package.json` in it. On Windows, open the folder, right-click an empty
   space and choose **Open in Terminal**.
4. **Install what the app needs.** You only do this once.

   ```
   npm.cmd install
   ```

5. **Optional: add a made-up demo school**, with 3 classes and 84 pretend students. Do this while the app is stopped.

   ```
   npm.cmd run seed
   ```

6. **Start the app.**

   ```
   npm.cmd run dev -- -p 3010
   ```

7. **Open http://localhost:3010** in a browser. Keep the terminal open while you use the app. Press Ctrl+C there to stop it.

On a Mac or Linux, type `npm` instead of `npm.cmd`. These steps were tested on Windows only.
On Windows, you can also start the app by double-clicking `start-dev.cmd` once step 4 is done.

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
| `npm run check-names` | Checks that every well-known name in search still trades |
| `npm run check-feed` | Checks that live prices still load |

## Before real students use it

Read `docs/PRIVACY.md` and `docs/BACKEND.md`. The school must approve it, hosting needs a data agreement,
and the built-in price feed is unofficial, so a school rollout needs a licensed one.

The Math tab, the students' Math page and the lessons they go with: `docs/MATH_UNITS.md`.

More: `docs/CONTRACT.md` (how the pieces fit), `docs/DESIGN.md` (look and feel).
