/* GreenKudi voice: talk to every trader in her own language.
 *
 * - Our voices: office staff record the consent message and the field questions
 *   once per language (for example Amara for Igbo), with their name and a version.
 * - In the market the officer plays them; the trader taps yes or no herself and
 *   her spoken answers are recorded, only if she agrees.
 * - In the office a colleague who speaks her language checks each recording and
 *   writes it in English. Checked recordings she agreed to share become training
 *   data for our own Nigerian-language model.
 *
 * Prototype: everything is kept in this browser (IndexedDB). Recorded voices
 * shipped with the app live in assets/voice/ and are listed in manifest.json.
 */
(function () {
  "use strict";

  const LANGS = [
    { id: "en", name: "English" },
    { id: "pcm", name: "Pidgin (Naijá)" },
    { id: "yo", name: "Yorùbá" },
    { id: "ig", name: "Igbo" },
    { id: "ha", name: "Hausa" },
  ];
  const langName = (id) => (LANGS.find((l) => l.id === id) || { name: id }).name;

  // What each recording says, in English: the script a speaker translates and records.
  const CONSENT = [
    { id: "consent_intro", label: "Greeting", say: "Good day. I am a loan officer working with GreenKudi. I will ask you some questions about your business, to see if you can get a loan." },
    { id: "consent_a", label: "Permission 1: record her answers", say: "First question: may I record your answers? They help us decide your loan. Only our team will listen. Tap the green tick for yes, or the red cross for no." },
    { id: "consent_b", label: "Permission 2: use her voice to teach the app", say: "Second question: may we also use your voice to teach our app your language? This is your choice. If you say no, you can still get the loan. You can change your mind at any time by telling any of our officers. Tap the green tick for yes, or the red cross for no." },
    { id: "thanks", label: "Thank you", say: "Thank you. We have your answers. Our office will check them and we will come back to you about the loan." },
  ];

  // ---------------------------------------------------------------- storage
  const DB_NAME = "greenkudi-voice";
  let dbp = null;
  function db() {
    if (dbp) return dbp;
    dbp = new Promise((resolve, reject) => {
      if (!window.indexedDB) return reject(new Error("This browser cannot store recordings."));
      const r = indexedDB.open(DB_NAME, 1);
      r.onupgradeneeded = () => {
        const d = r.result;
        if (!d.objectStoreNames.contains("voices")) d.createObjectStore("voices", { keyPath: "key" });
        if (!d.objectStoreNames.contains("recordings")) {
          const s = d.createObjectStore("recordings", { keyPath: "id" });
          s.createIndex("trader", "traderId");
        }
      };
      r.onsuccess = () => resolve(r.result);
      r.onerror = () => reject(r.error);
    });
    return dbp;
  }
  async function tx(store, mode, fn) {
    const d = await db();
    return new Promise((resolve, reject) => {
      const t = d.transaction(store, mode);
      const s = t.objectStore(store);
      let out;
      Promise.resolve(fn(s)).then((v) => { out = v; });
      t.oncomplete = () => resolve(out);
      t.onerror = () => reject(t.error);
      t.onabort = () => reject(t.error);
    });
  }
  const req = (r) => new Promise((resolve, reject) => { r.onsuccess = () => resolve(r.result); r.onerror = () => reject(r.error); });

  const put = (store, v) => tx(store, "readwrite", (s) => { s.put(v); });
  const del = (store, key) => tx(store, "readwrite", (s) => { s.delete(key); });
  const all = (store) => tx(store, "readonly", (s) => req(s.getAll()));
  const get = (store, key) => tx(store, "readonly", (s) => req(s.get(key)));

  const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 8);

  // ---------------------------------------------------------------- voices (prompts)
  let manifest = null;
  async function shipped() {
    if (manifest) return manifest;
    try {
      const r = await fetch("assets/voice/manifest.json", { cache: "no-cache" });
      manifest = r.ok ? await r.json() : {};
    } catch {
      manifest = {};
    }
    return manifest;
  }

  /** The best recording of a prompt in a language: one shipped with the app, else one made on this device. */
  async function findVoice(lang, promptId) {
    const m = await shipped();
    const f = m[lang] && m[lang][promptId];
    if (f) return { src: `assets/voice/${f.file}`, speaker: f.speaker || "GreenKudi team", version: f.version || 1, shipped: true };
    const v = await get("voices", `${lang}:${promptId}`).catch(() => null);
    if (v) return { src: URL.createObjectURL(v.blob), speaker: v.speaker, version: v.version, at: v.at, blob: v.blob };
    return null;
  }
  async function saveVoice(lang, promptId, blob, speaker) {
    const key = `${lang}:${promptId}`;
    const old = await get("voices", key).catch(() => null);
    const v = { key, lang, promptId, blob, speaker, version: old ? old.version + 1 : 1, at: new Date().toISOString() };
    await put("voices", v);
    return v;
  }
  const deleteVoice = (lang, promptId) => del("voices", `${lang}:${promptId}`);

  // ---------------------------------------------------------------- the trader's recordings
  async function addRecording(rec) {
    const r = Object.assign({ id: uid(), at: new Date().toISOString(), status: "pending", english: "", heard: null, training: false }, rec);
    await put("recordings", r);
    return r;
  }
  const recordings = () => all("recordings").catch(() => []);
  async function updateRecording(id, patch) {
    const r = await get("recordings", id);
    if (!r) return null;
    Object.assign(r, patch);
    await put("recordings", r);
    return r;
  }
  const deleteRecording = (id) => del("recordings", id);
  async function forTrader(traderId) {
    return (await recordings()).filter((r) => r.traderId === traderId);
  }

  // ---------------------------------------------------------------- recorder
  function recorderType() {
    if (!window.MediaRecorder) return null;
    for (const t of ["audio/webm;codecs=opus", "audio/mp4", "audio/webm", "audio/ogg;codecs=opus"]) {
      if (MediaRecorder.isTypeSupported && MediaRecorder.isTypeSupported(t)) return t;
    }
    return "";
  }
  const canRecord = () => !!(navigator.mediaDevices && navigator.mediaDevices.getUserMedia && window.MediaRecorder);

  /** Starts recording from the microphone. Returns { stop(): Promise<Blob> }. */
  async function startRecording() {
    if (!canRecord()) throw new Error("This browser cannot record. Use Chrome, Edge or Safari over https.");
    const stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true } });
    const type = recorderType();
    const mr = type ? new MediaRecorder(stream, { mimeType: type }) : new MediaRecorder(stream);
    const chunks = [];
    mr.ondataavailable = (e) => { if (e.data && e.data.size) chunks.push(e.data); };
    const started = Date.now();
    mr.start();
    return {
      started,
      stop: () => new Promise((resolve) => {
        mr.onstop = () => {
          stream.getTracks().forEach((t) => t.stop());
          const blob = new Blob(chunks, { type: mr.mimeType || type || "audio/webm" });
          blob.seconds = Math.round((Date.now() - started) / 1000);
          resolve(blob);
        };
        mr.stop();
      }),
    };
  }

  /** Plays a source; resolves when it ends. */
  let current = null;
  function play(src) {
    stopPlaying();
    return new Promise((resolve) => {
      const a = new Audio(src);
      current = a;
      a.onended = a.onerror = () => { if (current === a) current = null; resolve(); };
      a.play().catch(() => resolve());
    });
  }
  function stopPlaying() {
    if (current) { current.pause(); current = null; }
  }

  window.GKVoice = {
    LANGS, langName, CONSENT,
    findVoice, saveVoice, deleteVoice, shipped,
    addRecording, recordings, updateRecording, deleteRecording, forTrader,
    canRecord, startRecording, play, stopPlaying, uid,
  };
})();
