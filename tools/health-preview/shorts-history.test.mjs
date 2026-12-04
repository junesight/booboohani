import test from "node:test";
import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
import vm from "node:vm";
import {parse} from "acorn";

const source = await readFile(new URL("../../health-shorts.js", import.meta.url), "utf8");
function fixture({pushFails = false} = {}) {
  const listeners = {}, windowListeners = {}, dialogListeners = {};
  const pending = [];
  const originalState = {existingPageState: "keep"};
  const stack = [originalState];
  let index = 0;
  const body = {style: {position: "", top: "", width: ""}};
  const slot = {children: [], replaceChildren(...nodes) { this.children = nodes; }};
  const title = {};
  const external = {};
  const closeButton = {addEventListener(name, fn) { this[name] = fn; }, focus() { document.activeElement = this; }};
  const dialog = {
    dataset: {},
    open: false,
    querySelector: (selector) => ({h2: title, ".health-shorts-video": slot, ".health-shorts-external": external, button: closeButton})[selector],
    addEventListener: (name, fn) => { dialogListeners[name] = fn; },
    showModal() { this.open = true; },
    close() { this.open = false; pending.push(() => dialogListeners.close()); },
    getBoundingClientRect: () => ({left: 10, top: 10, right: 300, bottom: 600}),
  };
  const document = {body, activeElement: null, getElementById: () => dialog, addEventListener: (name, fn) => { listeners[name] = fn; }, createElement: () => ({})};
  const window = {scrollY: 720, addEventListener: (name, fn) => { windowListeners[name] = fn; }, scrollTo({top}) { this.scrollY = top; }};
  const history = {
    get state() { return stack[index]; },
    pushState(state) { if (pushFails) throw new Error("blocked"); stack.splice(++index, Infinity, structuredClone(state)); },
    back() { if (index) { index--; pending.push(() => windowListeners.popstate({state: stack[index], stopImmediatePropagation() {}})); } },
    forward() { if (index < stack.length - 1) { index++; pending.push(() => windowListeners.popstate({state: stack[index], stopImmediatePropagation() {}})); } },
  };
  const link = {href: "https://www.youtube.com/shorts/abcdefghijk", isConnected: true, querySelector: () => ({textContent: "영상 제목"}), focus() { document.activeElement = this; }};
  vm.runInNewContext(source, {document, window, history, URL, Date, setTimeout: (fn) => pending.push(fn)});
  const click = (extra = {}) => {
    const event = {target: {closest: () => link}, button: 0, preventDefault() { this.prevented = true; }, ...extra};
    listeners.click(event);
    return event;
  };
  const flush = () => { while (pending.length) pending.shift()(); };
  return {click, flush, dialog, dialogListeners, closeButton, slot, history, stack, originalState, body, window, document, link};
}

test("Shorts Back closes and cleans playback, Forward reopens without adding history", () => {
  const f = fixture();
  assert(f.click().prevented);
  assert(f.dialog.open);
  assert.equal(f.history.state.existingPageState, "keep");
  assert(f.history.state.clinicShortsPlayer);
  assert.equal(f.slot.children.length, 1);
  f.history.back(); f.flush();
  assert.equal(f.dialog.open, false);
  assert.equal(f.slot.children.length, 0);
  assert.equal(f.body.style.position, "");
  assert.equal(f.window.scrollY, 720);
  assert.equal(f.document.activeElement, f.link);
  assert.deepEqual(f.history.state, f.originalState);
  f.history.forward(); f.flush();
  assert(f.dialog.open);
  assert.equal(f.stack.length, 2);
  assert.equal(f.slot.children.length, 1);
});

test("button, Escape, native close and backdrop consume only modal history across repeated opens", () => {
  for (const method of ["button", "cancel", "native", "backdrop"]) {
    const f = fixture();
    for (let count = 0; count < 3; count++) {
      f.click();
      if (method === "button") f.closeButton.click();
      if (method === "cancel") f.dialogListeners.cancel({preventDefault() {}});
      if (method === "native") f.dialog.close();
      if (method === "backdrop") f.dialogListeners.click({target: f.dialog, clientX: 1, clientY: 1});
      f.flush();
      assert.equal(f.dialog.open, false, method);
      assert.equal(f.slot.children.length, 0, method);
      assert.deepEqual(f.history.state, f.originalState, method);
      assert.equal(f.stack.length, 2, "does not accumulate modal history");
    }
  }
});

test("modified clicks and unavailable History API preserve the external link fallback", () => {
  for (const extra of [{metaKey: true}, {ctrlKey: true}, {shiftKey: true}, {altKey: true}, {button: 1}]) {
    const f = fixture();
    assert(!f.click(extra).prevented);
    assert(!f.dialog.open);
    assert.equal(f.stack.length, 1);
  }
  const f = fixture({pushFails: true});
  assert(!f.click().prevented);
  assert(!f.dialog.open);
});

test("rapid clicks while close traversal is pending never stack new modal entries", () => {
  const f = fixture();
  f.click();
  f.closeButton.click();
  assert(f.click().prevented);
  assert(!f.dialog.open);
  f.flush();
  f.click();
  f.flush();
  assert(f.dialog.open);
  assert.equal(f.slot.children.length, 1);
  assert.equal(f.stack.length, 2);
});

test("homepage history does not clear the page hash/state during Shorts traversal", async () => {
  const homepage = await readFile(new URL("../../script.js", import.meta.url), "utf8");
  const registration = parse(homepage, {ecmaVersion: "latest"}).body.find((node) => node.type === "ExpressionStatement" && node.expression.type === "CallExpression" && node.expression.callee.object?.name === "window" && node.expression.callee.property?.name === "addEventListener" && node.expression.arguments[0]?.value === "popstate");
  const callback = registration.expression.arguments[1];
  let cleared = 0;
  const dialog = {dataset: {}};
  const handler = vm.runInNewContext(`(${homepage.slice(callback.start, callback.end)})`, {document: {getElementById: () => dialog}, isPoppingAllStates: false, closeAllModals() { cleared++; }});
  handler({state: {clinicShortsPlayer: "shorts-session"}});
  assert.equal(cleared, 0);
  dialog.dataset.shortsHistory = "active";
  handler({state: {existingPage: true}});
  assert.equal(cleared, 0, "pending close traversal is isolated even after dialog.close");
  delete dialog.dataset.shortsHistory;
  handler({state: null});
  assert.equal(cleared, 1, "ordinary page history keeps the existing handler");
});
