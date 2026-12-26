import './ui/styles.css';
import { createElement, PawPrint } from 'lucide';
import { Game } from './core/Game';
import { Dog } from './dog/Dog';
import { DogConfigStore } from './dog/DogConfigStore';

const app = document.getElementById('app')!;

// Title splash — also serves as the user gesture needed to unlock audio.
const splash = document.createElement('div');
splash.id = 'splash';
splash.innerHTML = `
  <div class="cover-title">
    <div class="cover-caption">A family scrapbook</div>
    <h1>Memory<br>Garden</h1>
  </div>
  <button id="play-btn">Enter garden</button>
`;
const play = splash.querySelector('button')!;
play.prepend(createElement(PawPrint));
document.body.appendChild(splash);

let game: Game;
async function prepareGarden(): Promise<void> {
  play.disabled = true;
  play.lastChild!.textContent = 'Loading dogs...';
  const roster = new DogConfigStore().load();
  try {
    await Dog.preload(roster.dogs.map(dog => dog.breedId));
  } catch (error) {
    console.error('Could not load dog models', error);
    play.lastChild!.textContent = 'Retry loading dogs';
    play.disabled = false;
    return;
  }
  game = new Game(app, roster);
  (window as unknown as { game: Game }).game = game;
  play.lastChild!.textContent = 'Enter garden';
  play.disabled = false;
}
void prepareGarden();

// Show touch controls as soon as we see a touch (covers touch laptops too)
if (navigator.maxTouchPoints > 0) document.body.classList.add('touch');
window.addEventListener('touchstart', () => document.body.classList.add('touch'), { once: true });

function enterGarden(): void {
  if (play.disabled) return;
  if (!game) {
    void prepareGarden();
    return;
  }
  play.disabled = true;
  splash.classList.add('hidden');
  game.start();
  setTimeout(() => splash.remove(), 900);
}
play.addEventListener('pointerdown', enterGarden);
play.addEventListener('click', enterGarden);

