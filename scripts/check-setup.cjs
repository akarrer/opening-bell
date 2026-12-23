// Runs before the app or the demo school starts, and explains a missing step in plain words.
// Plain old JavaScript on purpose, so it still runs on a Node.js that is too old for the app.
const fs = require("fs");
const path = require("path");

const root = path.resolve(__dirname, "..");
const MIN = [22, 18];

function nodeProblem() {
  const v = process.versions.node.split(".").map(Number);
  if (v[0] > MIN[0] || (v[0] === MIN[0] && v[1] >= MIN[1])) return null;
  return "Your Node.js is version " + process.versions.node + ", which is too old for Opening Bell.\n" +
    "Install version 24 from https://nodejs.org, close this window, and try again.";
}

// npm writes this file last, so it is missing when an install was skipped or stopped halfway.
const installed = () => fs.existsSync(path.join(root, "node_modules", ".package-lock.json"));

function stop(message) {
  console.error("\n" + message + "\n");
  process.exit(1);
}

if (require.main === module) {
  const npm = process.platform === "win32" ? "npm.cmd" : "npm";
  const old = nodeProblem();
  if (old) stop(old);
  if (!installed()) stop("One step is missing. Type this first, wait for it to finish, then try again:\n\n  " + npm + " install");
  if (process.argv[2] === "start" && !fs.existsSync(path.join(root, ".next", "BUILD_ID"))) {
    stop("To run Opening Bell on your own computer, type this instead:\n\n  " + npm + " run dev -- -p 3010");
  }
}

module.exports = { root, nodeProblem, installed, stop };
