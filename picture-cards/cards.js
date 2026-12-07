const themes = window.pictureCardThemes;
const themeSelect = document.querySelector("#theme");
const count = document.querySelector("#count");
const progress = document.querySelector("#progress");
const picture = document.querySelector("#picture");
const word = document.querySelector("#word");
const meaning = document.querySelector("#meaning");
const previous = document.querySelector("#previous");
const next = document.querySelector("#next");
const speak = document.querySelector("#speak");
const status = document.querySelector("#audio-status");
const storageKey = "little-island-picture-card";

let themeIndex = 0;
let cardIndex = 0;
let audioContext;
let audioSource;
let audioCache;
let playRequest = 0;

for (const theme of themes) {
  themeSelect.add(new Option(`${theme.zh} · ${theme.cards.length} 張`, theme.id));
}

function readPosition(position) {
  const [id, page] = position.split("/");
  const selectedTheme = themes.findIndex(theme => theme.id === id);
  if (selectedTheme < 0) return false;

  themeIndex = selectedTheme;
  const index = Number(page) - 1;
  const length = themes[themeIndex].cards.length;
  cardIndex = Number.isInteger(index) && index >= 0 && index < length ? index : 0;
  return true;
}

function stopSpeech() {
  playRequest += 1;
  if (audioSource) {
    audioSource.stop();
    audioSource = undefined;
  }
  window.speechSynthesis?.cancel();
  status.textContent = "";
}

function renderCard() {
  stopSpeech();
  const theme = themes[themeIndex];
  const [en, zh] = theme.cards[cardIndex];
  const columns = 6;
  const rows = Math.ceil(theme.cards.length / columns);
  const x = (cardIndex % columns) * 100 / (columns - 1);
  const y = rows === 1 ? 0 : Math.floor(cardIndex / columns) * 100 / (rows - 1);
  picture.style.backgroundImage = `url("./${theme.id}.webp")`;
  picture.style.backgroundSize = `${columns * 100}% ${rows * 100}%`;
  picture.style.backgroundPosition = `${x}% ${y}%`;
  word.textContent = en;
  meaning.textContent = zh;
  themeSelect.value = theme.id;
  count.textContent = `${cardIndex + 1} / ${theme.cards.length}`;
  progress.max = theme.cards.length;
  progress.value = cardIndex + 1;

  previous.disabled = themeIndex === 0 && cardIndex === 0;
  next.disabled = themeIndex === themes.length - 1 && cardIndex === theme.cards.length - 1;
  const position = `${theme.id}/${cardIndex + 1}`;
  if (location.hash !== `#${position}`) history.replaceState(null, "", `#${position}`);
  try { localStorage.setItem(storageKey, position); } catch { /* Browser storage can be disabled. */ }
}

function flip(step) {
  if (step === -1 && previous.disabled || step === 1 && next.disabled) return;
  cardIndex += step;
  if (cardIndex < 0) {
    themeIndex -= 1;
    cardIndex = themes[themeIndex].cards.length - 1;
  } else if (cardIndex >= themes[themeIndex].cards.length) {
    themeIndex += 1;
    cardIndex = 0;
  }
  renderCard();
}

function loadAudio(theme) {
  if (audioCache?.id === theme.id) return audioCache.promise;
  const promise = fetch(`./${theme.id}.mp3`)
    .then(response => {
      if (!response.ok) throw new Error("Audio could not load");
      return response.arrayBuffer();
    })
    .then(bytes => audioContext.decodeAudioData(bytes))
    .catch(error => {
      if (audioCache?.promise === promise) audioCache = undefined;
      throw error;
    });
  audioCache = { id: theme.id, promise };
  return promise;
}

function speakWithBrowser(en, request) {
  if (!window.speechSynthesis || !window.SpeechSynthesisUtterance) {
    status.textContent = "發音未能載入，請再試一次。";
    return;
  }
  const utterance = new SpeechSynthesisUtterance(en);
  utterance.lang = "en-US";
  utterance.voice = speechSynthesis.getVoices().find(voice => voice.lang === "en-US") ?? null;
  utterance.rate = 0.8;
  utterance.onerror = () => {
    if (request === playRequest) status.textContent = "發音未能播放，請再試一次。";
  };
  speechSynthesis.speak(utterance);
}

async function playWord() {
  stopSpeech();
  const request = playRequest;
  const theme = themes[themeIndex];
  const [en, , offsetMs, durationMs] = theme.cards[cardIndex];
  const Audio = window.AudioContext || window.webkitAudioContext;
  if (!Audio) {
    speakWithBrowser(en, request);
    return;
  }

  try {
    audioContext ??= new Audio();
    status.textContent = "發音載入中…";
    const [, buffer] = await Promise.all([audioContext.resume(), loadAudio(theme)]);
    if (request !== playRequest) return;
    status.textContent = "";

    const source = audioContext.createBufferSource();
    source.buffer = buffer;
    source.playbackRate.value = 0.9;
    source.connect(audioContext.destination);
    source.onended = () => {
      if (audioSource === source) audioSource = undefined;
      source.disconnect();
    };
    source.start(0, offsetMs / 1000, durationMs / 1000);
    audioSource = source;
  } catch {
    if (request !== playRequest) return;
    status.textContent = "";
    speakWithBrowser(en, request);
  }
}

themeSelect.addEventListener("change", () => {
  readPosition(themeSelect.value);
  renderCard();
});
previous.addEventListener("click", () => flip(-1));
next.addEventListener("click", () => flip(1));
speak.addEventListener("click", playWord);
window.addEventListener("hashchange", () => {
  if (readPosition(location.hash.slice(1))) renderCard();
});
document.addEventListener("keydown", event => {
  if (event.altKey || event.ctrlKey || event.metaKey || event.target.closest("select")) return;
  if (event.key === "ArrowLeft" || event.key === "ArrowRight") {
    event.preventDefault();
    flip(event.key === "ArrowLeft" ? -1 : 1);
  }
});

if (!readPosition(location.hash.slice(1))) {
  try { readPosition(localStorage.getItem(storageKey) || ""); } catch { /* Start at the first card. */ }
}
renderCard();
