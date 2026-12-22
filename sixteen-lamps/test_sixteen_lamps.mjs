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
  "visualizer draws while playing": onPage(async () => {
    document.getElementById("btnPlay").click();
    const canvas = document.getElementById("viz");
    const end = performance.now() + 4000;
    while (performance.now() < end) {
      await new Promise((r) => setTimeout(r, 50));
      const { data } = canvas.getContext("2d").getImageData(0, 0, canvas.width, canvas.height);
      if (data.some((value, i) => i % 4 !== 3 && value > 90)) return "";
    }
    return "the canvas stays empty";
  }),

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
    const fader = document.querySelectorAll("#mixerEl input")[TRACKS.findIndex(({ k }) => k === "bass")];
    fader.value = 0;
    fader.dispatchEvent(new Event("input"));
    document.getElementById("distToggle").checked = true;
    document.getElementById("btnPlay").click();
    const bins = new Uint8Array(nodes.analyser.frequencyBinCount);
    for (const end = performance.now() + 1500; performance.now() < end;) {
      await new Promise((r) => setTimeout(r, 30));
      nodes.analyser.getByteFrequencyData(bins);
      if (bins.some(Boolean)) return "bass is still audible at volume 0";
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

  "letters play notes even after using a slider or a list": onPage(() => ["bpmInput", "presetSel"].filter((id) => {
    document.querySelectorAll(".hit").forEach((el) => el.classList.remove("hit"));
    const press = new KeyboardEvent("keydown", { key: "d", bubbles: true, cancelable: true });
    document.getElementById(id).dispatchEvent(press);
    return !press.defaultPrevented || !document.querySelector(".key.hit");
  }).join(", ")),

  "messages appear next to the buttons that cause them": onPage(() => {
    const distance = (id) => Math.abs(document.getElementById(id).getBoundingClientRect().top
      - document.getElementById("msgEl").getBoundingClientRect().top);
    return ["btnPlay", "btnRec", "btnSaveSlot"].filter((id) => distance(id) > 300).join(", ");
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
    const state = () => ["presetSel", "bpmInput", "swingInput", "rootSel"].map((id) => document.getElementById(id).value)
      .concat(document.getElementById("vBpm").textContent, document.getElementById("vSwing").textContent).join(" ");
    loadPreset("house");
    const before = state();
    document.getElementById("btnSaveSlot").click();
    loadPreset("trap");
    document.getElementById("btnLoadSlot").click();
    return state() === before ? "" : `shows "${state()}", saved "${before}"`;
  }),

  "effects set before the first play are kept": onPage(() => {
    for (const [id, value] of [["reverbMix", 0], ["delayMix", 0], ["filterInput", 400]]) {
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

  "fits a 375 px phone": async () => {
    const page = await browser.open(url);
    try {
      await page.call("Emulation.setDeviceMetricsOverride", { width: 375, height: 812, deviceScaleFactor: 1, mobile: true });
      const width = await page.run(() => document.documentElement.scrollWidth);
      return width > 375 ? `${width} px wide` : "";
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
