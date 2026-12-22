// Behaviour checks for the Sixteen Lamps groovebox, run in a private headless browser.
// Usage: node sixteen-lamps/test_sixteen_lamps.mjs [path/to/index.html]
import { readFileSync } from "node:fs";
import path from "node:path";
import { pathToFileURL } from "node:url";
import { launch, report } from "../chrome-extensions/cdp.mjs";

const file = path.resolve(process.argv[2] ?? path.join(import.meta.dirname, "index.html"));
const url = pathToFileURL(file).href;
const browser = await launch({ args: ["--autoplay-policy=no-user-gesture-required"] });

const onPage = (fn) => async () => {
  const page = await browser.open(url);
  try {
    return await page.run(fn);
  } finally {
    await page.close();
  }
};

// The browser announces a new size with its next frame; announcing it here keeps the checks independent of frames.
const resize = async (page, width, height, mobile = false) => {
  await page.call("Emulation.setDeviceMetricsOverride", { width, height, deviceScaleFactor: 1, mobile });
  await page.run(() => { dispatchEvent(new Event("resize")); });
};

const middle = (page, selector) => page.run((wanted) => {
  const box = document.querySelector(wanted).getBoundingClientRect();
  return { x: box.x + box.width / 2, y: box.y + box.height / 2 };
}, selector);

const drag = async (page, { x, y }, dx, dy) => {
  const mouse = (type, part, buttons) => page.call("Input.dispatchMouseEvent", { type, x: x + dx * part, y: y + dy * part, button: "left", buttons, clickCount: 1 });
  await mouse("mousePressed", 0, 1);
  for (const part of [0.25, 0.5, 0.75, 1]) await mouse("mouseMoved", part, 1);
  await mouse("mouseReleased", 1, 0);
};

const record = async (prepare = () => {}) => {
  const page = await browser.open(url);
  try {
    await page.run(() => ensureCtx());
    await page.run(prepare);
    await page.run(async () => {
      const rec = document.getElementById("btnRec");
      rec.click();
      await new Promise((r) => setTimeout(r, 1500));
      rec.click();
    });
    return await browser.download();
  } finally {
    await page.close();
  }
};

const checks = {
  "the lamp board moves with the sound": onPage(async () => {
    document.getElementById("btnPlay").click();
    const pictures = new Set();
    const end = performance.now() + 8000;
    while (pictures.size < 8 && performance.now() < end) {
      await new Promise(requestAnimationFrame);
      if (performance.now() > wordsUntil) pictures.add(want.join(""));
    }
    const { data } = board.getImageData(0, 0, COLS * PITCH, ROWS * PITCH);
    return pictures.size < 8 ? `${pictures.size} pictures` : data.some((v, i) => i % 4 === 0 && v > 200) ? "" : "nothing is drawn";
  }),

  "a lamp switches on and off, and is heard when the machine is stopped": onPage(() => {
    const lamp = document.querySelector('[data-track="kick"][data-step="1"]');
    const heard = [];
    window.playKick = () => heard.push(playing);
    const states = [0, 1].map(() => { lamp.click(); return [S.pattern.kick[1], lamp.getAttribute("aria-pressed"), lamp.matches(".on")].join(); });
    const want = "true,true,true|false,false,false";
    return states.join("|") !== want ? states.join("|") : heard.length === 1 ? "" : `heard ${heard.length} times`;
  }),

  "a knob follows the mouse": async () => {
    const page = await browser.open(url);
    try {
      const knob = await middle(page, "#masterInput + .cap");
      await drag(page, knob, 0, 85);
      await page.call("Input.dispatchMouseEvent", { type: "mouseMoved", ...knob });
      const got = await page.run(() => [S.master, document.querySelector("#masterInput ~ output").textContent].join(" "));
      return got === "0.3 30%" ? "" : got;
    } finally {
      await page.close();
    }
  },

  "a knob follows a finger, and the page stays still": async () => {
    const page = await browser.open(url);
    try {
      await resize(page, 375, 812, true);
      await page.call("Emulation.setTouchEmulationEnabled", { enabled: true });
      await page.run(() => document.querySelector("#masterInput + .cap").scrollIntoView({ block: "center" }));
      const { x, y } = await middle(page, "#masterInput + .cap");
      const before = await page.run(() => scrollY);
      const touch = (type, dy) => page.call("Input.dispatchTouchEvent", { type, touchPoints: type === "touchEnd" ? [] : [{ x, y: y + dy }] });
      await touch("touchStart", 0);
      for (const dy of [20, 40, 60, 85]) await touch("touchMove", dy);
      await touch("touchEnd");
      const after = await page.run(() => ({ master: S.master, scrolled: scrollY }));
      return after.master !== 0.3 ? `volume ${after.master}` : after.scrolled !== before ? "the page scrolled too" : "";
    } finally {
      await page.close();
    }
  },

  "dragging the mouse never selects the lettering": async () => {
    const page = await browser.open(url);
    try {
      const lamp = await middle(page, '[data-track="kick"][data-step="1"]');
      await drag(page, { x: lamp.x + 26, y: lamp.y }, -200, 90);
      return await page.run(() => getSelection().toString().trim().slice(0, 40));
    } finally {
      await page.close();
    }
  },

  "the beat stays on time in a hidden tab": async () => {
    const page = await browser.open(url);
    try {
      await page.run(() => {
        window.late = 0;
        const plan = scheduleStep;
        window.scheduleStep = (step, t) => { if (document.hidden) late = Math.max(late, AC.currentTime - t); plan(step, t); };
        document.getElementById("btnPlay").click();
      });
      const other = await browser.open("data:text/html,<p>");
      await page.run(async () => { for (const from = barCount; barCount < from + 2;) await new Promise((r) => setTimeout(r, 100)); });
      const { hidden, late } = await page.run(() => ({ hidden: document.hidden, late: window.late }));
      await other.close();
      return !hidden ? "the tab was not hidden" : late > 0 ? `${late.toFixed(2)} s late` : "";
    } finally {
      await page.close();
    }
  },

  "snare and clap land on the beat in every style": onPage(() => Object.entries(PRESETS)
    .filter(([, p]) => [..."0123456789abcdef"].some((_, i) => i % 4 && (p.snare[i] === "1" || p.clap[i] === "1")))
    .map(([key]) => key).join(", ")),

  "melody and bass agree with major chords": onPage(() => {
    ensureCtx();
    const clashes = new Set();
    let part;
    const listen = (name) => (t, freq) => {
      const chord = chordNow();
      const interval = (Math.round(69 + 12 * Math.log2(freq / 440)) - S.rootMidi - chord.r) % 12;
      if (chord.q === "maj" && interval === 3) clashes.add(`${name} in ${part}`);
    };
    window.playLead = listen("lead");
    window.playBass = listen("bass");
    window.playKick = window.playSnare = window.playHat = window.playClap = window.playPad = () => {};
    for (const key of Object.keys(PRESETS)) {
      loadPreset(key);
      part = key;
      S.leadStr = "0123456789012345";
      for (barCount = 0; barCount < 4; barCount++) {
        for (let step = 0; step < 16; step++) scheduleStep(step, AC.currentTime);
      }
    }
    return [...clashes].join(", ");
  }),

  "bass fader works with distortion on": onPage(async () => {
    ensureCtx();
    TRACKS.forEach(({ k }) => { S.mutes[k] = k !== "bass"; });
    const fader = document.querySelector("[data-level=bass]");
    fader.value = 0;
    fader.dispatchEvent(new Event("input"));
    document.getElementById("distToggle").checked = true;
    document.getElementById("btnPlay").click();
    const levels = new Float32Array(nodes.analyser.frequencyBinCount);
    for (const end = performance.now() + 1500; performance.now() < end;) {
      await new Promise((r) => setTimeout(r, 30));
      nodes.analyser.getFloatFrequencyData(levels);
      if (levels.some((db) => db > -100)) return "bass is still audible at volume 0";
    }
    return "";
  }),

  "every documented key plays a note": onPage(() => {
    const silent = [..."awsedftgyhujkolp;"].filter((key) => {
      document.querySelectorAll(".hit").forEach((el) => el.classList.remove("hit"));
      document.body.dispatchEvent(new KeyboardEvent("keydown", { key, bubbles: true }));
      return !document.querySelector(".key.hit");
    });
    return silent.join(" ");
  }),

  "keys also work on Romanian and Cyrillic keyboards": onPage(() => [["ș", "Semicolon"], ["ф", "KeyA"]].filter(([key, code]) => {
    document.querySelectorAll(".hit").forEach((el) => el.classList.remove("hit"));
    document.body.dispatchEvent(new KeyboardEvent("keydown", { key, code, bubbles: true }));
    return !document.querySelector(".key.hit");
  }).join(" ")),

  "letters play notes even after using a knob or a style": onPage(() => ["#bpmInput", "[name=style]"].filter((control) => {
    document.querySelectorAll(".hit").forEach((el) => el.classList.remove("hit"));
    document.querySelector(control).dispatchEvent(new KeyboardEvent("keydown", { key: "d", bubbles: true }));
    return !document.querySelector(".key.hit");
  }).join(", ")),

  "the message never contradicts the tempo knob": onPage(() => {
    loadPreset("techno");
    const knob = document.getElementById("bpmInput");
    knob.value = 99;
    knob.dispatchEvent(new Event("input"));
    const text = document.getElementById("msgEl").textContent;
    return S.bpm === 99 && !/132/.test(text) ? "" : `${S.bpm} BPM, but the message says: ${text}`;
  }),

  "messages appear next to the buttons that cause them": onPage(() => {
    const distance = (id) => Math.abs(document.getElementById(id).getBoundingClientRect().top
      - document.getElementById("msgEl").getBoundingClientRect().top);
    return ["btnPlay", "btnRec", "btnSaveSlot"].filter((id) => distance(id) > 300).join(", ");
  }),

  "PLAY brings the sound back after an iPhone was interrupted": onPage(() => {
    ensureCtx();
    let resumed = 0;
    Object.defineProperty(AC, "state", { get: () => "interrupted" }); // what Safari reports after a call or a locked screen
    AC.resume = () => { resumed++; return Promise.resolve(); };
    document.getElementById("btnPlay").click();
    return resumed ? "" : "the audio is never resumed";
  }),

  "an iPhone on silent is asked to play anyway": onPage(() => {
    Object.defineProperty(navigator, "audioSession", { value: { type: "auto" } }); // only Safari has it
    document.getElementById("btnPlay").click();
    return navigator.audioSession.type === "playback" ? "" : navigator.audioSession.type;
  }),

  "a failed save is not reported as saved": onPage(() => {
    const save = () => {
      document.getElementById("btnSaveSlot").click();
      return document.getElementById("msgEl").textContent;
    };
    const saved = save();
    Storage.prototype.setItem = () => { throw new Error("blocked"); };
    return save() === saved ? `still says "${saved}"` : "";
  }),

  "loading a slot updates every control": onPage(() => {
    const state = () => [...document.querySelectorAll("[name=style]:checked, [name=root]:checked, #bpmInput, #swingInput, #vBpm, #vSwing")]
      .map((el) => el.value + (el.type === "range" ? `@${el.parentNode.style.getPropertyValue("--v")}` : "")).join(" ");
    loadPreset("house");
    const before = state();
    document.getElementById("btnSaveSlot").click();
    loadPreset("trap");
    document.getElementById("btnLoadSlot").click();
    return state() === before ? "" : `shows "${state()}", saved "${before}"`;
  }),

  "effects set before the first play are kept": onPage(() => {
    for (const [id, value] of [["reverbMix", 0], ["delayMix", 0], ["filterInput", 0]]) {
      const input = document.getElementById(id);
      input.value = value;
      input.dispatchEvent(new Event("input"));
    }
    ensureCtx();
    const got = [nodes.reverbGain.gain.value, nodes.delayGain.gain.value, nodes.filter.frequency.value];
    return String(got) === "0,0,400" ? "" : `reverb, delay, filter = ${got.map((v) => v.toFixed(2))}`;
  }),

  "no step stays lit after stop": onPage(async () => {
    document.getElementById("btnPlay").click();
    scheduleStep(5, AC.currentTime + 0.1); // a step that is due just after STOP
    document.getElementById("btnStop").click();
    await new Promise((r) => setTimeout(r, 400));
    const lit = document.querySelectorAll(".cell.playing").length;
    return lit ? `${lit} cells` : "";
  }),

  "recording saves an audible WAV file": async () => {
    const { name, data } = await record();
    const wav = data.toString("latin1", 0, 4) === "RIFF" && data.toString("latin1", 8, 12) === "WAVE";
    if (!wav || !name.endsWith(".wav") || data.readUInt32LE(40) !== data.length - 44) return `${name}: not a valid WAV`;
    let peak = 0;
    for (let i = 44; i < data.length; i += 2) peak = Math.max(peak, Math.abs(data.readInt16LE(i)));
    const seconds = (data.length - 44) / data.readUInt32LE(28);
    return peak > 1000 && seconds > 1 ? "" : `${seconds.toFixed(1)} s, peak ${peak}`;
  },

  "a recording that cannot be converted is still saved": async () => {
    const { name, data } = await record(() => { AC.decodeAudioData = () => Promise.reject(new Error("no")); });
    return name.endsWith(".webm") && data.length > 4000 ? "" : `${name} has ${data.length} bytes`;
  },

  "a finished recording can be downloaded again": async () => {
    const page = await browser.open(url);
    try {
      await page.run(async () => {
        document.getElementById("btnRec").click();
        await new Promise((r) => setTimeout(r, 600));
        document.getElementById("btnRec").click();
      });
      const first = await browser.download();
      await page.run(() => document.querySelector("#msgEl a").click());
      return first.data.equals((await browser.download()).data) ? "" : "the second file differs";
    } finally {
      await page.close();
    }
  },

  "a double click on REC saves no empty file": onPage(async () => {
    ensureCtx();
    document.getElementById("btnRec").click();
    document.getElementById("btnRec").click();
    const end = performance.now() + 5000;
    while (!/short/.test(document.getElementById("msgEl").textContent) && performance.now() < end) await new Promise((r) => setTimeout(r, 20));
    return document.querySelector("#msgEl a") ? "offers a file" : /short/.test(document.getElementById("msgEl").textContent) ? "" : "says nothing";
  }),

  "a laptop or a tablet on its side shows the whole instrument": async () => {
    const page = await browser.open(url);
    try {
      const cut = [];
      for (const [width, height] of [[1024, 768], [1180, 820], [1280, 720], [1366, 768], [1536, 864], [1920, 945]]) {
        await resize(page, width, height);
        const hidden = await page.run(() => document.documentElement.scrollHeight - innerHeight);
        if (hidden > 0) cut.push(`${width}x${height}: ${hidden} px hidden`);
      }
      return cut.join(", ");
    } finally {
      await page.close();
    }
  },

  "nothing is cut off on phones, tablets and computers": async () => {
    const page = await browser.open(url);
    try {
      const problems = [];
      for (const width of [320, 375, 481, 600, 641, 700, 761, 800, 1001, 1280]) {
        await resize(page, width, 812, width < 700);
        const cut = await page.run(() => {
          const plate = document.querySelector(".plate").getBoundingClientRect();
          const out = [...document.querySelectorAll("button, .cap, .bat, .keyset span, canvas")].filter((el) => {
            const box = el.getBoundingClientRect();
            return box.width && (box.left < plate.left + 8 || box.right > plate.right - 8);
          });
          const wide = document.documentElement.scrollWidth - document.documentElement.clientWidth;
          return out.length || wide > 0 ? `${out.length} controls (${out[0]?.textContent.trim() || out[0]?.className}), page ${wide} px too wide` : "";
        });
        if (cut) problems.push(`${width} px: ${cut}`);
      }
      return problems.join("; ");
    } finally {
      await page.close();
    }
  },

  "English only": async () => {
    const source = readFileSync(file, "utf8");
    const words = source.match(/[^\s<>"']*[ăâîșțĂÂÎȘȚ][^\s<>"']*|\b(?:Bara|inapoi|Goleste|Genereaza|Salveaza|Incarca|deschis|spatiu|ecou|Slotul|Claviatura|Tonica|Camp|Sol|Mi|Fa)\b/g) ?? [];
    return [...new Set(words)].slice(0, 5).join(", ");
  },
};

let code = 1;
try {
  code = await report({ ...checks, "zero script errors": async () => browser.errors.slice(0, 3).join(" | ") });
} finally {
  await browser.close();
}
process.exit(code);
