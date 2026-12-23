// What start-dev.cmd runs: installs what the app needs the first time, starts it, and opens the browser.
const { spawn, spawnSync } = require("child_process");
const http = require("http");
const net = require("net");
const path = require("path");
const { root, nodeProblem, installed, stop } = require("./check-setup.cjs");

const windows = process.platform === "win32";

function look(port, done) {
  const req = http.get({ host: "localhost", port, path: "/", timeout: 20000 }, (res) => {
    let page = "";
    res.on("data", (d) => { page += d; });
    res.on("end", () => done(page.includes("Opening Bell")));
  });
  req.on("timeout", () => req.destroy());
  req.on("error", () => done(false));
}

function isFree(port) {
  return new Promise((done) => {
    const s = net.createServer();
    s.once("error", () => done(false));
    s.listen(port, () => s.close(() => done(true)));
  });
}

function openBrowser(url) {
  if (process.env.NO_BROWSER) return;
  const [cmd, args] = windows ? ["cmd", ["/c", "start", "", url]] : [process.platform === "darwin" ? "open" : "xdg-open", [url]];
  spawn(cmd, args, { stdio: "ignore", detached: true }).on("error", () => {}).unref();
}

async function main() {
  const old = nodeProblem();
  if (old) stop(old);
  if (!installed()) {
    console.log("\nFirst time here: getting what the app needs. This can take a few minutes.\n");
    const done = spawnSync("npm install", { cwd: root, stdio: "inherit", shell: true });
    if (done.status !== 0 || !installed()) stop("The install didn't finish. Check your internet connection and try again.\nIf it stops again, copy the messages above and send them to whoever shared the app with you.");
  }
  let port = Number(process.env.PORT) || 3010;
  const last = port + 20;
  while (!(await isFree(port))) {
    if (await new Promise((done) => look(port, done))) {
      console.log(`\nOpening Bell is already running at http://localhost:${port}\n`);
      return openBrowser(`http://localhost:${port}`);
    }
    if (++port > last) stop("Couldn't find a free port. Restart your computer and try again.");
  }
  const url = `http://localhost:${port}`;
  const app = spawn(process.execPath, [path.join(root, "node_modules", "next", "dist", "bin", "next"), "dev", "-p", String(port)], { cwd: root, stdio: "inherit" });
  app.on("exit", (code) => process.exit(code || 0));
  process.on("SIGINT", () => {}); // The app gets Ctrl+C too, and closes its database first.
  const wait = () => look(port, (ready) => {
    if (!ready) return setTimeout(wait, 700);
    console.log(`\nOpening Bell is ready at ${url}\nKeep this window open while you use it. Press Ctrl+C to stop.\n`);
    openBrowser(url);
  });
  setTimeout(wait, 1500);
}

main();
