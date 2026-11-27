/* Iteris glyph engine — geometry from Iteris Core v1.0 (H = 100, W = 20). */
"use strict";

const Iteris = (() => {
  const NS = "http://www.w3.org/2000/svg";
  const decimalPattern = /^([+-]?)([0-9]+)(?:\.([0-9]+)|\.([0-9]*)\(([0-9]+)\))?$/;
  // p1, p2, p3, p4, p6 in quadrant D1.
  const primitives = [
    [0, 10, 20, 10], [0, 30, 20, 30], [0, 10, 20, 30], [20, 10, 0, 30], [20, 10, 20, 30],
  ];
  const digitStrokes = [[], [0], [1], [2], [3], [0, 3], [4], [4, 0], [4, 1], [4, 0, 1]];
  // D1 units (upper right), D2 tens (upper left), D3 hundreds (lower right), D4 thousands (lower left).
  const reflections = [[1, 1, 0], [-1, 1, 0], [1, -1, 100], [-1, -1, 100]];

  const blocks = (digits) => digits.match(/.{4}/g) || [];

  function primitiveCycle(digits) {
    const border = new Uint32Array(digits.length);
    for (let i = 1, len = 0; i < digits.length; i++) {
      while (len && digits[i] !== digits[len]) len = border[len - 1];
      if (digits[i] === digits[len]) len++;
      border[i] = len;
    }
    const candidate = digits.length - border[digits.length - 1];
    return digits.length % candidate === 0 ? digits.slice(0, candidate) : digits;
  }

  function incrementDigits(digits) {
    const i = digits.search(/[0-8]9*$/);
    if (i === -1) return "1" + "0".repeat(digits.length);
    return digits.slice(0, i) + (Number(digits[i]) + 1) + "0".repeat(digits.length - i - 1);
  }

  function cycleDigits(cycle, start, length) {
    const end = start + length;
    return cycle.repeat(Math.ceil(end / cycle.length)).slice(start, end);
  }

  function alignCycle(prefix, cycle) {
    let length = prefix.length;
    let phase = 0;
    while (length) {
      const previous = (phase + cycle.length - 1) % cycle.length;
      if (prefix[length - 1] !== cycle[previous]) break;
      length--;
      phase = previous;
    }
    const padding = (4 - length % 4) % 4;
    const fraction = prefix.slice(0, length) + cycleDigits(cycle, phase, padding);
    const start = (phase + padding) % cycle.length;
    let periodLength = cycle.length;
    while (periodLength % 4) periodLength += cycle.length;
    return { fraction, periodBlocks: blocks(cycleDigits(cycle, start, periodLength)) };
  }

  function parse(raw) {
    const match = decimalPattern.exec(String(raw).trim());
    if (!match) return null;
    const [, sign, intDigits, finite = "", prefix = "", recurring = ""] = match;
    let integer = intDigits.replace(/^0+/, "") || "0";
    let fraction = recurring ? prefix : finite;
    let periodBlocks = [];
    const cycle = recurring ? primitiveCycle(recurring) : "";
    if (cycle === "9") {
      const inc = incrementDigits(integer + fraction);
      const boundary = inc.length - fraction.length;
      integer = inc.slice(0, boundary);
      fraction = inc.slice(boundary);
    } else if (cycle && cycle !== "0") {
      ({ fraction, periodBlocks } = alignCycle(fraction, cycle));
    }
    if (!periodBlocks.length) fraction = fraction.replace(/0+$/, "");
    const negative = sign === "-" && (integer !== "0" || fraction.length > 0 || periodBlocks.length > 0);
    return {
      negative, integer, fraction, periodBlocks,
      integerBlocks: blocks(integer.padStart(Math.ceil(integer.length / 4) * 4, "0")),
      fractionalBlocks: blocks(fraction.padEnd(Math.ceil(fraction.length / 4) * 4, "0")),
    };
  }

  function el(name, attrs = {}) {
    const node = document.createElementNS(NS, name);
    for (const [k, v] of Object.entries(attrs)) node.setAttribute(k, v);
    return node;
  }

  function nodePath(block, stem = true) {
    block = String(block).padStart(4, "0");
    const cmds = stem ? ["M0 0V100"] : [];
    reflections.forEach(([xs, ys, yo], q) => {
      const digit = block.charCodeAt(3 - q) - 48;
      for (const s of digitStrokes[digit]) {
        const [x1, y1, x2, y2] = primitives[s];
        cmds.push(`M${xs * x1} ${yo + ys * y1}L${xs * x2} ${yo + ys * y2}`);
      }
    });
    return cmds.join(" ");
  }

  /** The individual stroke segments of a node, as "x1 y1 x2 y2" keys (stem excluded). */
  function segments(block) {
    block = String(block).padStart(4, "0");
    const out = [];
    reflections.forEach(([xs, ys, yo], q) => {
      const digit = block.charCodeAt(3 - q) - 48;
      for (const s of digitStrokes[digit]) {
        const [x1, y1, x2, y2] = primitives[s];
        out.push(`${xs * x1} ${yo + ys * y1} ${xs * x2} ${yo + ys * y2}`);
      }
    });
    return out;
  }

  /**
   * A node drawn as the edit from `from` to `to`: strokes that appear are
   * marked .added, strokes that disappear are drawn once more as .removed.
   * Returns { svg, added, removed }.
   */
  function diffGlyph(from, to, { label, strokeWidth = 2.6 } = {}) {
    const before = new Set(from == null ? segments(to) : segments(from));
    const after = segments(to);
    const afterSet = new Set(after);
    const svg = el("svg", { viewBox: "-30 -4 60 108", role: "img", "aria-label": label || `Iteris node ${String(to).padStart(4, "0")}`, class: "iteris-glyph" });
    const common = { fill: "none", stroke: "currentColor", "stroke-width": strokeWidth, "stroke-linecap": "round", "stroke-linejoin": "round" };
    const line = (key, cls) => {
      const [x1, y1, x2, y2] = key.split(" ");
      return el("line", { x1, y1, x2, y2, class: cls, ...common });
    };
    svg.append(el("path", { d: "M0 0V100", ...common }));
    let added = 0, removed = 0;
    for (const key of before) if (!afterSet.has(key)) { svg.append(line(key, "stroke-removed")); removed++; }
    for (const key of after) {
      const isNew = !before.has(key);
      if (isNew) added++;
      svg.append(line(key, isNew ? "stroke-added" : ""));
    }
    return { svg, added, removed };
  }

  function strokeCount(block) {
    return [...String(block).padStart(4, "0")].reduce((n, d) => n + digitStrokes[d].length, 0);
  }

  /** A single node as an <svg>. */
  function glyph(block, { label, strokeWidth = 2.6 } = {}) {
    block = String(block).padStart(4, "0");
    const svg = el("svg", { viewBox: "-30 -4 60 108", role: "img", "aria-label": label || `Iteris node ${block}`, class: "iteris-glyph" });
    svg.append(el("path", { d: nodePath(block), fill: "none", stroke: "currentColor", "stroke-width": strokeWidth, "stroke-linecap": "round", "stroke-linejoin": "round" }));
    return svg;
  }

  function slot(label, svg, cls = "") {
    const cell = document.createElement("div");
    cell.className = cls ? `slot ${cls}` : "slot";
    const fig = document.createElement("div");
    fig.className = "figure";
    fig.append(svg);
    const dec = document.createElement("span");
    dec.className = "decimal";
    dec.textContent = label;
    cell.append(fig, dec);
    return cell;
  }

  function nodeSlot(block, label) {
    return slot(label, glyph(block), block === "0000" ? "is-zero" : "");
  }

  function token(isPoint) {
    const svg = el("svg", { viewBox: "-10 -4 20 108", role: "img", "aria-label": isPoint ? "Radix point" : "Minus" });
    svg.append(isPoint
      ? el("circle", { cx: "0", cy: "50", r: "2.5", fill: "currentColor" })
      : el("path", { d: "M-6 50H6", stroke: "currentColor", "stroke-width": "2.6", "stroke-linecap": "round" }));
    return slot(isPoint ? "." : "−", svg, "is-token");
  }

  /** Render a parsed or raw number into a horizontal row (DocumentFragment). */
  function row(value) {
    const v = typeof value === "string" ? parse(value) : value;
    const frag = document.createDocumentFragment();
    if (!v) return frag;
    if (v.negative) frag.append(token(false));
    v.integerBlocks.forEach((b, i) => frag.append(nodeSlot(b, i === 0 ? b.replace(/^0+(?=[0-9])/, "") : b)));
    if (v.fractionalBlocks.length || v.periodBlocks.length) {
      frag.append(token(true));
      v.fractionalBlocks.forEach((b, i) => frag.append(nodeSlot(b, v.fraction.slice(i * 4, i * 4 + 4))));
      if (v.periodBlocks.length) {
        const group = document.createElement("div");
        group.className = "period";
        group.setAttribute("role", "group");
        group.setAttribute("aria-label", `Repeating period of ${v.periodBlocks.length} node${v.periodBlocks.length === 1 ? "" : "s"}`);
        v.periodBlocks.forEach((b, i) => group.append(nodeSlot(b, (i === 0 ? "(" : "") + b + (i === v.periodBlocks.length - 1 ? ")" : ""))));
        frag.append(group);
      }
    }
    return frag;
  }

  /** Hydrate declarative markup: <div data-iteris-row="0.1(6)">, <span data-iteris-node="1057">. */
  function hydrate(root = document) {
    root.querySelectorAll("[data-iteris-row]").forEach((host) => {
      host.classList.add("flow");
      if (host.dataset.labels === "off") host.classList.add("without-decimal");
      host.replaceChildren(row(host.dataset.iterisRow));
    });
    root.querySelectorAll("[data-iteris-node]").forEach((host) => {
      host.replaceChildren(glyph(host.dataset.iterisNode, { strokeWidth: host.dataset.stroke || 2.6 }));
    });
  }

  return { parse, glyph, row, nodePath, segments, diffGlyph, strokeCount, hydrate, digitStrokes };
})();

document.addEventListener("DOMContentLoaded", () => {
  Iteris.hydrate();
  const here = location.pathname.replace(/index\.html$/, "").replace(/\/$/, "") || "/";
  document.querySelectorAll(".site-nav a").forEach((a) => {
    const target = a.getAttribute("href").replace(/\/$/, "") || "/";
    if (target === here) a.setAttribute("aria-current", "page");
  });
});
