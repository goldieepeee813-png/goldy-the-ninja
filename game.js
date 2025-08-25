// Goldyporter’s Neon Ninja — Endless Runner with Glowing Katana
const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');

// Audio mini
class FX{
  constructor(){ this.enabled=true; this.ctx=null; }
  _ctx(){ if(!this.ctx) this.ctx = new (window.AudioContext||window.webkitAudioContext)(); return this.ctx; }
  tone(f=440,d=0.06,t='square',g=0.05){ if(!this.enabled) return; const c=this._ctx(),o=c.createOscillator(),ga=c.createGain(); o.type=t;o.frequency.value=f;ga.gain.value=g;o.connect(ga).connect(c.destination);o.start();o.stop(c.currentTime+d); }
  jump(){ this.tone(660,0.06,'square',0.06); }
  slash(){ this.tone(880,0.05,'sawtooth',0.05); }
  hit(){ this.tone(220,0.2,'triangle',0.07); }
  orb(){ this.tone(740,0.04,'square',0.05); }
}
const fx = new FX();
document.getElementById('sound').addEventListener('change', e=>{ fx.enabled=(e.target.value==='on'); });

// UI
const startOverlay = document.getElementById('startScreen');
document.getElementById('startBtn').addEventListener('click', ()=>startGame());
const pauseBtn = document.getElementById('pauseBtn');
let paused=false;
pauseBtn.addEventListener('click', ()=>{ paused=!paused; pauseBtn.textContent=paused?'Play':'Pause'; });

// Touch
const touch = document.getElementById('touchControls');
const touchState = {jump:false,slide:false,slash:false};
touch.addEventListener('pointerdown', e=>{
  const a=e.target.getAttribute('data-act');
  if(!a) return;
  if(a==='jump'){ touchState.jump=true; onJump(); }
  if(a==='slide'){ touchState.slide=true; }
  if(a==='slash'){ touchState.slash=true; onSlash(); }
});
touch.addEventListener('pointerup', ()=>{ touchState.jump=false; touchState.slide=false; touchState.slash=false; });
touch.addEventListener('pointercancel', ()=>{ touchState.jump=false; touchState.slide=false; touchState.slash=false; });

// Keyboard
const keys = {up:false,down:false,space:false};
window.addEventListener('keydown', e=>{
  if(e.key==='ArrowUp'){ keys.up=true; onJump(); }
  if(e.key==='ArrowDown'){ keys.down=true; }
  if(e.key===' '){ keys.space=true; onSlash(); e.preventDefault(); }
});
window.addEventListener('keyup', e=>{
  if(e.key==='ArrowUp') keys.up=false;
  if(e.key==='ArrowDown') keys.down=false;
  if(e.key===' ') keys.space=false;
});

// Game state
const G = {
  speed: 5,
  t: 0,
  score: 0,
  best: parseInt(localStorage.getItem('goldy_ninja_best')||'0',10),
  gravity: 0.8,
  ground: canvas.height-70,
  hue: 200
};

// Player
const P = {
  x: 150, y: 0, vy: 0,
  w: 40, h: 56,
  jumps: 0, maxJumps: 2,
  sliding: false, slideT:0,
  attacking: false, attackT:0,
  alive: true
};
P.y = G.ground - P.h;

// Entities
const obstacles = [];
const orbs = [];
const enemies = [];

function spawn(){
  // random hazard every ~1.2s scaled by speed
  if (G.t % Math.max(30, (80 - G.speed*3)|0) === 0){
    const r = Math.random();
    if (r < 0.45){
      // obstacle
      const types = ['spike','wall','laser'];
      const type = types[(Math.random()*types.length)|0];
      const h = (type==='spike'? 40 : type==='wall'? 80 : 50);
      obstacles.push({x: canvas.width+40, y: G.ground - h, w: (type==='wall'? 30:30), h, type, life:1});
    } else if (r < 0.75){
      // orb
      orbs.push({x: canvas.width+20, y: G.ground - (Math.random()<0.5? 140:80), r: 8, life:1});
    } else {
      // enemy bot
      enemies.push({x: canvas.width+40, y: G.ground - 50, w:36, h:36, life:1, hit:false});
    }
  }
}

function update(){
  if (!P.alive) return;
  // ramp speed slowly
  G.speed += 0.0009;
  G.hue = 200 + (Math.sin(G.t*0.01)*40 + 40);

  // gravity
  P.vy += G.gravity;
  P.y += P.vy;

  // ground collide
  if (P.y >= G.ground - P.h){
    P.y = G.ground - P.h;
    P.vy = 0;
    P.jumps = 0;
  }

  // slide
  if (keys.down || touchState.slide){
    if (!P.sliding){
      P.sliding = true; P.slideT = 20;
    } else {
      P.slideT--;
      if (P.slideT<=0) P.sliding=false;
    }
  } else {
    P.sliding=false;
  }

  // attack
  if (P.attacking){
    P.attackT--;
    if (P.attackT<=0) P.attacking=false;
  }

  // move entities
  const dx = G.speed;
  for (const a of obstacles){ a.x -= dx; }
  for (const a of orbs){ a.x -= dx; }
  for (const e of enemies){ e.x -= dx*1.1; }

  // cleanup
  while (obstacles.length && obstacles[0].x < -200) obstacles.shift();
  while (orbs.length && orbs[0].x < -50) orbs.shift();
  while (enemies.length && enemies[0].x < -60) enemies.shift();

  // collisions
  const pb = getPlayerBox();
  // orbs collect
  for (const o of orbs){
    if (rectCircleCollide(pb, o)){ o.life=0; G.score += 10; fx.orb(); }
  }
  for (let i=orbs.length-1;i>=0;i--) if (orbs[i].life<=0) orbs.splice(i,1);

  // enemies
  for (const e of enemies){
    if (P.attacking && katanaHits(e)){
      e.hit=true; e.life=0; G.score += 25; fx.slash();
    } else if (rectRect(pb, e)){
      die();
      return;
    }
  }
  for (let i=enemies.length-1;i>=0;i--) if (enemies[i].life<=0) enemies.splice(i,1);

  // obstacles
  for (const o of obstacles){
    if (rectRect(pb, o)){
      if (o.type==='laser' && P.sliding){ /* slide under */ }
      else die();
    }
  }

  // scoring over time
  G.score += 0.1*G.speed;
  if (G.score>G.best){
    G.best = G.score;
    localStorage.setItem('goldy_ninja_best', String(G.best|0));
  }

  // spawn new
  if (G.t % 2 === 0) spawn();

  G.t++;
}

function onJump(){
  if (!P.alive) return;
  if (P.jumps < P.maxJumps){
    P.vy = -14;
    P.jumps++;
    fx.jump();
  }
}

function onSlash(){
  if (!P.alive) return;
  if (!P.attacking){
    P.attacking = true;
    P.attackT = 12; // frames
    fx.slash();
  }
}

function die(){
  fx.hit();
  P.alive = false;
  paused = true;
  document.getElementById('pauseBtn').textContent='Play';
  // show restart prompt
  setTimeout(()=>{
    alert('Game over! Score: '+(G.score|0));
    reset();
  }, 50);
}

function reset(){
  obstacles.length=0; orbs.length=0; enemies.length=0;
  G.speed=5; G.t=0; G.score=0;
  P.x=150; P.y=G.ground - P.h; P.vy=0; P.jumps=0; P.sliding=false; P.attacking=false; P.alive=true;
  paused=false;
  document.getElementById('pauseBtn').textContent='Pause';
}

function startGame(){
  reset();
  startOverlay.classList.remove('show');
}

// --- geometry helpers
function getPlayerBox(){
  const h = P.sliding ? P.h*0.55 : P.h;
  const y = P.sliding ? (P.y + P.h - h) : P.y;
  return {x:P.x, y:y, w:P.w, h:h};
}
function rectRect(a,b){ return (a.x < b.x+b.w && a.x+a.w > b.x && a.y < b.y+b.h && a.y+a.h > b.y); }
function rectCircleCollide(rect, circ){
  const cx = Math.max(rect.x, Math.min(circ.x, rect.x+rect.w));
  const cy = Math.max(rect.y, Math.min(circ.y, rect.y+rect.h));
  const dx = circ.x - cx, dy = circ.y - cy;
  return (dx*dx + dy*dy) < circ.r*circ.r;
}

// --- draw
function drawBg(){
  // parallax grid
  ctx.save();
  ctx.fillStyle = '#060814';
  ctx.fillRect(0,0,canvas.width,canvas.height);
  const hue = G.hue;
  ctx.strokeStyle = `hsla(${hue}, 100%, 60%, 0.08)`;
  for (let x=0;x<canvas.width;x+=40){ ctx.beginPath(); ctx.moveTo(x,0); ctx.lineTo(x,canvas.height); ctx.stroke(); }
  for (let y=0;y<canvas.height;y+=40){ ctx.beginPath(); ctx.moveTo(0,y); ctx.lineTo(canvas.width,y); ctx.stroke(); }
  // city silhouettes
  ctx.strokeStyle = `hsla(${hue}, 100%, 60%, 0.18)`;
  ctx.beginPath();
  for (let x=0;x<canvas.width;x+=80){
    const h = 100 + 80*Math.sin((x+G.t*2)*0.02);
    ctx.rect(x, canvas.height-60-h, 60, h);
  }
  ctx.stroke();
  ctx.restore();
}

function drawGround(){
  ctx.save();
  const hue = G.hue;
  ctx.fillStyle = `hsla(${hue}, 100%, 60%, 0.18)`;
  ctx.fillRect(0, G.ground, canvas.width, 4);
  ctx.fillStyle = `hsla(${hue}, 100%, 60%, 0.35)`;
  for (let x=0;x<canvas.width;x+=30){
    ctx.fillRect(x, G.ground+4, 16, 2);
  }
  ctx.restore();
}

function drawPlayer(){
  ctx.save();
  ctx.translate(P.x, P.y);
  // body glow
  ctx.fillStyle = 'rgba(255,255,255,0.15)';
  ctx.fillRect(-P.w/2-4, -P.h/2-4, P.w+8, P.h+8);
  // body
  ctx.fillStyle = '#00ffd0';
  ctx.fillRect(-P.w/2, -P.h/2, P.w, P.h);

  // face visor
  ctx.fillStyle='#001018';
  ctx.fillRect(-P.w/2+4, -P.h/2+6, P.w-8, 10);

  // if sliding, show crouch
  if (P.sliding){
    ctx.fillStyle='#00ffd0';
    ctx.fillRect(-P.w/2, P.h/2-10, P.w, 10);
  }

  // glowing katana slash
  if (P.attacking){
    const t = P.attackT;
    const prog = (12 - t)/12;
    const startAng = -Math.PI*0.2;
    const endAng = Math.PI*1.2;
    const ang = startAng + (endAng - startAng)*prog;
    const r = 60;
    // glow arc
    ctx.strokeStyle = 'rgba(255, 58, 209, 0.35)';
    ctx.lineWidth = 16;
    ctx.beginPath();
    ctx.arc(10, -10, r, ang-0.2, ang+0.2);
    ctx.stroke();
    // bright edge
    ctx.strokeStyle = '#ff3ad1';
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.arc(10, -10, r, ang-0.18, ang+0.18);
    ctx.stroke();
  }

  ctx.restore();
}

function drawEntities(){
  // obstacles
  for (const o of obstacles){
    ctx.save();
    ctx.translate(o.x, o.y);
    const color = (o.type==='laser')? 'rgba(255,240,80,0.9)' : '#3aa8ff';
    ctx.fillStyle = color;
    if (o.type==='spike'){
      ctx.beginPath();
      ctx.moveTo(0,o.h);
      ctx.lineTo(o.w/2,0);
      ctx.lineTo(o.w, o.h);
      ctx.closePath();
      ctx.fill();
    } else if (o.type==='wall'){
      ctx.fillRect(0,0,o.w,o.h);
    } else { // laser
      ctx.fillRect(0,o.h-10,o.w*2,10);
    }
    ctx.restore();
  }
  // orbs
  for (const orb of orbs){
    ctx.save();
    ctx.translate(orb.x, orb.y);
    ctx.fillStyle='rgba(80,255,200,0.7)';
    ctx.beginPath(); ctx.arc(0,0,orb.r,0,Math.PI*2); ctx.fill();
    ctx.fillStyle='rgba(255,255,255,0.7)';
    ctx.beginPath(); ctx.arc(-3,-3,3,0,Math.PI*2); ctx.fill();
    ctx.restore();
  }
  // enemies
  for (const e of enemies){
    ctx.save();
    ctx.translate(e.x,e.y);
    ctx.fillStyle = e.hit? 'rgba(255,58,209,0.6)' : '#ff3ad1';
    ctx.fillRect(0,0,e.w,e.h);
    // eyes
    ctx.fillStyle='#001018'; ctx.fillRect(6,8,8,8); ctx.fillRect(e.w-14,8,8,8);
    ctx.restore();
  }
}

function katanaHits(rect){
  // approximate slash arc as a short wide sector in front of player
  if (!P.attacking) return false;
  const cx = P.x + 10, cy = P.y - 10;
  const r = 70;
  // rough check: if enemy center near the circle
  const ex = rect.x + rect.w/2, ey = rect.y + rect.h/2;
  const d = Math.hypot(ex-cx, ey-cy);
  if (d>r+30) return false;
  // angle window
  const a = Math.atan2(ey-cy, ex-cx);
  // during attack, sweep covers wide range; accept any angle above midline
  return (a > -1.2 && a < 1.6);
}

function hud(){
  document.getElementById('uiScore').textContent = 'Score: ' + (G.score|0);
  document.getElementById('uiBest').textContent = 'Best: ' + (G.best|0);
  document.getElementById('uiSpeed').textContent = 'Speed: ' + (G.speed.toFixed(1)) + 'x';
}

function gameLoop(){
  if (!paused){
    update();
  }
  // draw
  drawBg();
  drawGround();
  drawEntities();
  drawPlayer();
  hud();
  requestAnimationFrame(gameLoop);
}

function init(){
  drawBg(); drawGround(); drawPlayer();
  gameLoop();
}
init();
