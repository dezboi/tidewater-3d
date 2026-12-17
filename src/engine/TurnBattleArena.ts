import {
  COMBAT_MOVES,
  WEAPONS,
  type CombatMoveDef,
  type EnemyKind,
  type WeaponDef,
  type WeaponId
} from '../game/GameData';
import { soundFX } from './SoundEngine';

export type BattleSceneTheme = 'docks' | 'stacks' | 'viaduct' | 'bluffs' | 'vespera' | 'dojo';

export interface BattleEnemySpec {
  id: string;
  name: string;
  kind: EnemyKind;
  maxHp: number;
  maxShield: number;
  damage: number;
  rewardCr: number;
  isSparring?: boolean;
}

export interface BattleInitOpts {
  enemy: BattleEnemySpec;
  locationName: string;
  theme: BattleSceneTheme;
  backdropCanvas: HTMLCanvasElement | null;
  playerHp: number;
  playerShield: number;
  playerVehicleId: string | null; // null if on foot; 'bike' | 'hover_bike' | 'hover_car' if mounted
  playerVehHull: number;
  stims: number;
  ownedWeapons: Set<WeaponId>;
  activeWeaponId: WeaponId;
  learnedMoves: Set<string>;
  onFinish: (result: {
    outcome: 'victory' | 'defeat' | 'escaped';
    playerHp: number;
    playerShield: number;
    playerVehHull: number;
    stims: number;
    activeWeaponId: WeaponId;
    enemy: BattleEnemySpec;
  }) => void;
}

interface FxParticle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  color: string;
  life: number;
  maxLife: number;
  gravity: number;
  shape: 'spark' | 'shard' | 'orb' | 'petal' | 'ring';
  rot: number;
  vrot: number;
}

interface SlashArc {
  x: number;
  y: number;
  radius: number;
  startAngle: number;
  endAngle: number;
  color: string;
  accent: string;
  width: number;
  life: number;
  maxLife: number;
  tilt: number;
}

interface EnergyBeam {
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  color: string;
  accent: string;
  width: number;
  jagged: boolean;
  life: number;
  maxLife: number;
}

interface FloatingNum {
  x: number;
  y: number;
  vy: number;
  text: string;
  color: string;
  scale: number;
  life: number;
  maxLife: number;
}

interface Afterimage {
  x: number;
  y: number;
  color: string;
  alpha: number;
  isSword: boolean;
}

export class TurnBattleArena {
  private overlay: HTMLElement;
  private canvas: HTMLCanvasElement;
  private ctx: CanvasRenderingContext2D;
  private controlsEl: HTMLElement;
  private logEl: HTMLElement;
  private hudEl: HTMLElement;

  private active = false;
  private opts: BattleInitOpts | null = null;
  private rafId = 0;
  private lastTs = 0;

  // Turn & Combat State
  private pHp = 100;
  private pShd = 60;
  private pFocus = 35;
  private pGuard = false;
  private pBurn = 0;
  private pVehHull = 100;
  private stims = 2;
  private activeWeaponId: WeaponId = 'pulse_pistol';
  private selectedMoveId = 'sw_vibro_slash';

  private eHp = 80;
  private eShd = 30;
  private eStun = 0;
  private eBurn = 0;
  private turnPhase: 'player_input' | 'animating' | 'enemy_turn' | 'victory_seq' | 'defeat_seq' | 'done' = 'player_input';
  private phaseTimer = 0;

  // Dynamic Visual Spectacle State
  private pX = 240;
  private pY = 265;
  private pBaseX = 240;
  private pBaseY = 265;
  private pHitShake = 0;
  private pPose: 'idle' | 'lunge' | 'slash' | 'shoot' | 'guard' | 'hurt' | 'down' = 'idle';

  private eX = 680;
  private eY = 265;
  private eBaseX = 680;
  private eBaseY = 265;
  private eHitShake = 0;
  private ePose: 'idle' | 'lunge' | 'shoot' | 'hurt' | 'dying' = 'idle';
  private eDeathProg = 0;

  private camShake = 0;
  private camZoom = 1.0;
  private camZoomTarget = 1.0;
  private hitStop = 0;
  private flashColor = '#ffffff';
  private flashAlpha = 0;
  private spotColor = '#5ceef7';
  private spotIntensity = 0.25;
  private time = 0;

  private particles: FxParticle[] = [];
  private slashes: SlashArc[] = [];
  private beams: EnergyBeam[] = [];
  private floats: FloatingNum[] = [];
  private ghosts: Afterimage[] = [];
  private pendingEvents: Array<{ delay: number; fn: () => void }> = [];
  private cachedBackdrop: HTMLCanvasElement | null = null;

  // Top-of-screen Pulldown Menu & Submenu State
  private openMenu: 'weapons' | 'moves' | 'tactical' | null = null;
  private openSubmenu: string | null = null;

  constructor() {
    this.overlay = document.getElementById('battle-overlay')!;
    this.canvas = document.getElementById('battle-canvas') as HTMLCanvasElement;
    this.ctx = this.canvas.getContext('2d')!;
    this.controlsEl = document.getElementById('battle-controls')!;
    this.logEl = document.getElementById('battle-log')!;
    this.hudEl = document.getElementById('battle-hud-bars')!;

    // Clicking anywhere outside the top pulldown menu bar cleanly closes open pulldowns
    this.overlay.addEventListener('pointerdown', e => {
      if (!this.openMenu) return;
      if (!this.controlsEl.contains(e.target as Node)) {
        this.openMenu = null;
        this.openSubmenu = null;
        this.renderCommandControls();
      }
    });
  }

  get isOpen(): boolean {
    return this.active;
  }

  start(opts: BattleInitOpts): void {
    this.opts = opts;
    this.active = true;
    this.pHp = opts.playerHp;
    this.pShd = opts.playerShield;
    this.pFocus = 40;
    this.pGuard = false;
    this.pBurn = 0;
    this.pVehHull = opts.playerVehHull;
    this.stims = opts.stims;
    this.activeWeaponId = opts.ownedWeapons.has(opts.activeWeaponId)
      ? opts.activeWeaponId
      : (Array.from(opts.ownedWeapons)[0] ?? 'pulse_pistol');
    const firstMove = COMBAT_MOVES.find(m => opts.learnedMoves.has(m.id));
    this.selectedMoveId = firstMove?.id ?? 'sw_vibro_slash';

    this.eHp = opts.enemy.maxHp;
    this.eShd = opts.enemy.maxShield;
    this.eStun = 0;
    this.eBurn = 0;
    this.turnPhase = 'player_input';
    this.phaseTimer = 0;
    this.openMenu = null;
    this.openSubmenu = null;

    this.pX = this.pBaseX;
    this.pY = this.pBaseY;
    this.eX = this.eBaseX;
    this.eY = this.eBaseY;
    this.pPose = 'idle';
    this.ePose = 'idle';
    this.eDeathProg = 0;
    this.camShake = 0;
    this.camZoom = 1.08;
    this.camZoomTarget = 1.0;
    this.hitStop = 0;
    this.flashAlpha = 0.5;
    this.flashColor = '#5ceef7';
    this.spotColor = '#5ceef7';
    this.spotIntensity = 0.35;

    this.particles = [];
    this.slashes = [];
    this.beams = [];
    this.floats = [];
    this.ghosts = [];
    this.pendingEvents = [];

    // Pre-render the blurred location backdrop ONCE for locked 60fps performance on desktop & mobile!
    const bgCanvas = document.createElement('canvas');
    bgCanvas.width = this.canvas.width;
    bgCanvas.height = this.canvas.height;
    const bgCtx = bgCanvas.getContext('2d');
    if (bgCtx) {
      this.drawBlurredLocationBackdrop(bgCtx, bgCanvas.width, bgCanvas.height, opts.theme, opts.backdropCanvas);
    }
    this.cachedBackdrop = bgCanvas;

    this.overlay.classList.add('open');
    soundFX.setAmbientMode('battle');
    soundFX.playBattleStart();
    this.setLog(
      opts.enemy.isSparring
        ? `⚔ DOJO SPARRING — ${opts.enemy.name} steps onto the mat! Open Weapons, Moves, or Tactical from the top bar.`
        : `⚔ ENCOUNTER AT ${opts.locationName.toUpperCase()} — ${opts.enemy.name} locks on! Choose from the top pulldown menus.`
    );
    this.renderHudBars();
    this.renderCommandControls();

    this.lastTs = performance.now();
    cancelAnimationFrame(this.rafId);
    const loop = (now: number) => {
      if (!this.active) return;
      this.rafId = requestAnimationFrame(loop);
      const rawDt = Math.min(0.05, (now - this.lastTs) / 1000);
      this.lastTs = now;
      this.step(rawDt);
      this.draw();
    };
    this.rafId = requestAnimationFrame(loop);
  }

  private setLog(msg: string): void {
    this.logEl.textContent = msg;
  }

  private queue(delay: number, fn: () => void): void {
    this.pendingEvents.push({ delay, fn });
  }

  private renderHudBars(): void {
    if (!this.opts) return;
    const pHpPct = Math.max(0, Math.min(100, this.pHp));
    const pShdPct = Math.max(0, Math.min(100, (this.pShd / 60) * 100));
    const pFocPct = Math.max(0, Math.min(100, this.pFocus));
    const eHpPct = Math.max(0, Math.min(100, (this.eHp / this.opts.enemy.maxHp) * 100));
    const eShdPct = this.opts.enemy.maxShield > 0 ? Math.max(0, Math.min(100, (this.eShd / this.opts.enemy.maxShield) * 100)) : 0;

    const vehBadge = this.opts.playerVehicleId
      ? `<span class="pill-tag">RIDE: ${this.opts.playerVehicleId.replace('_', ' ').toUpperCase()} · HULL ${Math.round(this.pVehHull)}%</span>`
      : '';
    const eStatus = [
      this.eStun > 0 ? '<span class="pill-tag">⚡ STUNNED</span>' : '',
      this.eBurn > 0 ? '<span class="pill-warn">🔥 BURN</span>' : ''
    ].join('');

    this.hudEl.innerHTML = `
      <div class="bh-side">
        <div class="bh-name">COURIER ${this.pGuard ? '<span class="pill-tag">🛡 GUARD</span>' : ''} ${vehBadge}</div>
        <div class="bh-row"><span>HP</span><div class="bh-bar"><div class="bh-fill hp" style="width:${pHpPct}%"></div></div><strong>${Math.round(this.pHp)}/100</strong></div>
        <div class="bh-row"><span>SHD</span><div class="bh-bar"><div class="bh-fill shd" style="width:${pShdPct}%"></div></div><strong>${Math.round(this.pShd)}/60</strong></div>
        <div class="bh-row"><span>FOC</span><div class="bh-bar"><div class="bh-fill foc" style="width:${pFocPct}%"></div></div><strong>${Math.round(this.pFocus)}/100</strong></div>
      </div>
      <div class="bh-vs">
        <div class="bh-loc">${this.opts.locationName}</div>
        <div class="bh-turn ${this.turnPhase === 'player_input' ? 'your' : ''}">${this.turnPhase === 'player_input' ? 'YOUR TURN' : this.turnPhase === 'victory_seq' ? 'VICTORY!' : this.turnPhase === 'defeat_seq' ? 'DEFEATED' : 'COMBAT FX'}</div>
      </div>
      <div class="bh-side right">
        <div class="bh-name">${this.opts.enemy.name} ${eStatus}</div>
        <div class="bh-row"><span>HP</span><div class="bh-bar"><div class="bh-fill ehp" style="width:${eHpPct}%"></div></div><strong>${Math.max(0, Math.round(this.eHp))}/${this.opts.enemy.maxHp}</strong></div>
        ${this.opts.enemy.maxShield > 0 ? `<div class="bh-row"><span>SHD</span><div class="bh-bar"><div class="bh-fill shd" style="width:${eShdPct}%"></div></div><strong>${Math.max(0, Math.round(this.eShd))}/${this.opts.enemy.maxShield}</strong></div>` : ''}
      </div>
    `;
  }

  private renderWeaponSubmenu(id: string, label: string, accent: string, list: WeaponDef[], locked: boolean): string {
    const isSubOpen = this.openSubmenu === id;
    const itemsHtml = list.length
      ? list.map(w => {
          const canUse = !locked && this.pFocus >= w.focusCost;
          const activeMark = w.id === this.activeWeaponId ? '<span class="pill-tag">ACTIVE</span>' : '';
          return `<button class="bm-leaf ${canUse ? '' : 'locked'}" data-fire-weap="${w.id}" ${canUse ? '' : 'disabled'}>
            <div class="bm-leaf-top">
              <strong style="color:${w.color}">${w.name}</strong> ${activeMark}
              <span class="bm-cost ${this.pFocus >= w.focusCost ? '' : 'low'}">${w.focusCost}F</span>
            </div>
            <div class="bm-leaf-sub">${w.damage * w.hits} dmg (${w.hits} hit${w.hits > 1 ? 's' : ''}) · ${w.specialLabel}</div>
          </button>`;
        }).join('')
      : `<div class="bm-empty">No ${label.toLowerCase()} weapons forged yet — visit Weapon Workshop!</div>`;

    return `
      <div class="bm-sub-item ${isSubOpen ? 'open' : ''}" data-sub-hover="${id}">
        <button class="bm-sub-trigger ${isSubOpen ? 'active' : ''}" data-sub-toggle="${id}">
          <span><strong style="color:${accent}">${label}</strong> <small>(${list.length})</small></span>
          <span class="bm-arrow">${isSubOpen ? '▾' : '▸'}</span>
        </button>
        <div class="bm-submenu">${itemsHtml}</div>
      </div>
    `;
  }

  private renderMoveSubmenu(id: string, label: string, accent: string, list: CombatMoveDef[], locked: boolean): string {
    const isSubOpen = this.openSubmenu === id;
    const itemsHtml = list.length
      ? list.map(m => {
          const canUse = !locked && this.pFocus >= m.focusCost;
          return `<button class="bm-leaf ${canUse ? '' : 'locked'}" data-exec-move="${m.id}" ${canUse ? '' : 'disabled'}>
            <div class="bm-leaf-top">
              <strong style="color:${m.color}">${m.name}</strong>
              <span class="bm-cost ${this.pFocus >= m.focusCost ? '' : 'low'}">${m.focusCost}F</span>
            </div>
            <div class="bm-leaf-sub"><span class="bm-style">${m.styleName}</span> · ${m.damage * m.hits} dmg · ${m.specialLabel}</div>
          </button>`;
        }).join('')
      : `<div class="bm-empty">Train at Iron Tide Dojo or read Bookstore manuals to unlock!</div>`;

    return `
      <div class="bm-sub-item ${isSubOpen ? 'open' : ''}" data-sub-hover="${id}">
        <button class="bm-sub-trigger ${isSubOpen ? 'active' : ''}" data-sub-toggle="${id}">
          <span><strong style="color:${accent}">${label}</strong> <small>(${list.length})</small></span>
          <span class="bm-arrow">${isSubOpen ? '▾' : '▸'}</span>
        </button>
        <div class="bm-submenu">${itemsHtml}</div>
      </div>
    `;
  }

  private renderCommandControls(): void {
    if (!this.opts) return;
    const locked = this.turnPhase !== 'player_input';
    if (locked) {
      this.openMenu = null;
      this.openSubmenu = null;
    }

    const ownedWeaps = WEAPONS.filter(w => this.opts!.ownedWeapons.has(w.id));
    const projWeaps = ownedWeaps.filter(w => w.category === 'projectile');
    const enerWeaps = ownedWeaps.filter(w => w.category === 'energy');
    const partWeaps = ownedWeaps.filter(w => w.category === 'particle');

    const learnedMoves = COMBAT_MOVES.filter(m => this.opts!.learnedMoves.has(m.id));
    const maMoves = learnedMoves.filter(m => m.category === 'martial_arts');
    const swMoves = learnedMoves.filter(m => m.category === 'sword_style');

    const weaponsPanel = this.openMenu === 'weapons'
      ? `<div class="bm-dropdown">
          <div class="bm-drop-hdr">SELECT WEAPON CATEGORY ▸</div>
          ${this.renderWeaponSubmenu('w_proj', 'Projectile', '#ffbb66', projWeaps, locked)}
          ${this.renderWeaponSubmenu('w_ener', 'Energy', '#5ceef7', enerWeaps, locked)}
          ${this.renderWeaponSubmenu('w_part', 'Particle', '#d699ff', partWeaps, locked)}
        </div>`
      : '';

    const movesPanel = this.openMenu === 'moves'
      ? `<div class="bm-dropdown">
          <div class="bm-drop-hdr">SELECT FIGHTING DISCIPLINE ▸</div>
          ${this.renderMoveSubmenu('m_ma', 'Martial Arts', '#ff9642', maMoves, locked)}
          ${this.renderMoveSubmenu('m_sw', 'Sword Styles', '#5ceef7', swMoves, locked)}
        </div>`
      : '';

    const vehItem = this.opts.playerVehicleId
      ? `<button class="bm-leaf ${locked || this.pFocus < 15 ? 'locked' : ''}" id="bc-veh-fire" ${locked || this.pFocus < 15 ? 'disabled' : ''}>
          <div class="bm-leaf-top"><strong style="color:#f5ca64">🚗 Vehicle Twin Cannon</strong><span class="bm-cost ${this.pFocus >= 15 ? '' : 'low'}">15F</span></div>
          <div class="bm-leaf-sub">56 dmg · Mounted chassis barrage · Shield shred</div>
        </button>`
      : '';

    const tacticalPanel = this.openMenu === 'tactical'
      ? `<div class="bm-dropdown bm-dropdown-tactical">
          <div class="bm-drop-hdr">TACTICAL &amp; SUPPORT</div>
          ${vehItem}
          <button class="bm-leaf ${locked || this.pFocus < 20 ? 'locked' : ''}" id="bc-emp" ${locked || this.pFocus < 20 ? 'disabled' : ''}>
            <div class="bm-leaf-top"><strong style="color:#5ceef7">⚡ EMP Shockwave</strong><span class="bm-cost ${this.pFocus >= 20 ? '' : 'low'}">20F</span></div>
            <div class="bm-leaf-sub">Strips all enemy shields &amp; stuns for 2 turns</div>
          </button>
          <button class="bm-leaf ${locked ? 'locked' : ''}" id="bc-guard" ${locked ? 'disabled' : ''}>
            <div class="bm-leaf-top"><strong style="color:#8fd9ff">🛡 Defensive Guard</strong><span class="bm-cost">+28F</span></div>
            <div class="bm-leaf-sub">Halves incoming damage · Recharges +28 Focus &amp; +18 Shield</div>
          </button>
          <button class="bm-leaf ${locked || this.stims <= 0 || this.pHp >= 100 ? 'locked' : ''}" id="bc-stim" ${locked || this.stims <= 0 || this.pHp >= 100 ? 'disabled' : ''}>
            <div class="bm-leaf-top"><strong style="color:#6effa6">✚ Med-Stim (${this.stims} left)</strong><span class="bm-cost">0F</span></div>
            <div class="bm-leaf-sub">Restores +55 HP &amp; +20 Shield immediately</div>
          </button>
          <button class="bm-leaf ${locked ? 'locked' : ''}" id="bc-escape" ${locked ? 'disabled' : ''}>
            <div class="bm-leaf-top"><strong style="color:#cbd9e6">💨 Disengage</strong><span class="bm-cost">0F</span></div>
            <div class="bm-leaf-sub">Pop smoke capsule &amp; exit cleanly back to the street</div>
          </button>
        </div>`
      : '';

    this.controlsEl.innerHTML = `
      <div class="bm-bar">
        <div class="bm-menus">
          <div class="bm-root ${this.openMenu === 'weapons' ? 'open' : ''}">
            <button class="bm-trigger combat-trig ${this.openMenu === 'weapons' ? 'active' : ''}" id="menu-weapons" ${locked ? 'disabled' : ''}>
              🔫 Weapons <span class="bm-count">(${ownedWeaps.length})</span> ▾
            </button>
            ${weaponsPanel}
          </div>

          <div class="bm-root ${this.openMenu === 'moves' ? 'open' : ''}">
            <button class="bm-trigger cyan-trig ${this.openMenu === 'moves' ? 'active' : ''}" id="menu-moves" ${locked ? 'disabled' : ''}>
              ⚔ Moves <span class="bm-count">(${learnedMoves.length})</span> ▾
            </button>
            ${movesPanel}
          </div>

          <div class="bm-root ${this.openMenu === 'tactical' ? 'open' : ''}">
            <button class="bm-trigger amber-trig ${this.openMenu === 'tactical' ? 'active' : ''}" id="menu-tactical" ${locked ? 'disabled' : ''}>
              ⚡ Tactical ▾
            </button>
            ${tacticalPanel}
          </div>
        </div>

        <div class="bm-right">
          <span class="bm-focus-pill">FOC ${Math.round(this.pFocus)}/100</span>
          <button class="btn" id="bc-sound" style="padding:4px 8px;font-size:11px;" title="Toggle Sound [M]">${soundFX.isMuted ? '🔇' : '🔊'}</button>
        </div>
      </div>
    `;

    // Bind Top-Level Pulldown Triggers
    const toggleTop = (menu: 'weapons' | 'moves' | 'tactical', defaultSub: string | null) => {
      if (locked) return;
      soundFX.playUiClick();
      if (this.openMenu === menu) {
        this.openMenu = null;
        this.openSubmenu = null;
      } else {
        this.openMenu = menu;
        // On desktop (>720px), auto-open first submenu for instant visibility; on mobile let user tap or expand smoothly
        this.openSubmenu = window.innerWidth > 720 ? defaultSub : defaultSub;
      }
      this.renderCommandControls();
    };

    this.controlsEl.querySelector('#menu-weapons')?.addEventListener('click', () => {
      const defSub = projWeaps.length ? 'w_proj' : enerWeaps.length ? 'w_ener' : 'w_part';
      toggleTop('weapons', defSub);
    });
    this.controlsEl.querySelector('#menu-moves')?.addEventListener('click', () => {
      const defSub = swMoves.length ? 'm_sw' : 'm_ma';
      toggleTop('moves', defSub);
    });
    this.controlsEl.querySelector('#menu-tactical')?.addEventListener('click', () => {
      toggleTop('tactical', null);
    });

    // Bind Submenu Toggles (Desktop hover/click selects submenu without accidentally closing on click; Mobile toggles accordion!)
    const isDesktopFlyout = window.matchMedia('(hover: hover)').matches && window.innerWidth > 720;
    this.controlsEl.querySelectorAll<HTMLButtonElement>('[data-sub-toggle]').forEach(btn => {
      btn.onclick = (e) => {
        e.stopPropagation();
        const subId = btn.dataset.subToggle!;
        soundFX.playUiClick();
        if (isDesktopFlyout) {
          this.openSubmenu = subId;
        } else {
          this.openSubmenu = this.openSubmenu === subId ? null : subId;
        }
        this.renderCommandControls();
      };
    });
    if (isDesktopFlyout) {
      this.controlsEl.querySelectorAll<HTMLElement>('[data-sub-hover]').forEach(el => {
        el.addEventListener('mouseenter', () => {
          const subId = el.dataset.subHover!;
          if (this.openSubmenu !== subId) {
            this.openSubmenu = subId;
            this.renderCommandControls();
          }
        });
      });
    }

    // Bind Leaf Action Execution (Weapons, Moves, Tactical, Sound)
    this.controlsEl.querySelectorAll<HTMLButtonElement>('[data-fire-weap]').forEach(btn => {
      btn.onclick = () => {
        const w = WEAPONS.find(x => x.id === btn.dataset.fireWeap);
        if (!w) return;
        this.activeWeaponId = w.id;
        this.openMenu = null;
        this.openSubmenu = null;
        this.executeWeaponAttack(w);
      };
    });
    this.controlsEl.querySelectorAll<HTMLButtonElement>('[data-exec-move]').forEach(btn => {
      btn.onclick = () => {
        const m = COMBAT_MOVES.find(x => x.id === btn.dataset.execMove);
        if (!m) return;
        this.selectedMoveId = m.id;
        this.openMenu = null;
        this.openSubmenu = null;
        this.executeMoveAttack(m);
      };
    });
    this.controlsEl.querySelector('#bc-veh-fire')?.addEventListener('click', () => {
      this.openMenu = null; this.openSubmenu = null; this.executeVehicleBarrage();
    });
    this.controlsEl.querySelector('#bc-emp')?.addEventListener('click', () => {
      this.openMenu = null; this.openSubmenu = null; this.executeEmp();
    });
    this.controlsEl.querySelector('#bc-guard')?.addEventListener('click', () => {
      this.openMenu = null; this.openSubmenu = null; this.executeGuard();
    });
    this.controlsEl.querySelector('#bc-stim')?.addEventListener('click', () => {
      this.openMenu = null; this.openSubmenu = null; this.executeStim();
    });
    this.controlsEl.querySelector('#bc-escape')?.addEventListener('click', () => {
      this.openMenu = null; this.openSubmenu = null; this.executeEscape();
    });
    this.controlsEl.querySelector('#bc-sound')?.addEventListener('click', () => {
      soundFX.toggleMute();
      this.renderCommandControls();
    });
  }

  // ============================================================================
  // PLAYER TURN ACTIONS & EXAGGERATED SPECTACLE SEQUENCES
  // ============================================================================
  private executeWeaponAttack(w: WeaponDef): void {
    if (this.turnPhase !== 'player_input' || this.pFocus < w.focusCost) return;
    this.turnPhase = 'animating';
    this.pGuard = false;
    this.pFocus = Math.max(0, Math.min(100, this.pFocus - w.focusCost + (w.focusCost === 0 ? 10 : 0)));
    this.spotColor = w.color;
    this.spotIntensity = 0.72;
    this.camZoomTarget = 1.07;
    this.pPose = 'shoot';
    this.setLog(`🔫 ${w.name} — ${w.specialLabel}!`);
    this.renderHudBars();
    this.renderCommandControls();

    const hits = w.hits;
    for (let h = 0; h < hits; h++) {
      this.queue(0.14 + h * 0.16, () => {
        soundFX.playWeaponFx(w.fxStyle);
        const yOff = (h - (hits - 1) * 0.5) * 20;
        const sx = this.pX + 54;
        const sy = this.pY - 58 + yOff;
        const tx = this.eX - 18;
        const ty = this.eY - 58 + yOff * 0.6;

        // Exaggerated weapon FX by category & style!
        if (w.category === 'projectile') {
          this.beams.push({
            x1: sx, y1: sy, x2: tx, y2: ty,
            color: w.color, accent: w.accent,
            width: w.fxStyle === 'rail' ? 22 : w.fxStyle === 'gauss' ? 12 : 7,
            jagged: false, life: w.fxStyle === 'rail' ? 0.42 : 0.22, maxLife: w.fxStyle === 'rail' ? 0.42 : 0.22
          });
          this.spawnExplosion(sx, sy, w.accent, 10, 'spark');
          if (w.fxStyle === 'rail') {
            this.slashes.push({ x: tx, y: ty, radius: 95, startAngle: 0, endAngle: Math.PI * 2, color: w.color, accent: w.accent, width: 10, life: 0.42, maxLife: 0.42, tilt: 0 });
          }
        } else if (w.category === 'energy') {
          this.beams.push({
            x1: sx, y1: sy, x2: tx, y2: ty,
            color: w.color, accent: w.accent,
            width: w.fxStyle === 'plasma' ? 28 : w.fxStyle === 'laser' ? 18 : 11,
            jagged: w.fxStyle === 'arc',
            life: w.fxStyle === 'laser' || w.fxStyle === 'plasma' ? 0.46 : 0.28,
            maxLife: w.fxStyle === 'laser' || w.fxStyle === 'plasma' ? 0.46 : 0.28
          });
          this.spawnExplosion(sx, sy, w.color, 12, 'orb');
        } else {
          // Particle weapons: swirling vortexes, cryo crystal waves, ionized cascades, aether nova!
          this.beams.push({
            x1: sx, y1: sy, x2: tx, y2: ty,
            color: w.color, accent: w.accent,
            width: w.fxStyle === 'aether' ? 32 : w.fxStyle === 'graviton' ? 24 : 14,
            jagged: w.fxStyle === 'ion',
            life: 0.48, maxLife: 0.48
          });
          this.slashes.push({
            x: tx, y: ty,
            radius: w.fxStyle === 'aether' ? 125 : w.fxStyle === 'graviton' ? 105 : 75,
            startAngle: 0, endAngle: Math.PI * 2,
            color: w.color, accent: w.accent, width: 12,
            life: 0.52, maxLife: 0.52, tilt: 0
          });
          this.spawnExplosion(tx, ty, w.color, 26, w.fxStyle === 'cryo' ? 'shard' : 'orb');
          this.spawnExplosion(tx, ty, w.accent, 16, 'spark');
        }

        this.applyDamageToEnemy(w.damage, w.color, w.special);
      });
    }

    this.queue(0.45 + hits * 0.16, () => this.finishPlayerAction());
  }

  private executeMoveAttack(m: CombatMoveDef): void {
    if (this.turnPhase !== 'player_input' || this.pFocus < m.focusCost) return;
    this.turnPhase = 'animating';
    this.pGuard = false;
    this.pFocus = Math.max(0, Math.min(100, this.pFocus - m.focusCost + (m.focusCost === 0 ? 10 : 0)));
    this.spotColor = m.color;
    this.spotIntensity = 0.85;
    this.camZoomTarget = 1.12;
    const isSword = m.category === 'sword_style';
    this.pPose = isSword ? 'slash' : 'lunge';
    this.setLog(`${isSword ? '⚔' : '🥊'} ${m.name} (${m.styleName})!`);
    this.renderHudBars();
    this.renderCommandControls();

    // Dramatic dash-lunge across the side-view stage leaving glowing afterimages!
    for (let g = 0; g < 4; g++) {
      this.queue(g * 0.045, () => {
        this.ghosts.push({
          x: this.pBaseX + (this.eBaseX - this.pBaseX - 95) * (g / 4),
          y: this.pBaseY,
          color: m.color,
          alpha: 0.72,
          isSword
        });
      });
    }
    this.queue(0.14, () => {
      this.pX = this.eBaseX - 108;
      if (m.fxStyle === 'cyclone_kick' || m.fxStyle === 'seismic_slam' || m.fxStyle === 'dragon_upper') {
        this.pY = this.pBaseY - 46;
      }
    });

    for (let h = 0; h < m.hits; h++) {
      this.queue(0.18 + h * 0.13, () => {
        soundFX.playMoveFx(m.category, m.fxStyle);
        const tx = this.eX;
        const ty = this.eY - 58;
        if (isSword) {
          // Giant exaggerated sword slash crescents!
          const big = m.fxStyle === 'crimson_cleave' || m.fxStyle === 'aether_rift' || m.fxStyle === 'iaijutsu_draw';
          this.slashes.push({
            x: tx, y: ty,
            radius: big ? 132 : 94,
            startAngle: -Math.PI * 0.75 + h * 0.6,
            endAngle: Math.PI * 0.55 + h * 0.6,
            color: m.color, accent: m.accent,
            width: big ? 20 : 13,
            life: 0.44, maxLife: 0.44,
            tilt: h % 2 === 0 ? -0.45 : 0.45
          });
          if (m.fxStyle === 'twin_moon' || m.fxStyle === 'aether_rift') {
            this.slashes.push({
              x: tx, y: ty, radius: 118,
              startAngle: Math.PI * 0.15, endAngle: Math.PI * 1.45,
              color: m.accent, accent: m.color, width: 15,
              life: 0.48, maxLife: 0.48, tilt: 0.5
            });
          }
          if (m.fxStyle === 'iaijutsu_draw' || m.fxStyle === 'aether_rift') {
            this.beams.push({
              x1: 60, y1: ty + 32, x2: 880, y2: ty - 42,
              color: m.color, accent: m.accent, width: m.fxStyle === 'aether_rift' ? 28 : 16,
              jagged: m.fxStyle === 'aether_rift', life: 0.52, maxLife: 0.52
            });
          }
          if (m.fxStyle === 'arc_sever') {
            this.beams.push({
              x1: this.pX + 40, y1: ty - 30, x2: tx, y2: ty + 10,
              color: '#4deeff', accent: '#ffea75', width: 14, jagged: true, life: 0.42, maxLife: 0.42
            });
          }
          this.spawnExplosion(tx, ty, m.color, m.fxStyle === 'tempest_petals' ? 22 : 16, m.fxStyle === 'tempest_petals' ? 'petal' : 'shard');
        } else {
          // Exaggerated Martial Arts kinetic bursts, flaming launchers, & shockwave rings!
          this.slashes.push({
            x: tx + (Math.random() - 0.5) * 32,
            y: ty + (Math.random() - 0.5) * 28,
            radius: m.fxStyle === 'seismic_slam' ? 135 : 88,
            startAngle: 0, endAngle: Math.PI * 2,
            color: m.color, accent: m.accent,
            width: m.fxStyle === 'seismic_slam' ? 18 : 11,
            life: 0.38, maxLife: 0.38, tilt: 0
          });
          if (m.fxStyle === 'dragon_upper') {
            this.beams.push({
              x1: tx, y1: this.eBaseY + 10, x2: tx + 18, y2: 40,
              color: '#ff5c38', accent: '#ffea75', width: 26, jagged: true, life: 0.46, maxLife: 0.46
            });
          }
          this.spawnExplosion(tx, ty, m.color, 20, 'spark');
          this.spawnExplosion(tx, ty, m.accent, 10, 'orb');
        }

        if (m.special === 'guard_up') {
          this.pShd = Math.min(60, this.pShd + 16);
        }
        this.applyDamageToEnemy(m.damage, m.color, m.special);
      });
    }

    this.queue(0.45 + m.hits * 0.13, () => {
      this.pX = this.pBaseX;
      this.pY = this.pBaseY;
      this.finishPlayerAction();
    });
  }

  private executeVehicleBarrage(): void {
    if (this.turnPhase !== 'player_input' || this.pFocus < 15) return;
    this.turnPhase = 'animating';
    this.pFocus -= 15;
    this.pPose = 'shoot';
    this.spotColor = '#f5ca64';
    this.spotIntensity = 0.8;
    this.camZoomTarget = 1.09;
    this.setLog('🚗 Mounted Vehicle Twin-Plasma Cannon Barrage!');
    this.renderHudBars();
    this.renderCommandControls();

    soundFX.playVehicleCannon();
    for (let h = 0; h < 2; h++) {
      this.queue(0.15 + h * 0.18, () => {
        this.beams.push({
          x1: this.pX + 68, y1: this.pY - 46 + h * 16,
          x2: this.eX - 10, y2: this.eY - 54 + h * 12,
          color: '#f5ca64', accent: '#5ceef7', width: 18, jagged: false, life: 0.36, maxLife: 0.36
        });
        this.spawnExplosion(this.eX, this.eY - 52, '#f5ca64', 20, 'spark');
        this.applyDamageToEnemy(28, '#f5ca64', 'shred');
      });
    }
    this.queue(0.68, () => this.finishPlayerAction());
  }

  private executeEmp(): void {
    if (this.turnPhase !== 'player_input' || this.pFocus < 20) return;
    this.turnPhase = 'animating';
    this.pFocus -= 20;
    this.spotColor = '#5ceef7';
    this.spotIntensity = 0.9;
    this.flashColor = '#5ceef7';
    this.flashAlpha = 0.55;
    this.camShake = 14;
    soundFX.playEmp();
    this.slashes.push({
      x: (this.pX + this.eX) * 0.5, y: this.eY - 50,
      radius: 260, startAngle: 0, endAngle: Math.PI * 2,
      color: '#5ceef7', accent: '#ffffff', width: 14, life: 0.55, maxLife: 0.55, tilt: 0
    });
    this.spawnExplosion(this.eX, this.eY - 58, '#5ceef7', 30, 'orb');
    this.eShd = 0;
    this.eStun = 2;
    this.eHp = Math.max(1, this.eHp - 16);
    this.floats.push({ x: this.eX, y: this.eY - 125, vy: -45, text: '⚡ SHIELDS STRIPPED · STUNNED!', color: '#5ceef7', scale: 1.15, life: 1.2, maxLife: 1.2 });
    this.setLog('⚡ EMP Shockwave obliterated enemy shields and stunned them!');
    this.renderHudBars();
    this.renderCommandControls();
    this.queue(0.75, () => this.finishPlayerAction());
  }

  private executeGuard(): void {
    if (this.turnPhase !== 'player_input') return;
    this.turnPhase = 'animating';
    this.pGuard = true;
    this.pPose = 'guard';
    this.pFocus = Math.min(100, this.pFocus + 28);
    this.pShd = Math.min(60, this.pShd + 18);
    this.spotColor = '#5ceef7';
    this.spotIntensity = 0.55;
    soundFX.playGuard();
    this.slashes.push({
      x: this.pX, y: this.pY - 54, radius: 74, startAngle: 0, endAngle: Math.PI * 2,
      color: '#5ceef7', accent: '#ffffff', width: 8, life: 0.45, maxLife: 0.45, tilt: 0
    });
    this.floats.push({ x: this.pX, y: this.pY - 115, vy: -35, text: '+28 FOCUS · +18 SHD', color: '#6ff7ff', scale: 1.0, life: 1.0, maxLife: 1.0 });
    this.setLog('🛡 Defensive Stance! Incoming damage halved, Focus & Shield recharged.');
    this.renderHudBars();
    this.renderCommandControls();
    this.queue(0.6, () => this.finishPlayerAction());
  }

  private executeStim(): void {
    if (this.turnPhase !== 'player_input' || this.stims <= 0) return;
    this.turnPhase = 'animating';
    this.stims -= 1;
    this.pHp = Math.min(100, this.pHp + 55);
    this.pShd = Math.min(60, this.pShd + 20);
    soundFX.playHeal();
    this.spawnExplosion(this.pX, this.pY - 55, '#6effa6', 22, 'orb');
    this.floats.push({ x: this.pX, y: this.pY - 120, vy: -40, text: '+55 HP', color: '#6effa6', scale: 1.25, life: 1.0, maxLife: 1.0 });
    this.setLog(`✚ Injected Med-Stim! Restored +55 HP (${this.stims} remaining).`);
    this.renderHudBars();
    this.renderCommandControls();
    this.queue(0.6, () => this.finishPlayerAction());
  }

  private executeEscape(): void {
    if (this.turnPhase !== 'player_input' || !this.opts) return;
    soundFX.playEscapeWhoosh();
    this.setLog('💨 Smoke capsule popped — disengaging cleanly back to the street!');
    this.finishBattle('escaped');
  }

  private applyDamageToEnemy(baseDmg: number, color: string, special?: string): void {
    let dmg = baseDmg;
    const crit = special === 'crit' ? Math.random() < 0.42 : Math.random() < 0.14;
    if (crit) dmg = Math.round(dmg * 1.45);
    const hitShield = this.eShd > 0 && special !== 'pierce';
    if (special === 'shred' && this.eShd > 0) dmg = Math.round(dmg * 1.4);

    let rem = dmg;
    if (hitShield) {
      const abs = Math.min(this.eShd, rem);
      this.eShd -= abs;
      rem -= abs;
    }
    if (rem > 0) this.eHp = Math.max(0, this.eHp - rem);
    if (special === 'stun' && Math.random() < 0.72) this.eStun = Math.max(this.eStun, 1);
    if (special === 'burn') this.eBurn = 2;

    soundFX.playImpact(crit, hitShield);
    this.eHitShake = 1.0;
    this.ePose = 'hurt';
    this.camShake = Math.max(this.camShake, crit ? 18 : 11);
    this.hitStop = crit ? 0.085 : 0.045;
    this.flashColor = color;
    this.flashAlpha = crit ? 0.45 : 0.24;
    this.spawnExplosion(this.eX, this.eY - 58, color, crit ? 24 : 14, 'spark');
    this.floats.push({
      x: this.eX + (Math.random() - 0.5) * 34,
      y: this.eY - 110 - Math.random() * 22,
      vy: -55,
      text: `${crit ? 'CRIT! ' : ''}-${dmg}`,
      color: crit ? '#ffea75' : color,
      scale: crit ? 1.4 : 1.15,
      life: 0.95,
      maxLife: 0.95
    });
    this.renderHudBars();
  }

  private finishPlayerAction(): void {
    this.pPose = 'idle';
    this.camZoomTarget = 1.0;
    this.spotIntensity = 0.3;

    if (this.eHp <= 0) {
      this.triggerEnemyDeathSpectacle();
      return;
    }

    // Apply enemy burn tick before enemy turn
    if (this.eBurn > 0) {
      this.eBurn -= 1;
      const bDmg = 10;
      this.eHp = Math.max(0, this.eHp - bDmg);
      soundFX.playImpact(false, false);
      this.spawnExplosion(this.eX, this.eY - 55, '#ff6838', 14, 'orb');
      this.floats.push({ x: this.eX, y: this.eY - 125, vy: -40, text: `🔥 -${bDmg}`, color: '#ff8844', scale: 1.05, life: 0.9, maxLife: 0.9 });
      this.renderHudBars();
      if (this.eHp <= 0) {
        this.triggerEnemyDeathSpectacle();
        return;
      }
    }

    // Start Enemy Turn!
    this.turnPhase = 'enemy_turn';
    this.renderHudBars();
    this.renderCommandControls();

    if (this.eStun > 0) {
      this.eStun -= 1;
      soundFX.playRelayToggle(false);
      this.spawnExplosion(this.eX, this.eY - 60, '#5ceef7', 12, 'spark');
      this.setLog(`⚡ ${this.opts!.enemy.name} is stunned and sparks uncontrollably!`);
      this.queue(0.85, () => this.beginPlayerTurn());
      return;
    }

    this.queue(0.45, () => this.executeEnemyAttack());
  }

  private executeEnemyAttack(): void {
    if (!this.opts || !this.active) return;
    const en = this.opts.enemy;
    this.ePose = en.kind === 'scrap_raider' ? 'lunge' : 'shoot';
    this.spotColor = '#ff4858';
    this.spotIntensity = 0.68;
    this.camZoomTarget = 1.06;

    const isHeavy = Math.random() < 0.32;
    const rawDmg = Math.round(en.damage * (isHeavy ? 1.45 : 1.0) * (this.pGuard ? 0.45 : 1.0));
    this.setLog(`⚠ ${en.name} unleashes ${isHeavy ? 'Overcharged Salvo' : 'Counter-Fire'}!`);

    soundFX.playEnemyAttack(en.kind);
    soundFX.playImpact(isHeavy, this.pShd > 0);
    this.beams.push({
      x1: this.eX - 42, y1: this.eY - 58,
      x2: this.pX + 20, y2: this.pY - 58,
      color: '#ff4858', accent: '#ffcf6b',
      width: isHeavy ? 18 : 10, jagged: en.kind === 'directorate_drone',
      life: 0.36, maxLife: 0.36
    });
    this.spawnExplosion(this.pX, this.pY - 55, '#ff4858', isHeavy ? 22 : 14, 'spark');
    this.camShake = isHeavy ? 16 : 9;
    this.flashColor = '#ff384c';
    this.flashAlpha = isHeavy ? 0.4 : 0.22;
    this.pHitShake = 1.0;
    this.pPose = 'hurt';

    let rem = rawDmg;
    if (this.opts.playerVehicleId && this.pVehHull > 0) {
      const hullDmg = Math.round(rawDmg * 0.7);
      this.pVehHull = Math.max(0, this.pVehHull - hullDmg);
      rem = Math.round(rawDmg * 0.35);
    }
    if (this.pShd > 0) {
      const abs = Math.min(this.pShd, rem);
      this.pShd -= abs;
      rem -= abs;
    }
    if (rem > 0) this.pHp = Math.max(0, this.pHp - rem);
    this.floats.push({
      x: this.pX, y: this.pY - 115, vy: -50,
      text: `${this.pGuard ? 'GUARDED ' : ''}-${rawDmg}`,
      color: '#ff6474', scale: 1.15, life: 0.95, maxLife: 0.95
    });
    this.renderHudBars();

    this.queue(0.7, () => {
      this.ePose = 'idle';
      this.pPose = 'idle';
      this.camZoomTarget = 1.0;
      if (this.pHp <= 0) {
        this.triggerPlayerDefeatSpectacle();
      } else {
        this.beginPlayerTurn();
      }
    });
  }

  private beginPlayerTurn(): void {
    this.turnPhase = 'player_input';
    this.pFocus = Math.min(100, this.pFocus + 12);
    this.pGuard = false;
    this.spotColor = '#5ceef7';
    this.spotIntensity = 0.28;
    this.setLog('Your turn — choose a Weapon category or Martial Arts / Sword Style!');
    this.renderHudBars();
    this.renderCommandControls();
  }

  // ============================================================================
  // EXAGGERATED DYING / VICTORY SPECTACLE SEQUENCES
  // ============================================================================
  private triggerEnemyDeathSpectacle(): void {
    if (!this.opts) return;
    this.turnPhase = 'victory_seq';
    this.ePose = 'dying';
    this.eDeathProg = 0;
    this.hitStop = 0.16;
    this.camZoomTarget = 1.18;
    this.camShake = 26;
    this.flashColor = '#ffffff';
    this.flashAlpha = 0.78;
    this.spotColor = '#f5ca64';
    this.spotIntensity = 0.95;
    this.setLog(`💥 CRITICAL FINISH! ${this.opts.enemy.name} shattered in an overload blast!`);
    this.renderHudBars();
    this.renderCommandControls();

    // Multi-wave dramatic explosion & flying shards!
    for (let w = 0; w < 4; w++) {
      this.queue(w * 0.22, () => {
        soundFX.playDeathExplosion(w);
        this.camShake = 18 - w * 3;
        this.slashes.push({
          x: this.eX + (Math.random() - 0.5) * 40,
          y: this.eY - 58 + (Math.random() - 0.5) * 30,
          radius: 90 + w * 35,
          startAngle: 0, endAngle: Math.PI * 2,
          color: w % 2 === 0 ? '#ff6438' : '#5ceef7',
          accent: '#ffea75', width: 12, life: 0.48, maxLife: 0.48, tilt: 0
        });
        this.spawnExplosion(this.eX, this.eY - 55, w % 2 === 0 ? '#ff7733' : '#5ceef7', 26, 'shard');
        this.spawnExplosion(this.eX, this.eY - 55, '#ffea75', 16, 'spark');
      });
    }

    this.queue(0.95, () => soundFX.playVictoryFanfare());
    this.queue(1.45, () => this.finishBattle('victory'));
  }

  private triggerPlayerDefeatSpectacle(): void {
    this.turnPhase = 'defeat_seq';
    this.pPose = 'down';
    this.hitStop = 0.14;
    this.camShake = 22;
    this.flashColor = '#ff3344';
    this.flashAlpha = 0.72;
    soundFX.playDeathExplosion(0);
    soundFX.playDefeatTone();
    this.setLog('🚑 Hull / Vitals critical — Emergency Holo-Evac beam engaging!');
    this.spawnExplosion(this.pX, this.pY - 55, '#ff4858', 32, 'shard');
    this.renderHudBars();
    this.renderCommandControls();
    this.queue(1.35, () => this.finishBattle('defeat'));
  }

  private finishBattle(outcome: 'victory' | 'defeat' | 'escaped'): void {
    if (!this.opts) return;
    const savedOpts = this.opts;
    this.active = false;
    cancelAnimationFrame(this.rafId);
    this.overlay.classList.remove('open');
    savedOpts.onFinish({
      outcome,
      playerHp: Math.round(this.pHp),
      playerShield: Math.round(this.pShd),
      playerVehHull: Math.round(this.pVehHull),
      stims: this.stims,
      activeWeaponId: this.activeWeaponId,
      enemy: savedOpts.enemy
    });
  }

  private spawnExplosion(x: number, y: number, color: string, count: number, shape: FxParticle['shape']): void {
    for (let i = 0; i < count; i++) {
      const ang = Math.random() * Math.PI * 2;
      const spd = 90 + Math.random() * 340;
      const life = 0.35 + Math.random() * 0.48;
      this.particles.push({
        x, y,
        vx: Math.cos(ang) * spd,
        vy: Math.sin(ang) * spd - 65,
        size: shape === 'shard' ? 5 + Math.random() * 8 : 3 + Math.random() * 6,
        color,
        life,
        maxLife: life,
        gravity: shape === 'orb' || shape === 'petal' ? 95 : 460,
        shape,
        rot: Math.random() * Math.PI * 2,
        vrot: (Math.random() - 0.5) * 14
      });
    }
  }

  // ============================================================================
  // 60FPS UPDATE & SIDE-VIEW CINEMATIC RENDERER (BLURRED BACKDROP + FOREGROUND!)
  // ============================================================================
  private step(rawDt: number): void {
    this.time += rawDt;
    if (this.hitStop > 0) {
      this.hitStop = Math.max(0, this.hitStop - rawDt);
      return;
    }
    const dt = this.turnPhase === 'victory_seq' || this.turnPhase === 'defeat_seq' ? rawDt * 0.58 : rawDt;

    for (let i = this.pendingEvents.length - 1; i >= 0; i--) {
      this.pendingEvents[i].delay -= rawDt;
      if (this.pendingEvents[i].delay <= 0) {
        const fn = this.pendingEvents[i].fn;
        this.pendingEvents.splice(i, 1);
        fn();
      }
    }

    if (this.camShake > 0) this.camShake = Math.max(0, this.camShake - rawDt * 34);
    this.camZoom += (this.camZoomTarget - this.camZoom) * Math.min(1, rawDt * 7);
    if (this.flashAlpha > 0) this.flashAlpha = Math.max(0, this.flashAlpha - rawDt * 1.9);
    if (this.pHitShake > 0) this.pHitShake = Math.max(0, this.pHitShake - rawDt * 4);
    if (this.eHitShake > 0) this.eHitShake = Math.max(0, this.eHitShake - rawDt * 4);
    if (this.ePose === 'dying') this.eDeathProg = Math.min(1, this.eDeathProg + rawDt * 0.9);

    for (let i = this.particles.length - 1; i >= 0; i--) {
      const p = this.particles[i];
      p.life -= dt;
      p.vy += p.gravity * dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.rot += p.vrot * dt;
      if (p.life <= 0) this.particles.splice(i, 1);
    }
    for (let i = this.slashes.length - 1; i >= 0; i--) {
      this.slashes[i].life -= dt;
      if (this.slashes[i].life <= 0) this.slashes.splice(i, 1);
    }
    for (let i = this.beams.length - 1; i >= 0; i--) {
      this.beams[i].life -= dt;
      if (this.beams[i].life <= 0) this.beams.splice(i, 1);
    }
    for (let i = this.floats.length - 1; i >= 0; i--) {
      const f = this.floats[i];
      f.life -= rawDt;
      f.y += f.vy * rawDt;
      f.vy *= 0.94;
      if (f.life <= 0) this.floats.splice(i, 1);
    }
    for (let i = this.ghosts.length - 1; i >= 0; i--) {
      this.ghosts[i].alpha -= rawDt * 2.2;
      if (this.ghosts[i].alpha <= 0) this.ghosts.splice(i, 1);
    }
  }

  private draw(): void {
    if (!this.opts) return;
    const ctx = this.ctx;
    const W = this.canvas.width;
    const H = this.canvas.height;
    ctx.save();
    ctx.clearRect(0, 0, W, H);

    // Camera zoom + shake transform
    const sx = (Math.random() - 0.5) * this.camShake;
    const sy = (Math.random() - 0.5) * this.camShake;
    ctx.translate(W * 0.5 + sx, H * 0.5 + sy);
    ctx.scale(this.camZoom, this.camZoom);
    ctx.translate(-W * 0.5, -H * 0.5);

    // === LAYER 1: LOCATION-MATCHED BLURRED 3D SCENERY BACKDROP (CACHED FOR 60FPS) ===
    if (this.cachedBackdrop) {
      ctx.drawImage(this.cachedBackdrop, 0, 0, W, H);
    } else {
      this.drawBlurredLocationBackdrop(ctx, W, H, this.opts.theme, this.opts.backdropCanvas);
    }

    // === LAYER 2: SIDE-VIEW STAGE DECK & DYNAMIC SPOTLIGHTING ===
    this.drawArenaDeckAndLights(ctx, W, H, this.opts.theme);

    // === LAYER 3: AFTERIMAGES, SIDE-VIEW FIGHTERS & EXAGGERATED COMBAT FX ===
    for (const g of this.ghosts) {
      ctx.save();
      ctx.globalAlpha = Math.max(0, g.alpha);
      this.drawCourierSide(ctx, g.x, g.y, g.color, true);
      ctx.restore();
    }

    // Player (on-foot or mounted vehicle chassis)
    const pOffX = (Math.random() - 0.5) * this.pHitShake * 16;
    const pBob = Math.sin(this.time * 4.5) * 3;
    this.drawCourierSide(ctx, this.pX + pOffX, this.pY + pBob, null, false);

    // Enemy Fighter (with dramatic shatter/collapse dying animation!)
    const eOffX = (Math.random() - 0.5) * this.eHitShake * 18;
    const eBob = Math.sin(this.time * 3.8 + 1) * 4;
    this.drawEnemySide(ctx, this.eX + eOffX, this.eY + eBob);

    // Energy / Projectile / Particle Beams
    for (const b of this.beams) {
      const a = Math.max(0, b.life / b.maxLife);
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      ctx.lineCap = 'round';
      ctx.strokeStyle = b.color;
      ctx.globalAlpha = a * 0.78;
      ctx.lineWidth = b.width * (0.6 + a * 0.8);
      this.strokeBeamPath(ctx, b);
      ctx.strokeStyle = b.accent;
      ctx.globalAlpha = a;
      ctx.lineWidth = Math.max(2, b.width * 0.35 * a);
      this.strokeBeamPath(ctx, b);
      ctx.restore();
    }

    // Giant Sword Slash Crescents & Shockwave Rings
    for (const sl of this.slashes) {
      const a = Math.max(0, sl.life / sl.maxLife);
      const grow = 1 + (1 - a) * 0.38;
      ctx.save();
      ctx.translate(sl.x, sl.y);
      ctx.rotate(sl.tilt);
      ctx.globalCompositeOperation = 'lighter';
      ctx.strokeStyle = sl.color;
      ctx.globalAlpha = a * 0.85;
      ctx.lineWidth = sl.width * a;
      ctx.beginPath();
      ctx.arc(0, 0, sl.radius * grow, sl.startAngle, sl.endAngle);
      ctx.stroke();
      ctx.strokeStyle = sl.accent;
      ctx.globalAlpha = a;
      ctx.lineWidth = Math.max(2, sl.width * 0.38 * a);
      ctx.beginPath();
      ctx.arc(0, 0, sl.radius * grow, sl.startAngle, sl.endAngle);
      ctx.stroke();
      ctx.restore();
    }

    // Spectacle Particles (Sparks, Shards, Orbs, Neon Petals)
    for (const p of this.particles) {
      const a = Math.max(0, p.life / p.maxLife);
      ctx.save();
      ctx.translate(p.x, p.y);
      ctx.rotate(p.rot);
      ctx.globalCompositeOperation = 'lighter';
      ctx.globalAlpha = a;
      ctx.fillStyle = p.color;
      if (p.shape === 'orb') {
        ctx.beginPath(); ctx.arc(0, 0, p.size * a, 0, Math.PI * 2); ctx.fill();
      } else if (p.shape === 'petal') {
        ctx.beginPath(); ctx.ellipse(0, 0, p.size * 1.4, p.size * 0.55, 0, 0, Math.PI * 2); ctx.fill();
      } else if (p.shape === 'shard') {
        ctx.beginPath();
        ctx.moveTo(-p.size, 0); ctx.lineTo(0, -p.size * 0.5); ctx.lineTo(p.size, 0); ctx.lineTo(0, p.size * 0.5);
        ctx.closePath(); ctx.fill();
      } else {
        ctx.fillRect(-p.size * 1.2, -p.size * 0.25, p.size * 2.4, p.size * 0.5);
      }
      ctx.restore();
    }

    // === LAYER 4: LOCATION-SPECIFIC FOREGROUND SILHOUETTES & ATMOSPHERE ===
    this.drawLocationForeground(ctx, W, H, this.opts.theme);

    // Floating Damage / Status Numbers
    for (const f of this.floats) {
      const a = Math.max(0, f.life / f.maxLife);
      ctx.save();
      ctx.globalAlpha = a;
      ctx.font = `900 ${Math.round(22 * f.scale)}px ui-monospace, system-ui, sans-serif`;
      ctx.textAlign = 'center';
      ctx.lineWidth = 5;
      ctx.strokeStyle = 'rgba(8, 12, 18, 0.9)';
      ctx.strokeText(f.text, f.x, f.y);
      ctx.fillStyle = f.color;
      ctx.fillText(f.text, f.x, f.y);
      ctx.restore();
    }

    // Dynamic Impact Lighting Flash
    if (this.flashAlpha > 0.01) {
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      ctx.globalAlpha = this.flashAlpha;
      ctx.fillStyle = this.flashColor;
      ctx.fillRect(0, 0, W, H);
      ctx.restore();
    }

    ctx.restore();
  }

  private drawBlurredLocationBackdrop(
    ctx: CanvasRenderingContext2D,
    W: number,
    H: number,
    theme: BattleSceneTheme,
    liveFrame: HTMLCanvasElement | null
  ): void {
    // 1. Rich sky/ambient gradient matching the district
    const grad = ctx.createLinearGradient(0, 0, 0, H);
    if (theme === 'bluffs' || theme === 'vespera') {
      grad.addColorStop(0, '#182b3d');
      grad.addColorStop(0.65, '#2b475c');
      grad.addColorStop(1, '#0e1822');
    } else if (theme === 'dojo') {
      grad.addColorStop(0, '#201410');
      grad.addColorStop(0.6, '#382218');
      grad.addColorStop(1, '#120b09');
    } else if (theme === 'viaduct') {
      grad.addColorStop(0, '#0d1a29');
      grad.addColorStop(0.55, '#193247');
      grad.addColorStop(1, '#08111a');
    } else {
      grad.addColorStop(0, '#0e1620');
      grad.addColorStop(0.6, '#1a2733');
      grad.addColorStop(1, '#090e14');
    }
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, W, H);

    // 2. Actual Live 3D World Snapshot blurred out for authentic location depth-of-field!
    if (liveFrame && liveFrame.width > 0 && liveFrame.height > 0) {
      ctx.save();
      ctx.filter = 'blur(8px) brightness(0.68) saturate(1.25)';
      ctx.drawImage(liveFrame, -16, -16, W + 32, H + 32);
      ctx.restore();
    }

    // 3. Soft-blurred location architectural silhouettes & neon bokeh orbs!
    ctx.save();
    ctx.filter = 'blur(4px)';
    if (theme === 'docks' || theme === 'stacks') {
      ctx.fillStyle = 'rgba(18, 26, 36, 0.72)';
      ctx.fillRect(40, 80, 140, 210);
      ctx.fillRect(210, 110, 110, 180);
      ctx.fillRect(620, 65, 160, 225);
      ctx.fillRect(795, 120, 110, 170);
      // Distant blurred harbor crane boom
      ctx.strokeStyle = 'rgba(195, 115, 58, 0.55)';
      ctx.lineWidth = 10;
      ctx.beginPath(); ctx.moveTo(150, 270); ctx.lineTo(150, 48); ctx.lineTo(420, 95); ctx.stroke();
      // Soft bokeh neon signs
      const bokeh = [
        { x: 110, y: 120, r: 24, c: 'rgba(92,238,247,0.45)' },
        { x: 320, y: 140, r: 18, c: 'rgba(245,185,66,0.42)' },
        { x: 690, y: 105, r: 28, c: 'rgba(255,105,82,0.4)' },
        { x: 830, y: 155, r: 22, c: 'rgba(92,238,247,0.42)' }
      ];
      for (const b of bokeh) {
        ctx.fillStyle = b.c;
        ctx.beginPath(); ctx.arc(b.x, b.y, b.r, 0, Math.PI * 2); ctx.fill();
      }
    } else if (theme === 'viaduct') {
      ctx.strokeStyle = 'rgba(92, 238, 247, 0.35)';
      ctx.lineWidth = 8;
      for (let i = 0; i < 4; i++) {
        ctx.beginPath(); ctx.arc(160 + i * 210, 265, 120, Math.PI, 0); ctx.stroke();
      }
    } else if (theme === 'bluffs' || theme === 'vespera') {
      ctx.fillStyle = 'rgba(205, 228, 242, 0.25)';
      ctx.fillRect(80, 45, 130, 245);
      ctx.fillRect(360, 25, 170, 265);
      ctx.fillRect(670, 55, 160, 235);
      ctx.fillStyle = 'rgba(92, 238, 247, 0.35)';
      ctx.fillRect(380, 70, 130, 14);
      ctx.fillRect(380, 115, 130, 14);
    } else if (theme === 'dojo') {
      // Blurred glowing warm paper shoji panels & dojo lanterns
      ctx.fillStyle = 'rgba(255, 206, 126, 0.26)';
      for (let i = 0; i < 4; i++) ctx.fillRect(110 + i * 195, 55, 125, 185);
      ctx.fillStyle = 'rgba(255, 170, 70, 0.55)';
      for (let i = 0; i < 3; i++) {
        ctx.beginPath(); ctx.arc(210 + i * 240, 75, 22, 0, Math.PI * 2); ctx.fill();
      }
    }
    ctx.restore();

    // Subtle dark vignette for crisp fighter readability
    const vig = ctx.createRadialGradient(W * 0.5, H * 0.48, 120, W * 0.5, H * 0.5, W * 0.65);
    vig.addColorStop(0, 'rgba(0,0,0,0.08)');
    vig.addColorStop(1, 'rgba(6,10,16,0.72)');
    ctx.fillStyle = vig;
    ctx.fillRect(0, 0, W, H);
  }

  private drawArenaDeckAndLights(ctx: CanvasRenderingContext2D, W: number, H: number, theme: BattleSceneTheme): void {
    const deckY = 278;
    const deckGrad = ctx.createLinearGradient(0, deckY, 0, H);
    if (theme === 'bluffs' || theme === 'vespera') {
      deckGrad.addColorStop(0, '#44586a');
      deckGrad.addColorStop(1, '#1a2530');
    } else if (theme === 'dojo') {
      deckGrad.addColorStop(0, '#4d3a24');
      deckGrad.addColorStop(1, '#1e150d');
    } else {
      deckGrad.addColorStop(0, '#222e3a');
      deckGrad.addColorStop(1, '#0c1218');
    }
    ctx.fillStyle = deckGrad;
    ctx.fillRect(0, deckY, W, H - deckY);

    // Glowing horizon trim strip
    ctx.fillStyle = theme === 'dojo' ? '#f5b942' : '#5ceef7';
    ctx.fillRect(0, deckY, W, 3);

    // Perspective deck grid lines
    ctx.strokeStyle = 'rgba(92, 238, 247, 0.16)';
    ctx.lineWidth = 1.5;
    for (let i = -4; i <= 10; i++) {
      const topX = i * 95;
      const botX = W * 0.5 + (topX - W * 0.5) * 1.9;
      ctx.beginPath(); ctx.moveTo(topX, deckY); ctx.lineTo(botX, H); ctx.stroke();
    }

    // Dynamic overhead spectacle spotlight beams!
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    const sp = ctx.createRadialGradient(W * 0.5, deckY - 30, 20, W * 0.5, deckY - 30, 340);
    sp.addColorStop(0, this.hexToRgba(this.spotColor, this.spotIntensity * 0.65));
    sp.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = sp;
    ctx.fillRect(0, 0, W, H);
    ctx.restore();
  }

  private drawLocationForeground(ctx: CanvasRenderingContext2D, W: number, H: number, theme: BattleSceneTheme): void {
    // Crisp dark foreground depth-of-field framing elements IN FRONT of the fighters!
    ctx.save();
    if (theme === 'docks' || theme === 'stacks') {
      // Foreground dark steel pier stanchion (left) + industrial crate silhouette (right) + hanging cables (top)
      ctx.fillStyle = 'rgba(10, 15, 22, 0.88)';
      ctx.fillRect(0, 0, 26, H);
      ctx.fillRect(W - 32, H - 105, 36, 110);
      ctx.beginPath(); ctx.moveTo(W - 95, H); ctx.lineTo(W - 60, H - 58); ctx.lineTo(W, H - 58); ctx.lineTo(W, H); ctx.closePath(); ctx.fill();
      // Hanging foreground power cables across top corners
      ctx.strokeStyle = 'rgba(12, 18, 25, 0.92)';
      ctx.lineWidth = 5;
      ctx.beginPath(); ctx.moveTo(0, 22); ctx.quadraticCurveTo(135, 76, 260, 0); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(W, 28); ctx.quadraticCurveTo(W - 140, 82, W - 265, 0); ctx.stroke();
      // Subtle diagonal cyberpunk rain streaks in foreground
      ctx.strokeStyle = 'rgba(155, 232, 255, 0.22)';
      ctx.lineWidth = 1.2;
      for (let i = 0; i < 18; i++) {
        const rx = ((i * 73 + this.time * 260) % (W + 80)) - 40;
        const ry = ((i * 59 + this.time * 480) % (H + 60)) - 30;
        ctx.beginPath(); ctx.moveTo(rx, ry); ctx.lineTo(rx - 10, ry + 24); ctx.stroke();
      }
    } else if (theme === 'viaduct') {
      // Foreground highway steel girder + streaking speed lines
      ctx.fillStyle = 'rgba(8, 14, 22, 0.88)';
      ctx.fillRect(0, H - 34, W, 38);
      ctx.fillStyle = 'rgba(92, 238, 247, 0.45)';
      for (let i = 0; i < 5; i++) {
        const lx = ((W - (this.time * 520 + i * 210)) % (W + 140) + W + 140) % (W + 140) - 70;
        ctx.fillRect(lx, H - 20, 68, 4);
      }
    } else if (theme === 'bluffs' || theme === 'vespera') {
      // Foreground sleek alabaster column & translucent glass rail edge
      ctx.fillStyle = 'rgba(20, 32, 44, 0.82)';
      ctx.fillRect(0, 0, 22, H);
      ctx.fillRect(W - 22, 0, 22, H);
      ctx.fillStyle = 'rgba(140, 230, 255, 0.14)';
      ctx.fillRect(22, H - 46, W - 44, 46);
      ctx.fillStyle = 'rgba(190, 245, 255, 0.45)';
      ctx.fillRect(22, H - 46, W - 44, 2);
    } else if (theme === 'dojo') {
      // Foreground dark timber dojo framing posts + glowing drifting incense embers
      ctx.fillStyle = 'rgba(18, 10, 7, 0.9)';
      ctx.fillRect(0, 0, 30, H);
      ctx.fillRect(W - 30, 0, 30, H);
      ctx.fillStyle = 'rgba(255, 196, 102, 0.55)';
      for (let i = 0; i < 10; i++) {
        const ex = (i * 97 + Math.sin(this.time + i) * 30) % W;
        const ey = H - ((this.time * 36 + i * 48) % H);
        ctx.beginPath(); ctx.arc(ex, ey, 2.5, 0, Math.PI * 2); ctx.fill();
      }
    }
    ctx.restore();
  }

  private drawCourierSide(ctx: CanvasRenderingContext2D, x: number, y: number, tintColor: string | null, isGhost: boolean): void {
    ctx.save();
    ctx.translate(x, y);
    if (this.pPose === 'down' && !isGhost) {
      ctx.translate(0, 22);
      ctx.rotate(-0.65);
    }

    // Ground shadow
    if (!isGhost) {
      ctx.fillStyle = 'rgba(0,0,0,0.45)';
      ctx.beginPath(); ctx.ellipse(0, 12, 44, 11, 0, 0, Math.PI * 2); ctx.fill();
    }

    // If mounted on street vehicle, draw stylized side-view Hover Bike / Hover Car chassis!
    if (this.opts?.playerVehicleId && !isGhost) {
      const isCar = this.opts.playerVehicleId === 'hover_car';
      ctx.fillStyle = isCar ? '#dce8f2' : '#2a4d5c';
      ctx.fillRect(-58, -32, 116, 28);
      ctx.fillStyle = '#5ceef7';
      ctx.fillRect(-52, -4, 104, 6);
      if (isCar) {
        ctx.fillStyle = 'rgba(92, 238, 247, 0.42)';
        ctx.beginPath(); ctx.moveTo(-28, -32); ctx.lineTo(-8, -58); ctx.lineTo(30, -58); ctx.lineTo(44, -32); ctx.closePath(); ctx.fill();
      }
      ctx.translate(0, -24);
    }

    const jacket = tintColor ?? '#e06c2c';
    const dark = tintColor ?? '#1b2632';
    const cyan = tintColor ?? '#5ceef7';

    // Legs
    ctx.fillStyle = dark;
    ctx.fillRect(-14, -36, 12, 40);
    ctx.fillRect(4, -36, 12, 40);
    // Torso / Courier Jacket
    ctx.fillStyle = jacket;
    ctx.fillRect(-18, -82, 36, 48);
    // Tech backpack
    ctx.fillStyle = dark;
    ctx.fillRect(-28, -78, 12, 34);
    ctx.fillStyle = cyan;
    ctx.fillRect(-26, -72, 6, 8);
    // Head + Glowing Cyan Visor
    ctx.fillStyle = dark;
    ctx.fillRect(-13, -110, 26, 26);
    ctx.fillStyle = cyan;
    ctx.fillRect(2, -102, 13, 8);

    // Weapon / Vibro-Blade in hand
    if (this.pPose === 'slash') {
      ctx.strokeStyle = cyan;
      ctx.lineWidth = 6;
      ctx.beginPath(); ctx.moveTo(14, -66); ctx.lineTo(82, -108); ctx.stroke();
    } else if (this.pPose === 'shoot') {
      ctx.fillStyle = '#dce8f2';
      ctx.fillRect(14, -68, 34, 10);
      ctx.fillStyle = cyan;
      ctx.fillRect(44, -66, 8, 6);
    } else {
      ctx.fillStyle = dark;
      ctx.fillRect(10, -68, 18, 10);
    }
    ctx.restore();
  }

  private drawEnemySide(ctx: CanvasRenderingContext2D, x: number, y: number): void {
    if (!this.opts) return;
    const kind = this.opts.enemy.kind;
    ctx.save();
    ctx.translate(x, y);

    if (this.ePose === 'dying') {
      ctx.globalAlpha = Math.max(0.08, 1 - this.eDeathProg * 0.92);
      ctx.translate(this.eDeathProg * 45, this.eDeathProg * 26);
      ctx.rotate(this.eDeathProg * 0.85);
    }

    // Shadow
    ctx.fillStyle = 'rgba(0,0,0,0.45)';
    ctx.beginPath(); ctx.ellipse(0, 12, 46, 11, 0, 0, Math.PI * 2); ctx.fill();

    if (kind === 'directorate_drone') {
      const floatY = -75 + Math.sin(this.time * 5) * 9;
      ctx.strokeStyle = '#5ceef7';
      ctx.lineWidth = 4;
      ctx.beginPath(); ctx.ellipse(0, floatY, 46, 14, 0, 0, Math.PI * 2); ctx.stroke();
      ctx.fillStyle = '#dce8f2';
      ctx.beginPath(); ctx.arc(0, floatY, 28, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#ff384c';
      ctx.beginPath(); ctx.arc(-14, floatY, 9, 0, Math.PI * 2); ctx.fill();
    } else if (kind === 'pursuit_interceptor') {
      ctx.fillStyle = '#1f2b38';
      ctx.fillRect(-68, -48, 136, 36);
      ctx.fillStyle = '#dce8f2';
      ctx.fillRect(-54, -68, 86, 22);
      // Flashing red/blue police lightbar
      const flip = Math.sin(this.time * 16) > 0;
      ctx.fillStyle = flip ? '#ff3344' : '#44ccff';
      ctx.fillRect(-20, -78, 28, 10);
      ctx.fillStyle = '#5ceef7';
      ctx.fillRect(-60, -12, 120, 6);
    } else {
      const isEnf = kind === 'syndicate_enforcer';
      ctx.fillStyle = '#1a222d';
      ctx.fillRect(-16, -38, 13, 42);
      ctx.fillRect(4, -38, 13, 42);
      ctx.fillStyle = isEnf ? '#36263d' : '#6e3722';
      ctx.fillRect(-21, -86, 42, 50);
      ctx.fillStyle = isEnf ? '#f5b942' : '#ff683b';
      ctx.fillRect(-22, -70, 44, 7);
      ctx.fillStyle = '#202936';
      ctx.fillRect(-14, -114, 28, 28);
      ctx.fillStyle = isEnf ? '#f5b942' : '#ff5244';
      ctx.fillRect(-15, -104, 14, 8);
      ctx.fillStyle = '#161f28';
      ctx.fillRect(-48, -68, 34, 11);
    }

    // Enemy shield aura bubble if shields > 0
    if (this.eShd > 0 && this.ePose !== 'dying') {
      ctx.strokeStyle = 'rgba(92, 238, 247, 0.55)';
      ctx.lineWidth = 3;
      ctx.beginPath(); ctx.ellipse(0, -58, 56, 68, 0, 0, Math.PI * 2); ctx.stroke();
    }
    ctx.restore();
  }

  private strokeBeamPath(ctx: CanvasRenderingContext2D, b: EnergyBeam): void {
    ctx.beginPath();
    ctx.moveTo(b.x1, b.y1);
    if (b.jagged) {
      const segs = 7;
      for (let i = 1; i < segs; i++) {
        const f = i / segs;
        ctx.lineTo(
          b.x1 + (b.x2 - b.x1) * f,
          b.y1 + (b.y2 - b.y1) * f + (Math.random() - 0.5) * 34
        );
      }
    }
    ctx.lineTo(b.x2, b.y2);
    ctx.stroke();
  }

  private hexToRgba(hex: string, alpha: number): string {
    const clean = hex.replace('#', '');
    const n = parseInt(clean.length === 3 ? clean.split('').map(c => c + c).join('') : clean, 16);
    return `rgba(${(n >> 16) & 255}, ${(n >> 8) & 255}, ${n & 255}, ${Math.max(0, Math.min(1, alpha))})`;
  }
}
