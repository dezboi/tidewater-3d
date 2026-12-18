import type { EnemyKind, MoveCategory, MoveFxStyle, WeaponFxStyle } from '../game/GameData';

// ============================================================================
// PROCEDURAL WEB AUDIO SYNTHESIZER & FOLEY ENGINE (ZERO EXTERNAL ASSETS)
// Covers exaggerated Turn-Based Combat FX (all 12 weapons, 16 martial/sword
// styles, crits, shield breaks, EMP, vehicle cannons, multi-wave explosions),
// Workshop/Dojo/Bookstore foley, footsteps, vehicle spool-ups & ambient bed.
// ============================================================================

export type AmbientSceneMode = 'outdoors_calm' | 'outdoors_rain' | 'interior' | 'battle';

// Tiny 44-byte valid silent PCM WAV to wake iOS Safari's hardware playback channel
const SILENT_WAV_URI = 'data:audio/wav;base64,UklGRigAAABXQVZFZm10IBIAAAABAAEARKwAAIhYAQACABAAAABkYXRhAgAAAAEA';

export class SoundEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private sfxGain: GainNode | null = null;
  private ambGain: GainNode | null = null;
  private noiseBuffer: AudioBuffer | null = null;

  private muted = false;
  private volume = 0.78;
  private unlocked = false;
  private iosAudioPrimed = false;
  private iosUnlockerEl: HTMLAudioElement | null = null;

  // Ambient continuous nodes
  private ambMode: AmbientSceneMode = 'outdoors_calm';
  private rainSource: AudioBufferSourceNode | null = null;
  private rainGain: GainNode | null = null;
  private droneOsc: OscillatorNode | null = null;
  private droneOsc2: OscillatorNode | null = null;
  private droneGain: GainNode | null = null;
  private battlePulseOsc: OscillatorNode | null = null;
  private battlePulseGain: GainNode | null = null;

  constructor() {
    try {
      const savedMute = localStorage.getItem('tidewater_sound_muted');
      if (savedMute === '1') this.muted = true;
    } catch {
      // ignore storage errors
    }
  }

  get isMuted(): boolean {
    return this.muted;
  }

  get isRunning(): boolean {
    return !!this.ctx && this.ctx.state === 'running';
  }

  /**
   * Primes iOS Safari's media playback channel so Web Audio plays even when the
   * iPhone hardware Silent Switch is toggled on (iOS 17+ AudioSession API + inline WAV).
   */
  private primeIosAudioRoute(): void {
    try {
      const nav = navigator as unknown as { audioSession?: { type: string } };
      if (nav.audioSession && nav.audioSession.type !== 'playback') {
        nav.audioSession.type = 'playback';
      }
    } catch {
      // ignore on browsers without navigator.audioSession
    }

    if (this.iosAudioPrimed) return;
    try {
      if (!this.iosUnlockerEl) {
        const a = document.createElement('audio');
        a.setAttribute('playsinline', '');
        a.setAttribute('webkit-playsinline', '');
        a.preload = 'auto';
        a.src = SILENT_WAV_URI;
        a.volume = 0.01;
        this.iosUnlockerEl = a;
      }
      const p = this.iosUnlockerEl.play();
      if (p && typeof p.then === 'function') {
        p.then(() => {
          this.iosAudioPrimed = true;
          this.iosUnlockerEl?.pause();
        }).catch(() => {
          // Will retry on next touchend/click gesture
        });
      } else {
        this.iosAudioPrimed = true;
      }
    } catch {
      // ignore
    }
  }

  private playSilentWebAudioTick(ctx: AudioContext): void {
    try {
      const buf = ctx.createBuffer(1, 1, 22050);
      const src = ctx.createBufferSource();
      src.buffer = buf;
      src.connect(ctx.destination);
      src.start(0);
    } catch {
      // ignore
    }
  }

  /** Must be called synchronously inside touchstart/touchend/click/keydown on iOS Safari */
  unlock(): void {
    this.primeIosAudioRoute();

    if (this.unlocked && this.ctx) {
      if (this.ctx.state !== 'running') {
        this.playSilentWebAudioTick(this.ctx);
        this.ctx.resume().then(() => {
          this.setAmbientMode(this.ambMode);
        }).catch(() => {});
      }
      return;
    }
    const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;

    try {
      this.ctx = new AudioCtx();
      this.masterGain = this.ctx.createGain();
      this.masterGain.gain.value = this.muted ? 0 : this.volume;
      this.masterGain.connect(this.ctx.destination);

      this.sfxGain = this.ctx.createGain();
      this.sfxGain.gain.value = 0.96;
      this.sfxGain.connect(this.masterGain);

      this.ambGain = this.ctx.createGain();
      this.ambGain.gain.value = 0.24;
      this.ambGain.connect(this.masterGain);

      this.noiseBuffer = this.createNoiseBuffer(this.ctx, 2.5);
      this.initAmbientBed();
      this.unlocked = true;

      this.playSilentWebAudioTick(this.ctx);
      if (this.ctx.state !== 'running') {
        this.ctx.resume().then(() => {
          this.setAmbientMode(this.ambMode);
        }).catch(() => {});
      }
      this.setAmbientMode(this.ambMode);
    } catch {
      // Browser blocked or unavailable audio hardware
    }
  }

  toggleMute(): boolean {
    this.muted = !this.muted;
    try {
      localStorage.setItem('tidewater_sound_muted', this.muted ? '1' : '0');
    } catch {
      // ignore
    }
    if (!this.muted) this.unlock();
    if (this.masterGain && this.ctx) {
      this.masterGain.gain.setTargetAtTime(this.muted ? 0 : this.volume, this.ctx.currentTime, 0.04);
    }
    if (!this.muted) this.playUiClick();
    return this.muted;
  }

  private ensureReady(): AudioContext | null {
    if (this.muted) return null;
    if (!this.ctx) this.unlock();
    if (!this.ctx || !this.sfxGain) return null;
    if (this.ctx.state !== 'running') {
      void this.ctx.resume();
    }
    return this.ctx;
  }

  private createNoiseBuffer(ctx: AudioContext, seconds: number): AudioBuffer {
    const length = Math.floor(ctx.sampleRate * seconds);
    const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    let b0 = 0, b1 = 0, b2 = 0;
    for (let i = 0; i < length; i++) {
      const white = Math.random() * 2 - 1;
      // Blend crisp white + warm pink noise
      b0 = 0.997 * b0 + white * 0.029;
      b1 = 0.985 * b1 + white * 0.032;
      b2 = 0.950 * b2 + white * 0.048;
      data[i] = Math.max(-1, Math.min(1, (b0 + b1 + b2 + white * 0.35) * 0.72));
    }
    return buffer;
  }

  private initAmbientBed(): void {
    if (!this.ctx || !this.ambGain || !this.noiseBuffer) return;
    const ctx = this.ctx;

    // 1. Rain / ocean surf filtered noise loop
    const rainSrc = ctx.createBufferSource();
    rainSrc.buffer = this.noiseBuffer;
    rainSrc.loop = true;
    const rainFilter = ctx.createBiquadFilter();
    rainFilter.type = 'bandpass';
    rainFilter.frequency.value = 1150;
    rainFilter.Q.value = 0.75;
    const rainG = ctx.createGain();
    rainG.gain.value = 0.0;
    rainSrc.connect(rainFilter);
    rainFilter.connect(rainG);
    rainG.connect(this.ambGain);
    rainSrc.start();
    this.rainSource = rainSrc;
    this.rainGain = rainG;

    // 2. Subtle warm cyberpunk city hum (detuned dual low sine/triangle)
    const osc1 = ctx.createOscillator();
    osc1.type = 'sine';
    osc1.frequency.value = 55; // A1
    const osc2 = ctx.createOscillator();
    osc2.type = 'triangle';
    osc2.frequency.value = 82.41; // E2
    const humFilter = ctx.createBiquadFilter();
    humFilter.type = 'lowpass';
    humFilter.frequency.value = 165;
    const humG = ctx.createGain();
    humG.gain.value = 0.0;
    osc1.connect(humFilter);
    osc2.connect(humFilter);
    humFilter.connect(humG);
    humG.connect(this.ambGain);
    osc1.start();
    osc2.start();
    this.droneOsc = osc1;
    this.droneOsc2 = osc2;
    this.droneGain = humG;

    // 3. Tense combat synth sub-pulse bed (only active during Turn-Based Battles!)
    const bOsc = ctx.createOscillator();
    bOsc.type = 'sawtooth';
    bOsc.frequency.value = 65.41; // C2
    const bFilter = ctx.createBiquadFilter();
    bFilter.type = 'lowpass';
    bFilter.frequency.value = 210;
    const lfo = ctx.createOscillator();
    lfo.type = 'sine';
    lfo.frequency.value = 2.4;
    const lfoGain = ctx.createGain();
    lfoGain.gain.value = 95;
    lfo.connect(lfoGain);
    lfoGain.connect(bFilter.frequency);
    const bG = ctx.createGain();
    bG.gain.value = 0.0;
    bOsc.connect(bFilter);
    bFilter.connect(bG);
    bG.connect(this.ambGain);
    bOsc.start();
    lfo.start();
    this.battlePulseOsc = bOsc;
    this.battlePulseGain = bG;
    void this.rainSource;
    void this.droneOsc;
    void this.droneOsc2;
    void this.battlePulseOsc;
  }

  setAmbientMode(mode: AmbientSceneMode): void {
    this.ambMode = mode;
    if (!this.ctx || !this.rainGain || !this.droneGain || !this.battlePulseGain) return;
    const now = this.ctx.currentTime;
    const rainTarget = mode === 'outdoors_rain' ? 0.34 : mode === 'outdoors_calm' ? 0.06 : 0.0;
    const humTarget = mode === 'interior' ? 0.22 : mode === 'battle' ? 0.14 : 0.12;
    const battleTarget = mode === 'battle' ? 0.26 : 0.0;

    this.rainGain.gain.setTargetAtTime(rainTarget, now, 0.35);
    this.droneGain.gain.setTargetAtTime(humTarget, now, 0.35);
    this.battlePulseGain.gain.setTargetAtTime(battleTarget, now, 0.22);
  }

  // --- Low-level Synthesis Helpers ---
  private tone(
    type: OscillatorType,
    freqStart: number,
    freqEnd: number,
    duration: number,
    gainPeak: number,
    delay = 0,
    filterHz?: number
  ): void {
    const ctx = this.ensureReady();
    if (!ctx || !this.sfxGain) return;
    const t0 = ctx.currentTime + delay;
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(Math.max(20, freqStart), t0);
    if (freqEnd !== freqStart) {
      osc.frequency.exponentialRampToValueAtTime(Math.max(20, freqEnd), t0 + duration);
    }

    g.gain.setValueAtTime(0.0001, t0);
    g.gain.linearRampToValueAtTime(gainPeak, t0 + Math.min(0.015, duration * 0.2));
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + duration);

    if (filterHz) {
      const flt = ctx.createBiquadFilter();
      flt.type = 'lowpass';
      flt.frequency.setValueAtTime(filterHz, t0);
      osc.connect(flt);
      flt.connect(g);
    } else {
      osc.connect(g);
    }
    g.connect(this.sfxGain);
    osc.start(t0);
    osc.stop(t0 + duration + 0.02);
  }

  private noiseBurst(
    duration: number,
    gainPeak: number,
    filterType: BiquadFilterType,
    freqStart: number,
    freqEnd: number,
    q = 1.0,
    delay = 0
  ): void {
    const ctx = this.ensureReady();
    if (!ctx || !this.sfxGain || !this.noiseBuffer) return;
    const t0 = ctx.currentTime + delay;
    const src = ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const flt = ctx.createBiquadFilter();
    flt.type = filterType;
    flt.Q.value = q;
    flt.frequency.setValueAtTime(Math.max(30, freqStart), t0);
    if (freqEnd !== freqStart) {
      flt.frequency.exponentialRampToValueAtTime(Math.max(30, freqEnd), t0 + duration);
    }
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.linearRampToValueAtTime(gainPeak, t0 + Math.min(0.012, duration * 0.18));
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + duration);

    src.connect(flt);
    flt.connect(g);
    g.connect(this.sfxGain);
    src.start(t0, Math.random() * 0.8, duration + 0.03);
  }

  // ==========================================================================
  // 1. TURN-BASED COMBAT SPECTACLE SFX
  // ==========================================================================

  playBattleStart(): void {
    // Dramatic synth brass lock-on + sub-boom
    this.tone('sawtooth', 110, 220, 0.28, 0.24, 0, 900);
    this.tone('sawtooth', 164.8, 329.6, 0.34, 0.22, 0.08, 1200);
    this.tone('triangle', 65, 42, 0.42, 0.34, 0.14);
    this.tone('sine', 880, 1320, 0.18, 0.16, 0.18);
  }

  playWeaponFx(fxStyle: WeaponFxStyle): void {
    switch (fxStyle) {
      case 'slug':
        // Punchy ballistic revolver crack + heavy sub punch
        this.noiseBurst(0.16, 0.52, 'bandpass', 1800, 280, 0.9);
        this.tone('triangle', 170, 42, 0.17, 0.45);
        this.tone('sine', 2400, 1200, 0.05, 0.12, 0.02);
        break;

      case 'flechette':
        // High-speed whistling needle dart shot
        this.noiseBurst(0.11, 0.36, 'highpass', 3200, 1400, 1.4);
        this.tone('sawtooth', 1150, 320, 0.1, 0.22, 0, 2600);
        this.tone('triangle', 220, 80, 0.09, 0.24);
        break;

      case 'gauss':
        // Magnetic coil whine -> hyper-velocity crack!
        this.tone('sine', 380, 1950, 0.14, 0.22, 0);
        this.noiseBurst(0.24, 0.56, 'bandpass', 2800, 340, 1.1, 0.08);
        this.tone('sawtooth', 260, 45, 0.26, 0.44, 0.08, 1100);
        break;

      case 'rail':
        // Massive ship-grade railgun charge + earth-shattering discharge!
        this.tone('sawtooth', 180, 1400, 0.16, 0.24, 0, 1800);
        this.noiseBurst(0.42, 0.65, 'lowpass', 3400, 180, 0.8, 0.1);
        this.tone('triangle', 160, 28, 0.45, 0.58, 0.1);
        this.tone('square', 920, 120, 0.32, 0.22, 0.1, 1400);
        break;

      case 'pulse':
        // Crisp cyan ion sidearm zap
        this.tone('sawtooth', 980, 210, 0.16, 0.26, 0, 2200);
        this.tone('sine', 1420, 360, 0.14, 0.2);
        break;

      case 'arc':
        // Crackling twin lightning arc bolts
        this.noiseBurst(0.18, 0.34, 'bandpass', 4200, 1600, 2.2);
        this.tone('square', 1320, 280, 0.14, 0.22, 0, 2600);
        this.tone('sawtooth', 760, 190, 0.16, 0.2, 0.04, 1900);
        break;

      case 'laser':
        // Piercing continuous Bluffs Prism beam!
        this.tone('sawtooth', 1480, 1220, 0.34, 0.22, 0, 3200);
        this.tone('sine', 2960, 2440, 0.32, 0.16, 0);
        this.noiseBurst(0.32, 0.24, 'bandpass', 3600, 2400, 2.4, 0.02);
        this.tone('triangle', 240, 90, 0.28, 0.28, 0.04);
        break;

      case 'plasma':
        // Superheated solar plasma lance roar + sizzle!
        this.noiseBurst(0.36, 0.48, 'bandpass', 1600, 320, 1.2);
        this.tone('sawtooth', 420, 88, 0.38, 0.42, 0, 1400);
        this.tone('sine', 840, 220, 0.3, 0.24, 0.03);
        break;

      case 'ion':
        // Shimmering scatter of ionized particle orbs
        this.tone('sine', 1120, 420, 0.13, 0.22);
        this.tone('triangle', 1680, 620, 0.12, 0.18, 0.03);
        this.noiseBurst(0.12, 0.22, 'highpass', 2400, 1200, 1.2);
        break;

      case 'cryo':
        // Sub-zero glittering blizzard gust + crystal shatter chimes!
        this.noiseBurst(0.34, 0.4, 'bandpass', 5200, 1800, 1.6);
        this.tone('sine', 2400, 3200, 0.18, 0.18, 0.03);
        this.tone('sine', 3100, 1950, 0.22, 0.15, 0.09);
        this.tone('triangle', 340, 110, 0.24, 0.24, 0.05);
        break;

      case 'graviton':
        // Reality-bending implosion bass bend + dark singularity snap!
        this.tone('sine', 240, 36, 0.26, 0.46, 0);
        this.tone('sawtooth', 120, 480, 0.22, 0.24, 0.16, 950);
        this.noiseBurst(0.32, 0.45, 'lowpass', 900, 140, 1.6, 0.14);
        this.tone('triangle', 95, 28, 0.38, 0.52, 0.18);
        break;

      case 'aether':
        // Founders Aether Annihilator — ethereal chord + cosmic nova boom!
        this.tone('sine', 523.25, 1046.5, 0.38, 0.22, 0);
        this.tone('sine', 659.25, 1318.5, 0.38, 0.18, 0.03);
        this.tone('triangle', 783.99, 1568, 0.38, 0.18, 0.06);
        this.tone('sawtooth', 180, 32, 0.5, 0.55, 0.08, 1200);
        this.noiseBurst(0.45, 0.52, 'bandpass', 2600, 220, 0.9, 0.08);
        break;
    }
  }

  playMoveFx(category: MoveCategory, fxStyle: MoveFxStyle): void {
    if (category === 'sword_style') {
      // Base razor steel whoosh + harmonic ring
      this.noiseBurst(0.18, 0.38, 'bandpass', 3800, 950, 1.8);
      this.tone('sawtooth', 1350, 420, 0.15, 0.22, 0, 3200);

      if (fxStyle === 'iaijutsu_draw') {
        // Iconic anime flash-draw: crisp high metallic *SHING!* + razor cleave
        this.tone('sine', 2850, 3900, 0.22, 0.22, 0);
        this.tone('triangle', 1900, 520, 0.18, 0.24, 0.06);
        this.tone('sine', 160, 48, 0.24, 0.42, 0.06);
      } else if (fxStyle === 'crimson_cleave') {
        // Roaring heavy heated vibro-cleaver
        this.tone('sawtooth', 260, 58, 0.32, 0.44, 0.02, 1100);
        this.noiseBurst(0.28, 0.48, 'lowpass', 1800, 260, 1.0, 0.03);
      } else if (fxStyle === 'arc_sever') {
        // Electrified katana slash
        this.tone('square', 1600, 340, 0.18, 0.22, 0.02, 2800);
        this.noiseBurst(0.22, 0.34, 'highpass', 3400, 1600, 2.0, 0.02);
      } else if (fxStyle === 'tempest_petals') {
        // Shimmering wind-blade chimes
        this.tone('sine', 1760, 2349, 0.16, 0.15, 0.02);
        this.tone('sine', 2093, 1568, 0.16, 0.14, 0.06);
      } else if (fxStyle === 'aether_rift') {
        // Space-rending violet-gold dimensional tear!
        this.tone('sine', 3300, 880, 0.32, 0.24, 0);
        this.tone('sawtooth', 210, 36, 0.44, 0.5, 0.04, 1400);
        this.tone('sine', 659.25, 1318.5, 0.36, 0.18, 0.06);
        this.noiseBurst(0.36, 0.44, 'bandpass', 3400, 320, 1.1, 0.04);
      } else {
        // Vibro-slash / twin moon / saber thrust
        this.tone('sine', 2100, 920, 0.14, 0.18, 0.02);
        this.tone('triangle', 220, 75, 0.14, 0.28, 0.03);
      }
    } else {
      // MARTIAL ARTS — dynamic kinetic wind + body blow / chi shockwave
      this.noiseBurst(0.13, 0.34, 'bandpass', 1100, 260, 0.9);
      this.tone('triangle', 185, 48, 0.16, 0.46, 0.02);

      if (fxStyle === 'iron_palm' || fxStyle === 'seismic_slam') {
        // Booming shockwave gong / seismic floor crack!
        this.tone('sine', 140, 26, 0.38, 0.56, 0.02);
        this.noiseBurst(0.3, 0.5, 'lowpass', 1200, 140, 0.8, 0.03);
      } else if (fxStyle === 'dragon_upper') {
        // Blazing skyward fire spiral!
        this.tone('sawtooth', 160, 760, 0.28, 0.28, 0, 1400);
        this.noiseBurst(0.3, 0.44, 'bandpass', 850, 2400, 1.1, 0.02);
      } else if (fxStyle === 'void_counter') {
        // Resonant Hollow Archivist chi chime + sub drop
        this.tone('sine', 880, 1760, 0.22, 0.2, 0);
        this.tone('sine', 210, 40, 0.34, 0.48, 0.05);
      } else if (fxStyle === 'cyclone_kick') {
        // Aerial whip-crack kick
        this.noiseBurst(0.2, 0.42, 'bandpass', 2400, 520, 1.4);
        this.tone('triangle', 460, 110, 0.18, 0.34, 0.02);
      }
    }
  }

  playImpact(isCrit: boolean, hitShield: boolean): void {
    if (hitShield) {
      // Crystalline high-tech energy shield deflection ring
      this.tone('sine', 1240, 680, 0.16, 0.24);
      this.tone('triangle', 1860, 920, 0.14, 0.16, 0.02);
    } else {
      // Heavy crunchy kinetic impact
      this.tone('triangle', 150, 38, 0.15, 0.42);
      this.noiseBurst(0.11, 0.38, 'lowpass', 1400, 220, 0.9);
    }
    if (isCrit) {
      // Exaggerated CRIT bass drop + bright metallic ring!
      this.tone('sine', 95, 28, 0.32, 0.54, 0.01);
      this.tone('sine', 1567.98, 2093, 0.22, 0.22, 0.02);
      this.tone('triangle', 2349, 1568, 0.24, 0.18, 0.06);
    }
  }

  playVehicleCannon(): void {
    // Heavy twin mounted vehicle blasters + repulsor bass
    this.tone('sawtooth', 360, 62, 0.24, 0.42, 0, 1200);
    this.noiseBurst(0.22, 0.46, 'bandpass', 1600, 260, 0.9);
    this.tone('sawtooth', 420, 74, 0.22, 0.38, 0.09, 1400);
    this.noiseBurst(0.22, 0.44, 'bandpass', 1900, 280, 0.9, 0.09);
  }

  playEmp(): void {
    // Iconic cyberpunk EMP discharge wave + electronic power-down whine!
    this.tone('sine', 1200, 52, 0.48, 0.44, 0);
    this.tone('sawtooth', 620, 38, 0.44, 0.24, 0.03, 1400);
    this.noiseBurst(0.36, 0.34, 'bandpass', 3600, 480, 2.0, 0.04);
  }

  playGuard(): void {
    // Clean energy barrier lock-in hum
    this.tone('sine', 330, 523.25, 0.2, 0.24, 0);
    this.tone('triangle', 659.25, 783.99, 0.22, 0.18, 0.05);
  }

  playHeal(): void {
    // Med-stim pneumatic hiss + warm ascending healing chord
    this.noiseBurst(0.14, 0.22, 'highpass', 3200, 5200, 1.2);
    this.tone('sine', 523.25, 659.25, 0.2, 0.2, 0.06);
    this.tone('sine', 659.25, 783.99, 0.22, 0.2, 0.14);
    this.tone('sine', 783.99, 1046.5, 0.28, 0.22, 0.22);
  }

  playEnemyAttack(kind: EnemyKind): void {
    if (kind === 'directorate_drone') {
      this.tone('sawtooth', 1280, 290, 0.22, 0.26, 0, 2200);
      this.tone('sine', 820, 210, 0.2, 0.2, 0.05);
    } else if (kind === 'pursuit_interceptor') {
      this.tone('sawtooth', 520, 82, 0.26, 0.36, 0, 1400);
      this.noiseBurst(0.22, 0.38, 'bandpass', 1600, 320, 1.0);
    } else {
      this.noiseBurst(0.18, 0.42, 'bandpass', 1500, 260, 0.9);
      this.tone('triangle', 190, 48, 0.2, 0.38);
    }
  }

  playDeathExplosion(waveIdx: number): void {
    // Multi-wave dramatic slow-motion overload detonation!
    const pitchScale = Math.max(0.65, 1.0 - waveIdx * 0.1);
    this.noiseBurst(0.46, 0.58, 'lowpass', 2200 * pitchScale, 120, 0.8);
    this.tone('sawtooth', 140 * pitchScale, 24, 0.48, 0.52, 0, 650);
    this.tone('triangle', 480 * pitchScale, 68, 0.3, 0.24, 0.04);
  }

  playVictoryFanfare(): void {
    // Crisp triumphant cyberpunk synth fanfare arpeggio
    const notes = [523.25, 659.25, 783.99, 1046.5];
    notes.forEach((n, i) => {
      this.tone('triangle', n, n * 1.005, 0.26 + i * 0.05, 0.2, i * 0.09);
      this.tone('sine', n * 0.5, n * 0.5, 0.26 + i * 0.05, 0.14, i * 0.09);
    });
  }

  playDefeatTone(): void {
    this.tone('sawtooth', 260, 140, 0.35, 0.24, 0, 800);
    this.tone('sawtooth', 190, 75, 0.5, 0.26, 0.22, 600);
  }

  playEscapeWhoosh(): void {
    this.noiseBurst(0.26, 0.32, 'bandpass', 600, 2400, 1.2);
    this.tone('sine', 340, 720, 0.2, 0.16);
  }

  // ==========================================================================
  // 2. WORLD, WORKSHOP, DOJO, BOOKSTORE & UI FOLEY SFX
  // ==========================================================================

  playUiClick(): void {
    this.tone('sine', 760, 920, 0.045, 0.11);
  }

  playForgeCraft(): void {
    // Metallic anvil clang + hot plasma quench + upgrade chord
    this.tone('triangle', 1420, 1180, 0.26, 0.26, 0);
    this.tone('sine', 2840, 2100, 0.22, 0.18, 0);
    this.noiseBurst(0.22, 0.28, 'highpass', 2400, 4800, 1.1, 0.08);
    this.tone('sine', 523.25, 783.99, 0.28, 0.2, 0.18);
  }

  playDojoLearn(): void {
    // Resonant taiko strike + zen bell chime
    this.tone('sine', 130, 52, 0.34, 0.44, 0);
    this.tone('sine', 880, 880, 0.45, 0.2, 0.1);
    this.tone('sine', 1318.5, 1318.5, 0.4, 0.14, 0.16);
  }

  playBookRead(): void {
    // Crisp paper page-turn + discovery chime
    this.noiseBurst(0.11, 0.18, 'bandpass', 2600, 1400, 1.4, 0);
    this.tone('sine', 587.33, 880, 0.22, 0.16, 0.09);
    this.tone('sine', 880, 1174.66, 0.26, 0.16, 0.17);
  }

  playMineOre(): void {
    this.noiseBurst(0.12, 0.3, 'bandpass', 1800, 620, 1.2);
    this.tone('triangle', 320, 95, 0.12, 0.28);
    this.tone('sine', 1640, 2180, 0.14, 0.16, 0.07);
  }

  playCollectRelic(): void {
    const notes = [659.25, 880, 1174.66, 1567.98];
    notes.forEach((n, i) => this.tone('sine', n, n * 1.01, 0.22, 0.18, i * 0.07));
  }

  playRelayToggle(on: boolean): void {
    this.tone('square', on ? 420 : 320, on ? 720 : 220, 0.08, 0.16, 0, 1400);
  }

  playCircuitSolved(): void {
    this.tone('sawtooth', 180, 540, 0.3, 0.22, 0, 1200);
    this.tone('sine', 523.25, 1046.5, 0.32, 0.2, 0.14);
  }

  playDoorSlide(): void {
    this.noiseBurst(0.18, 0.2, 'bandpass', 1400, 620, 1.2);
    this.tone('sine', 260, 410, 0.14, 0.12);
  }

  playVehicleMount(vehId: string, mounting: boolean): void {
    if (vehId === 'bike') {
      this.tone('sawtooth', mounting ? 85 : 160, mounting ? 210 : 65, 0.28, 0.22, 0, 650);
    } else {
      // Hover Bike / Hover Car futuristic repulsor turbine spool-up!
      this.tone('sine', mounting ? 120 : 440, mounting ? 480 : 110, 0.38, 0.22);
      this.tone('triangle', mounting ? 240 : 620, mounting ? 740 : 180, 0.34, 0.14, 0.04);
    }
  }

  playMissionComplete(): void {
    // Celebratory cyberpunk contract-cleared chord + shimmering credit deposit!
    const chord = [523.25, 659.25, 783.99, 1046.5, 1318.5];
    chord.forEach((n, i) => {
      this.tone('triangle', n, n * 1.006, 0.34 + i * 0.04, 0.22, i * 0.075);
      this.tone('sine', n * 0.5, n * 0.5, 0.32, 0.14, i * 0.075);
    });
    // Crisp metallic credit-deposit shimmer at the peak
    this.tone('sine', 1567.98, 2093.0, 0.24, 0.16, 0.34);
    this.tone('sine', 2093.0, 2637.0, 0.28, 0.14, 0.42);
  }

  playObjectiveUpdate(): void {
    // Crisp ascending two-note confirmation chime for chain legs, salvage pods, & bounty milestones
    this.tone('triangle', 587.33, 880, 0.18, 0.18, 0);
    this.tone('sine', 880, 1174.66, 0.24, 0.18, 0.09);
  }

  playFootstep(onStairs: boolean, indoor: boolean): void {
    const freq = indoor ? 360 : onStairs ? 620 : 460;
    this.noiseBurst(0.038, 0.09, 'bandpass', freq, freq * 0.6, 1.4);
    this.tone('triangle', indoor ? 120 : 160, 75, 0.035, 0.06);
  }
}

export const soundFX = new SoundEngine();
