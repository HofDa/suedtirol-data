// Each scene selects a motif. Offsets are semitones above each story's tonic.
const motifs = {
  opening: [0, 7, 12, 4], lift: [0, 4, 7, 12, 16], hover: [7, 12, 7],
  shade: [12, 7, 3, 0], pulse: [0, 7, 4, 7, 12, 7], close: [7, 4, 0],
  flutter: [12, 19, 16, 24, 19, 16], meadow: [4, 7, 14, 12], wood: [7, 3, 0, 7],
};
type Motif = keyof typeof motifs;
type Score = { root: number; beat: number; voice: OscillatorType; scenes: Record<string, Motif> };
const scores: Record<string, Score> = {
  emigration: { root: 59, beat: .32, voice: 'sine', scenes: {
    start: 'opening', born: 'hover', trend: 'lift', mask: 'pulse', dach: 'meadow',
    young: 'shade', education: 'shade', return: 'hover', why: 'wood', map: 'pulse',
    prices: 'hover', end: 'close',
  } },
  guests: { root: 64, beat: .3, voice: 'sine', scenes: {
    start: 'opening', plus: 'lift', season: 'pulse', average: 'hover', history: 'lift',
    more: 'meadow', pressure: 'shade', spread: 'pulse', prices: 'wood', end: 'close',
  } },
  land: { root: 57, beat: .33, voice: 'triangle', scenes: {
    start: 'opening', perhead: 'hover', valleys: 'meadow', pace: 'pulse', pitches: 'pulse',
    growth: 'lift', price: 'shade', dear: 'shade', wages: 'wood', trend: 'lift', race: 'hover', end: 'close',
  } },
  butterflies: { root: 72, beat: .28, voice: 'sine', scenes: {
    inventar: 'flutter', wiese: 'meadow', wald: 'wood', methode: 'close',
  } },
  speck: { root: 60, beat: .3, voice: 'triangle', scenes: {
    start: 'opening', local: 'shade', origin: 'pulse', loop: 'hover', history: 'lift',
    share: 'hover', farms: 'meadow', where: 'pulse', farmer: 'wood', end: 'close',
  } },
  tourism: { root: 62, beat: .34, voice: 'sine', scenes: {
    start: 'opening', boom: 'lift', plateau: 'hover', growth: 'lift', crash: 'shade',
    record: 'lift', spread: 'meadow', red: 'shade', few: 'hover', leader: 'opening',
    race: 'pulse', risers: 'lift', end: 'close',
  } },
  apples: { root: 65, beat: .32, voice: 'triangle', scenes: {
    start: 'opening', yield: 'lift', where: 'meadow', top: 'pulse', harvest: 'opening',
    swing: 'pulse', area: 'shade', golden: 'hover', club: 'lift', prices: 'pulse',
    payout: 'hover', revenue: 'lift', growers: 'meadow', exports: 'pulse', end: 'close',
  } },
};

export function createSoundtrack(button: HTMLButtonElement, page: string) {
  const score = scores[page];
  let context: AudioContext | undefined;
  let bus: GainNode | undefined;
  let repeat: number | undefined;
  let scene = '';
  let wanted = false;
  let inStory = true;
  let lastTick = 0;
  button.hidden = !score || !window.AudioContext;

  function playNote(audio: AudioContext, dest: AudioNode, midi: number, start: number, duration: number, level: number, type: OscillatorType = score.voice) {
    const oscillator = audio.createOscillator();
    const envelope = audio.createGain();
    oscillator.type = type;
    oscillator.frequency.value = 440 * 2 ** ((midi - 69) / 12);
    envelope.gain.setValueAtTime(.0001, start);
    envelope.gain.exponentialRampToValueAtTime(level, start + .018);
    envelope.gain.exponentialRampToValueAtTime(.0001, start + duration);
    oscillator.connect(envelope).connect(dest);
    oscillator.start(start);
    oscillator.stop(start + duration);
    oscillator.onended = () => { oscillator.disconnect(); envelope.disconnect(); };
  }

  function fadeOut() {
    window.clearTimeout(repeat);
    if (!bus || !context) return;
    const previous = bus;
    previous.gain.setTargetAtTime(0, context.currentTime, .012);
    window.setTimeout(() => previous.disconnect(), 90);
    bus = undefined;
  }

  function sync() {
    fadeOut();
    const audio = context;
    if (!audio || audio.state !== 'running' || !wanted || !inStory || document.hidden || !scene) return;
    const output = audio.createGain();
    output.gain.value = .14;
    output.connect(audio.destination);
    bus = output;
    const motif = score.scenes[scene] ?? 'opening';
    const notes = motifs[motif];
    function phrase() {
      const start = audio!.currentTime + .025;
      playNote(audio!, output, score.root - 12, start, score.beat * 5, .33);
      notes.forEach((note, index) => playNote(audio!, output, score.root + note, start + index * score.beat, score.beat * 2, .48));
      if (motif !== 'close') repeat = window.setTimeout(phrase, score.beat * 8000);
    }
    phrase();
  }

  button.addEventListener('click', async () => {
    wanted = !wanted;
    button.setAttribute('aria-pressed', String(wanted));
    if (!wanted) { fadeOut(); return; }
    try {
      context ??= new AudioContext();
      await context.resume();
      sync();
    } catch {
      wanted = false;
      button.setAttribute('aria-pressed', 'false');
      fadeOut();
    }
  });
  document.addEventListener('visibilitychange', sync);
  window.addEventListener('pagehide', fadeOut);
  window.addEventListener('pageshow', sync);

  return {
    step(id: string) { if (scene !== id) { scene = id; sync(); } },
    view(active: boolean) { if (inStory !== active) { inStory = active; sync(); } },
    /** Soft tactile blip when scrubbing marks or navigating (only while sound is enabled). */
    tick(pitchOffset = 0) {
      if (!wanted || !context || context.state !== 'running' || !score) return;
      const now = performance.now();
      if (now - lastTick < 55) return;
      lastTick = now;
      playNote(context, context.destination, score.root + 12 + pitchOffset, context.currentTime + .005, .09, .055, 'sine');
    },
    /** Joyful completion chime when reaching the final step (only while sound is enabled). */
    fanfare() {
      if (!wanted || !context || context.state !== 'running' || !score) return;
      const start = context.currentTime + .04;
      [0, 4, 7, 12, 16].forEach((semi, idx) => {
        playNote(context!, context!.destination, score.root + semi, start + idx * .075, .42, .065, 'triangle');
      });
    },
  };
}
