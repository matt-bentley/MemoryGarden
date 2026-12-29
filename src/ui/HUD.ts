// HUD: joystick, action buttons, scent meter, toasts, top bar.

import {
  ArrowBigUp,
  AudioLines,
  BookOpen,
  Compass,
  createElement,
  Gem,
  Heart,
  House,
  MoonStar,
  PawPrint,
  RotateCw,
  ScanSearch,
  Shovel,
  Sun,
  TreeDeciduous,
  X,
  Volume2,
  VolumeX,
  type IconNode,
} from 'lucide';
import { adventures } from '../world/Adventures';

export class HUD {
  root: HTMLElement;
  joystickBase: HTMLElement;
  joystickKnob: HTMLElement;
  sniffBtn: HTMLButtonElement;
  digBtn: HTMLButtonElement;
  private scentEl: HTMLElement;
  private scentFill: HTMLElement;
  private toastEl: HTMLElement;
  private toastTimer = 0;
  private treatEl: HTMLElement;
  private challengeEl: HTMLElement;
  readonly travelMenu: HTMLDialogElement;

  onAction: (action: string) => void = () => {};

  constructor() {
    this.root = document.createElement('div');
    this.root.id = 'hud';
    this.root.innerHTML = `
      <div id="scent"><span class="nose">🐽</span><div class="meter"><div class="fill"></div></div></div>
      <div id="treat-counter">🦴 <span class="treat-count">0</span></div>
      <div id="challenge-status"></div>
      <div id="challenge-countdown" aria-live="assertive"></div>
      <div id="editor-banner">🛠️ Editor mode — tap the ground to place a memory</div>
      <div id="topbar">
        <button class="top-btn" data-action="travel" title="Great Adventures (M)" aria-label="Great Adventures"></button>
        <button class="top-btn" data-action="night" title="Midnight Garden (N)" aria-label="Midnight Garden" aria-pressed="false"></button>
        <button class="top-btn" data-action="journal" title="Journal (J)" aria-label="Open journal"></button>
        <button class="top-btn" data-action="mute" title="Mute sound" aria-label="Mute sound"></button>
        <button class="top-btn" id="paw-btn" title="Hold for editor" aria-label="Hold for editor"></button>
      </div>
      <dialog class="paper" id="travel-menu" aria-labelledby="travel-title">
        <button data-action="close" title="Close" aria-label="Close adventures"></button>
        <h2 id="travel-title">Great Adventures</h2>
        ${adventures.map(area => `<button data-action="${area.id}"><span>${area.name}<small>${area.place}</small></span></button>`).join('')}
      </dialog>
      <div id="joystick"><div class="knob"></div></div>
      <div id="actions">
        <button class="action-btn secondary-action trick" data-action="bow" title="Play bow (V)" aria-label="Play bow"><small>BOW</small></button>
        <button class="action-btn secondary-action trick" data-action="jump" title="Jump (Space)" aria-label="Jump"><small>JUMP</small></button>
        <button class="action-btn secondary-action" data-action="bark" aria-label="Bark"><small>BARK</small></button>
        <button class="action-btn secondary-action" data-action="roll" aria-label="Roll"><small>ROLL</small></button>
        <button class="action-btn core-action primary" data-action="sniff" id="sniff-btn" aria-label="Sniff"><small>SNIFF</small></button>
        <button class="action-btn core-action" data-action="dig" id="dig-btn" aria-label="Dig"><small>DIG</small></button>
      </div>
      <div id="toast"></div>
      <div id="kbd-hints">WASD move · E sniff · F dig · B bark · R roll · J journal</div>
    `;
    document.body.appendChild(this.root);

    this.travelMenu = this.root.querySelector('#travel-menu')!;
    this.setButtonIcon('[data-action="travel"]', Compass);
    this.setButtonIcon('[data-action="night"]', MoonStar);
    this.setButtonIcon('[data-action="close"]', X);
    this.setButtonIcon('[data-action="tree"]', TreeDeciduous);
    this.setButtonIcon('[data-action="falls"]', Gem);
    this.setButtonIcon('[data-action="tunnel"]', Shovel);
    this.setButtonIcon('[data-action="journal"]', BookOpen);
    this.setButtonIcon('[data-action="mute"]', Volume2);
    this.setButtonIcon('#paw-btn', PawPrint);
    this.setButtonIcon('[data-action="bow"]', Heart);
    this.setButtonIcon('[data-action="jump"]', ArrowBigUp);
    this.setButtonIcon('[data-action="bark"]', AudioLines);
    this.setButtonIcon('[data-action="roll"]', RotateCw);
    this.setButtonIcon('[data-action="sniff"]', ScanSearch);
    this.setButtonIcon('[data-action="dig"]', Shovel);

    this.joystickBase = this.root.querySelector('#joystick')!;
    this.joystickKnob = this.root.querySelector('#joystick .knob')!;
    this.sniffBtn = this.root.querySelector('#sniff-btn')!;
    this.digBtn = this.root.querySelector('#dig-btn')!;
    this.scentEl = this.root.querySelector('#scent')!;
    this.scentFill = this.root.querySelector('#scent .fill')!;
    this.toastEl = this.root.querySelector('#toast')!;
    this.treatEl = this.root.querySelector('#treat-counter')!;
    this.challengeEl = this.root.querySelector('#challenge-status')!;

    for (const btn of this.root.querySelectorAll<HTMLButtonElement>('[data-action]')) {
      btn.addEventListener('pointerdown', (e) => {
        e.preventDefault();
        this.onAction(btn.dataset.action!);
      });
      btn.addEventListener('click', event => {
        if (event.detail === 0) this.onAction(btn.dataset.action!);
      });
    }

    // Long-press the paw button for editor mode (kid-proof-ish)
    const pawBtn = this.root.querySelector<HTMLButtonElement>('#paw-btn')!;
    let pawTimer: ReturnType<typeof setTimeout> | null = null;
    pawBtn.addEventListener('pointerdown', () => {
      pawTimer = setTimeout(() => this.onAction('editor'), 1500);
    });
    const cancelPaw = () => {
      if (pawTimer) clearTimeout(pawTimer);
      pawTimer = null;
    };
    pawBtn.addEventListener('pointerup', cancelPaw);
    pawBtn.addEventListener('pointerleave', cancelPaw);
  }

  setNight(enabled: boolean): void {
    const button = this.root.querySelector<HTMLButtonElement>('[data-action="night"]')!;
    button.setAttribute('aria-pressed', String(enabled));
    button.title = enabled ? 'Golden hour (N)' : 'Midnight Garden (N)';
    this.setButtonIcon('[data-action="night"]', enabled ? Sun : MoonStar);
  }

  setAway(away: boolean): void {
    this.root.classList.toggle('away', away);
    const button = this.root.querySelector<HTMLButtonElement>('[data-action="travel"]')!;
    button.setAttribute('aria-label', away ? 'Return to garden' : 'Great Adventures');
    button.title = away ? 'Return to garden (Esc)' : 'Great Adventures (M)';
    this.setButtonIcon('[data-action="travel"]', away ? House : Compass);
    this.setScent(0);
    this.setChallengeStatus(null);
    this.toastEl.classList.remove('show');
  }

  setScent(proximity: number): void {
    if (proximity > 0.02) {
      this.scentEl.classList.add('visible');
      this.scentFill.style.width = `${Math.round(proximity * 100)}%`;
      const canAct = proximity > 0.8;
      this.sniffBtn.classList.toggle('pulse', canAct);
      this.digBtn.classList.toggle('pulse', canAct);
    } else {
      this.scentEl.classList.remove('visible');
      this.sniffBtn.classList.remove('pulse');
      this.digBtn.classList.remove('pulse');
    }
  }

  toast(msg: string, ms = 2200): void {
    this.toastEl.textContent = msg;
    this.toastEl.classList.add('show');
    clearTimeout(this.toastTimer);
    this.toastTimer = window.setTimeout(() => this.toastEl.classList.remove('show'), ms);
  }

  setEditorBanner(show: boolean): void {
    this.root.querySelector('#editor-banner')!.classList.toggle('show', show);
  }

  setMuted(muted: boolean): void {
    const muteBtn = this.root.querySelector<HTMLButtonElement>('[data-action="mute"]')!;
    this.setButtonIcon('[data-action="mute"]', muted ? VolumeX : Volume2);
    muteBtn.title = muted ? 'Unmute sound' : 'Mute sound';
    muteBtn.setAttribute('aria-label', muteBtn.title);
  }

  private setButtonIcon(selector: string, iconNode: IconNode): void {
    const button = this.root.querySelector<HTMLButtonElement>(selector)!;
    button.querySelector('.hud-icon')?.remove();
    const icon = createElement(iconNode, { 'aria-hidden': 'true' });
    icon.classList.add('hud-icon');
    button.prepend(icon);
  }

  setTreats(count: number): void {
    this.treatEl.querySelector('.treat-count')!.textContent = String(count);
    this.treatEl.classList.toggle('visible', count > 0);
  }

  setTagTimer(seconds: number | null): void {
    if (seconds === null) {
      this.setChallengeStatus(null);
    } else {
      this.setChallengeStatus({ label: 'Tag', objective: 'Catch your friend', remaining: seconds, urgent: seconds <= 10 });
    }
  }

  setChallengeStatus(status: { label: string; objective: string; remaining: number | null; elapsed?: number; urgent?: boolean } | null): void {
    if (status === null) {
      this.challengeEl.classList.remove('visible', 'urgent');
      this.challengeEl.textContent = '';
      return;
    }

    const elapsed = typeof status.elapsed === 'number'
      ? `<span class="challenge-time">${status.elapsed.toFixed(1)}s</span>`
      : '';
    const seconds = status.remaining === null ? elapsed : `<span class="challenge-time">${Math.ceil(status.remaining)}s</span>`;
    this.challengeEl.innerHTML = `
      <span class="challenge-label">${status.label}</span>
      <span class="challenge-objective">${status.objective}</span>
      ${seconds}
    `;
    this.challengeEl.classList.add('visible');
    this.challengeEl.classList.toggle('urgent', !!status.urgent);
  }

  setChallengeCountdown(value: number | 'GO' | null): void {
    const countdown = this.root.querySelector<HTMLElement>('#challenge-countdown')!;
    if (value === null) {
      countdown.classList.remove('visible', 'go');
      countdown.textContent = '';
      return;
    }
    countdown.textContent = String(value);
    countdown.classList.toggle('go', value === 'GO');
    countdown.classList.remove('visible');
    void countdown.offsetWidth;
    countdown.classList.add('visible');
  }
}
