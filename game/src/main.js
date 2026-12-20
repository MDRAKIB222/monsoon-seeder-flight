// Boot, fixed-step loop, HUD, title/pause/results overlays.
// ?shot=1..4 stages a real course moment and sets window.__shotReady.
import { LEGS, BEST_KEY, legAt } from './config.js';
import { createState, resetRun, step, dropPod, hudNumbers } from './flight.js';
import { createInput } from './input.js';
import { createRenderer } from './render.js';
import { createAudio } from './audio.js';
import { stageShot } from './shots.js';

const canvas = document.getElementById('game');
const $ = id => document.getElementById(id);
const state = createState();
const input = createInput(canvas);
const renderer = createRenderer(canvas);
const audio = createAudio();
const params = new URLSearchParams(window.location.search);
const shot = params.get('shot');

function best() { try { return Number(localStorage.getItem(BEST_KEY)) || 0; } catch { return 0; } }
function saveBest(v) { try { localStorage.setItem(BEST_KEY, String(v)); } catch { /* private mode */ } }
function fmtTimer(t) {
  t = Math.max(0, Math.ceil(t));
  return `${Math.floor(t / 60)}:${String(t % 60).padStart(2, '0')}`;
}
function updateHud() {
  const n = hudNumbers(state);
  $('alt').textContent = n.altFt.toLocaleString('en-US');
  $('spd').textContent = n.speedKt;
  $('hdg').textContent = `${String(n.headingDeg).padStart(3, '0')}°`;
  $('score').textContent = state.score.toLocaleString('en-US');
  $('gate').textContent = state.gate >= 12 ? 'LAND ON THE STRIP' : `GATE ${state.gate + 1}/12`;
  $('sub').textContent = `${LEGS[legAt(state.pos.z)].name} · ⏱ ${fmtTimer(state.timer)} · 🌱 pods ${state.podsLeft}`;
  $('msg').textContent = state.messageT > 0 ? state.message : '';
}
function showCard(html) { $('card').innerHTML = html; $('overlay').classList.remove('hidden'); }
function hideCard() { $('overlay').classList.add('hidden'); }
function titleCard() {
  showCard(`<h1>MONSOON SEEDER</h1><p><b>Haor to Hills.</b> The rains are coming. Fly the
    crop-duster through <b>12 gates</b>, drop <b>seed pods</b> on the glowing fields with
    <b>SPACE</b>, then land on the coastal strip.</p>
    <p>◀ ▶ steer · ▲ ▼ climb/dive · W/S throttle · mouse steers too<br>
    Best score: <b>${best().toLocaleString('en-US')}</b></p>
    <button id="startBtn">START ENGINE</button>`);
  $('startBtn').onclick = startRun;
}
function startRun() { audio.start(); hideCard(); resetRun(state); }
function doneCard() {
  if (state.score > best()) saveBest(state.score);
  const fields = state.fieldsHit.filter(Boolean).length;
  showCard(`<h1>Grade ${state.grade}</h1><p>Touchdown on the coast strip.</p>
    <p>Score <b>${state.score.toLocaleString('en-US')}</b> · fields seeded <b>${fields}/4</b> ·
    time left <b>${fmtTimer(state.timer)}</b> · checkpoints used <b>${state.crashes}</b><br>
    Best score: <b>${best().toLocaleString('en-US')}</b></p>
    <button id="againBtn">FLY AGAIN</button>`);
  $('againBtn').onclick = startRun;
}

if (shot) {
  stageShot(shot, state);
  let painted = 0;
  const paint = () => {
    renderer.draw(state); updateHud(); painted++;
    if (painted < 3) requestAnimationFrame(paint); else window.__shotReady = true;
  };
  requestAnimationFrame(paint);
} else {
  titleCard();
  let last = performance.now(), acc = 0, wasDone = false;
  const frame = now => {
    requestAnimationFrame(frame);
    let dt = Math.min(0.25, (now - last) / 1000); last = now;
    if (input.take('Enter') && state.mode !== 'playing') startRun();
    if (input.take('KeyP')) {
      if (state.mode === 'playing') { state.mode = 'paused'; showCard('<h1>Paused</h1><p>Press P to fly on.</p>'); }
      else if (state.mode === 'paused') { state.mode = 'playing'; hideCard(); }
    }
    if (input.take('KeyM')) audio.toggleMute();
    if (input.take('Space')) { audio.start(); dropPod(state); }
    if (input.take('KeyR') && state.mode === 'playing') { state.timer = Math.max(state.timer, 20); state.pos.z -= 1; state.message = 'Checkpoint'; state.messageT = 1.5; }
    const prevGate = state.gate, prevFields = state.fieldsHit.filter(Boolean).length;
    acc += dt;
    while (acc >= 1 / 60) { step(state, input.poll(), 1 / 60); acc -= 1 / 60; }
    if (state.gate > prevGate) audio.chime(920);
    if (state.fieldsHit.filter(Boolean).length > prevFields) audio.chime(660);
    audio.engine(state.throttle, state.mode === 'playing');
    if (state.mode === 'done' && !wasDone) { wasDone = true; doneCard(); }
    if (state.mode === 'playing') wasDone = false;
    renderer.draw(state); updateHud();
  };
  requestAnimationFrame(frame);
}
