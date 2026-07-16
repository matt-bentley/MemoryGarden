import './ui/styles.css';
import { Game } from './core/Game';

const app = document.getElementById('app')!;

// Title splash — also serves as the user gesture needed to unlock audio.
const splash = document.createElement('div');
splash.id = 'splash';
splash.innerHTML = `
  <div class="scraps" aria-hidden="true">
    <span class="scrap s1">🍃</span>
    <span class="scrap s2">📷</span>
    <span class="scrap s3">🌼</span>
    <span class="scrap s4">✉️</span>
  </div>
  <div class="paw">🐕</div>
  <h1>Memory Garden<em>a family scrapbook</em></h1>
  <div class="hint">Explore the garden, sniff out family memories, and dig up buried treasures.</div>
  <button id="play-btn">Open the album 🐾</button>
`;
document.body.appendChild(splash);

const game = new Game(app);
// Handy for debugging in the console
(window as unknown as { game: Game }).game = game;

// Show touch controls as soon as we see a touch (covers touch laptops too)
if (navigator.maxTouchPoints > 0) document.body.classList.add('touch');
window.addEventListener('touchstart', () => document.body.classList.add('touch'), { once: true });

document.getElementById('play-btn')!.addEventListener('pointerdown', () => {
  splash.classList.add('hidden');
  game.start();
  setTimeout(() => splash.remove(), 900);
});

