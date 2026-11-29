(() => {
  'use strict';
  const cv = document.getElementById('cv');
  const ctx = cv.getContext('2d');
  const stage = document.getElementById('stage');
  const $score = document.getElementById('score');
  const $combo = document.getElementById('combo');
  const $best = document.getElementById('best');
  const overlay = document.getElementById('overlay');
  const ovTitle = document.getElementById('ov-title');
  const ovText = document.getElementById('ov-text');
  const startBtn = document.getElementById('start');
  const toast = document.getElementById('toast');

  // ---- 定数 ----
  const BASE = 100;      // 土台ブロックの幅・奥行き
  const BH = 22;         // ブロック1段の高さ
  const C30 = Math.cos(Math.PI / 6), S30 = 0.5;

  // ---- 状態 ----
  let W = 0, H = 0, DPR = 1, baseScale = 1, scale = 1;
  let state = 'title';   // title | play | over
  let stack = [];        // 積み上がったブロック
  let hue0 = 0;          // 色の基準（ゲームごとにランダム）
  let last = 0;          // 前のフレームの時刻

  // ---- 画面サイズ ----
  function resize() {
    const r = stage.getBoundingClientRect();
    DPR = Math.min(window.devicePixelRatio || 1, 2);
    W = r.width; H = r.height;
    cv.width = Math.round(W * DPR); cv.height = Math.round(H * DPR);
    baseScale = Math.min(W * 0.5 / (BASE * 2 * C30), H * 0.42 / (BASE + BH * 3));
    scale = baseScale;
  }
  window.addEventListener('resize', resize);

  // ---- ゲームの進行 ----
  function update(dt) {
    // ステップ4から中身を書いていく
  }

  // ---- 描画 ----
  function draw() {
    ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
    const lv = stack.length;
    const g = ctx.createLinearGradient(0, 0, 0, H);
    g.addColorStop(0, 'hsl(' + ((hue0 + lv * 9 + 180) % 360) + ',45%,22%)');
    g.addColorStop(1, 'hsl(' + ((hue0 + lv * 9 + 220) % 360) + ',40%,12%)');
    ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
  }

  function loop(t) {
    const dt = Math.min(0.05, (t - last) / 1000 || 0);
    last = t;
    update(dt);
    draw();
    requestAnimationFrame(loop);
  }

  // ---- 開始とゲームオーバー ----
  function start() {
    state = 'play';
    overlay.classList.add('hide');
  }

  // ---- 入力 ----
  window.addEventListener('keydown', e => {
    if (e.key !== ' ' && e.key !== 'Enter') return;
    e.preventDefault();
    if (e.repeat) return;
    if (state === 'play') { /* ステップ4でブロックを止める */ }
    else if (!overlay.classList.contains('hide')) start();
  });
  startBtn.addEventListener('click', start);

  // ---- 起動 ----
  resize();
  requestAnimationFrame(loop);
})();
