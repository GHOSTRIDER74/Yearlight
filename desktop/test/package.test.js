"use strict";
/* Names and numbers that have to agree with each other, and the ones that must never change */
const test = require("node:test"), assert = require("node:assert/strict"), crypto = require("node:crypto"), fs = require("node:fs"), path = require("node:path");
const pkg = require("../package.json"), lock = require("../package-lock.json"), { setupName } = require("../lib/update.js");
const read = (...p) => fs.readFileSync(path.join(__dirname, "..", ...p), "utf8");

test("the installer replaces 1.0.0: electron-builder names the installation after the app id alone", () => {
  assert.equal(pkg.build.appId, "local.planner2027"); assert.equal(pkg.build.nsis.guid, undefined); assert.equal(pkg.build.win.appId, undefined);
  /* NsisTarget.js: UUID.v5(appId, "50e065bc-3134-11e6-9bab-38c9862bdaf3") */
  const h = crypto.createHash("sha1").update(Buffer.from("50e065bc313411e69bab38c9862bdaf3", "hex")).update(pkg.build.appId).digest(); h[6] = h[6] & 15 | 80; h[8] = h[8] & 63 | 128;
  const guid = h.toString("hex", 0, 16).replace(/^(.{8})(.{4})(.{4})(.{4})/, "$1-$2-$3-$4-"); assert.equal(guid, "5e5b6815-058c-5714-ba07-27f5c2334f32"); assert.ok(read("build", "installer.nsh").includes(guid));
});
test("one version everywhere, the page included", () => {
  assert.equal(lock.version, pkg.version); assert.equal(lock.packages[""].version, pkg.version); assert.equal(lock.name, pkg.name);
  assert.equal(/APP_VERSION = "([^"]+)"/.exec(read("..", "src", "js", "app", "updates.js"))[1], pkg.version);
});
test("the files are called what the update looks for and what is published", () => {
  const b = pkg.build, name = (x, ext) => x.artifactName.replace("${version}", "2.0.0").replace("${ext}", ext);
  assert.equal(name(b.nsis, "exe"), setupName("2.0.0"));
  assert.deepEqual([name(b.nsis, "exe"), name(b.portable, "exe"), name(b.appImage, "AppImage"), name(b.deb, "deb")], ["Yearlight-Setup-2.0.0.exe", "Yearlight-Portable-2.0.0.exe", "Yearlight-2.0.0-x86_64.AppImage", "yearlight_2.0.0_amd64.deb"]);
});
test("the README and the release notes offer the files of this version and no other", () => {
  const b = pkg.build, files = [b.nsis, b.portable].map(x => x.artifactName.replace("${ext}", "exe")).concat(b.appImage.artifactName.replace("${ext}", "AppImage"), b.deb.artifactName.replace("${ext}", "deb")).map(x => x.replace("${version}", pkg.version));
  for (const p of [["..", "README.md"], ["..", "docs", "release-notes.md"]]) {
    const text = read(...p);
    for (const f of files) assert.ok(text.includes(f), `${p.at(-1)} does not name ${f}`);
    for (const [, v] of text.matchAll(/(?:Yearlight-(?:Setup-|Portable-)?|yearlight_|download\/v)(\d+\.\d+\.\d+)/g)) assert.equal(v, pkg.version, p.at(-1));
  }
});
test("the .deb takes the place of the old package", () => { for (const x of ["--replaces", "--conflicts", "--provides"]) assert.equal(pkg.build.deb.fpm[pkg.build.deb.fpm.indexOf(x) + 1], "planner-2027"); assert.equal(pkg.name, "yearlight"); });
