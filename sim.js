#!/usr/bin/env node
// ii-lock theme verification harness.
// Runs the REAL js/main.js inside a minimal DOM stub. The theme detects the
// missing lightdm bridge and activates its built-in demo mock (user "User",
// password "1234"). No dependencies: node sim.js
"use strict";

const fs = require("fs");
const path = require("path");

const THEME_MAIN = path.join(__dirname, "theme", "ii-lock", "js", "main.js");

class El {
  constructor(id) {
    this.id = id;
    this.children = [];
    this.listeners = {};
    this.style = {};
    this.classList = { add() {}, remove() {}, toggle() {} };
    this._attrs = {};
    this._text = "";
    this._html = "";
    this.scrollWidth = 0;
    this.clientWidth = 120; // fake viewport width, smaller than content so tweens have a real target
  }
  setAttribute(k, v) { this._attrs[k] = v; }
  getAttribute(k) { return this._attrs[k]; }
  appendChild(c) {
    c.parent = this;
    this.children.push(c);
    this.scrollWidth = this.children.length * 30; // approximate shape width for scroll-tween tests
    return c;
  }
  remove() {
    if (this.parent) {
      const i = this.parent.children.indexOf(this);
      if (i !== -1) {
        this.parent.children.splice(i, 1);
        this.parent.scrollWidth = this.parent.children.length * 30;
      }
    }
  }
  addEventListener(ev, fn) { (this.listeners[ev] = this.listeners[ev] || []).push(fn); }
  focus() {}
  scrollTo(opts) { if (opts && opts.left !== undefined) this.scrollLeft = opts.left; }
  set textContent(v) { this._text = String(v); }
  get scrollLeft() { return this._scrollLeft || 0; }
  set scrollLeft(v) { this._scrollLeft = v; }
  get textContent() { return this._text; }
  set innerHTML(v) { this._html = String(v); this.children.length = 0; }
  get innerHTML() { return this._html; }
  get lastChild() { return this.children[this.children.length - 1] || null; }
}

const els = {};
function el(id) {
  if (!els[id]) els[id] = new El(id);
  return els[id];
}

const IDS = [
  "facePath", "ticksG", "dayBubble", "digitalHH", "digitalMM",
  "handHour", "handMin", "dayText", "monthText",
  "username", "avatar", "pwPill", "pwInput", "pwPlaceholder", "shapes",
  "batteryRow", "batteryIcon", "batteryPct",
  "sessionBtn", "sessionName",
  "suspendBtn", "restartBtn", "shutdownBtn", "layoutBtn", "layoutName"
];
IDS.forEach(el);

global.window = {};
global.document = {
  getElementById: id => el(id),
  createElementNS: () => new El("ns"),
  createElement: tag => {
    const e = new El(tag);
    Object.defineProperty(e, "className", { set(v) { e._className = v; }, get() { return e._className || ""; } });
    return e;
  }
};
global.Image = class {
  set src(v) { if (this.onerror) this.onerror(new Error("img load failed: " + v)); }
};

// Tiny rAF/cAF polyfill so main.js's scroll-tween runs on real (accelerated
// via setTimeout ~60fps) frames instead of throwing in Node. Returns the
// timer handle directly so cancelAnimationFrame(id) can clearTimeout it.
global.requestAnimationFrame = cb => setTimeout(() => cb(performance.now()), 16);
global.cancelAnimationFrame = id => clearTimeout(id);

const consoleErrors = [];
const origErr = console.error;
console.error = (...a) => { consoleErrors.push(a.join(" ")); origErr(...a); };

require(THEME_MAIN);

const lightdm = global.window.lightdm;
const startSessions = [];
const origStart = lightdm.start_session.bind(lightdm);
lightdm.start_session = k => { startSessions.push(k); origStart(k); };

const sleep = ms => new Promise(r => setTimeout(r, ms));
const keydown = (val, key = "Enter") => {
  el("pwInput").value = val;
  (el("pwInput").listeners.input || []).forEach(fn => fn({}));
  (el("pwInput").listeners.keydown || []).forEach(fn => fn({ key, preventDefault() {} }));
};

let passed = 0, failed = 0;
const checks = [];
function check(name, cond) {
  checks.push([name, !!cond]);
  if (cond) passed++; else failed++;
}

async function main() {
  await sleep(50);

  check("theme created its demo lightdm bridge", !!lightdm);
  check("username shows demo user display_name", el("username").textContent === "User");
  check("avatar fell back to person icon", (el("avatar").innerHTML || "").includes("person"));
  check("clock face path generated", (el("facePath").getAttribute("d") || "").startsWith("M"));
  check("60 clock ticks drawn", el("ticksG").children.length === 60);
  check("hour hand has transform", !!el("handHour").getAttribute("transform"));
  check("battery row visible (78%)", el("batteryRow").style.display === "flex");
  check("battery pct rendered", el("batteryPct").textContent === "78%");
  check("session name is Cinnamon", el("sessionName").textContent === "Cinnamon");
  check("layout button hidden (no layouts)", el("layoutBtn").style.display === "none");
  check("auth started on load", lightdm.in_authentication === true);

  // Enter must submit immediately - even if the greeter never emits
  // show_prompt (nody-greeter often does not). Regression: this used to
  // dead-end on promptReady and lock the user out.
  const immediate = [];
  const origRespond0 = lightdm.respond.bind(lightdm);
  lightdm.respond = v => { immediate.push(v); };
  keydown("777");
  check("Enter submits without waiting for a prompt", immediate[0] === "777");
  lightdm.respond = origRespond0;
  await sleep(400); // let the 777 error round-trip settle

  // Typing without submitting: shapes appear and the row follows via a
  // velocity-continuous tween (280ms, rAF) that lands on scrollWidth.
  keydown("password123", "a");
  check("shapes created for typed chars", el("shapes").children.length === 11);
  await sleep(300); // let the 280ms tween finish
  check("scroll follows typing (tween lands on scrollWidth)", el("shapes").scrollLeft === el("shapes").scrollWidth);

  await sleep(200);
  const responded = [];
  const origRespond = lightdm.respond.bind(lightdm);
  lightdm.respond = v => { responded.push(v); origRespond(v); };

  keydown("");
  check("empty Enter does not submit", responded.length === 0);
  await sleep(180); // let the shape-leave fade-out (120ms anim / 150ms fallback) finish
  check("shapes fade out on clear", el("shapes").children.length === 0);

  keydown("wrong");
  await sleep(320); // 300ms mock auth delay + margin, before the fade-out fallback fires
  check("wrong password shows error", el("pwPlaceholder").textContent === "Incorrect password");
  check("input cleared on error", el("pwInput").value === "");
  check("scrollLeft reset on error wipe", el("shapes").scrollLeft === 0);
  await sleep(200); // let the error-path clearShapes() fade-out (150ms fallback) finish
  check("shape icons cleared on error", el("shapes").children.length === 0);

  await sleep(2100);
  check("error resets to default after 2s", el("pwPlaceholder").textContent === "Enter password");

  keydown("1234");
  await sleep(700);
  check("correct password triggers start_session", startSessions.length === 1);
  check("start_session got the default session key", startSessions[0] === "cinnamon");
  check("auth flag cleared after login", lightdm.in_authentication === false);
  check("no console errors during run", consoleErrors.length === 0);

  console.log(`\n${passed}/${passed + failed} checks passed`);
  if (failed) {
    checks.filter(([, ok]) => !ok).forEach(([name]) => console.log("  FAIL:", name));
    process.exit(1);
  }
  process.exit(0);
}

main();
