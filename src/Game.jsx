// File: src/Game.jsx
import React, { useEffect, useRef, useState, useCallback, useMemo } from "react";
import { createRoot } from "react-dom/client";
import { motion, AnimatePresence } from "framer-motion";


const TILE = 16;
const SCALE = 2;
const W = 20;
const H = 12;
const WIDTH = W * TILE;
const HEIGHT = H * TILE;
const MS_TO_SEC = 1000;

const clamp = (n, a, b) => Math.max(a, Math.min(b, n));

function deepClone(v) {
  return JSON.parse(JSON.stringify(v));
}

function uid(prefix = "") {
  return prefix + Math.random().toString(36).slice(2, 9);
}

function vec(x = 0, y = 0) {
  return { x, y };
}

function dist(a, b) {
  const dx = a.x - b.x;
  const dy = a.y - b.y;
  return Math.sqrt(dx * dx + dy * dy);
}

const TILE_EMPTY = 0;
const TILE_WALL = 1;
const TILE_FLOOR = 2;
const TILE_WATER = 3;
const TILE_CHEST = 4;
const TILE_DOOR = 5;

const ENEMY_SKELETON = "skeleton";
const ENEMY_ZOMBIE = "zombie";

const GAME_STATE_PLAYING = "playing";
const GAME_STATE_PAUSED = "paused";
const GAME_STATE_OVER = "over";

const animations = {
  idle: [{ ox: 0, oy: 0 }],
  walk: [{ ox: 0, oy: 0 }, { ox: 4, oy: 0 }, { ox: 0, oy: 0 }, { ox: -4, oy: 0 }],
  swing: [{ ox: 0, oy: 0 }, { ox: 8, oy: 0 }, { ox: 0, oy: 0 }],
  cast: [{ ox: 0, oy: 0 }, { ox: 0, oy: -8 }, { ox: 0, oy: 0 }],
  death: [{ ox: 0, oy: 0 }, { ox: 0, oy: 6 }, { ox: 0, oy: 12 }],
};

const defaultMap = [
  [1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1],
  [1,2,2,2,2,2,2,2,2,2,2,2,2,2,2,2,2,2,4,1],
  [1,2,1,1,1,2,1,1,1,2,1,1,1,2,1,1,1,2,2,1],
  [1,2,1,3,1,2,1,3,1,2,1,3,1,2,1,3,1,2,2,1],
  [1,2,1,1,1,2,1,1,1,2,1,1,1,2,1,1,1,2,2,1],
  [1,2,2,2,2,2,2,2,2,2,2,2,2,2,2,2,2,2,2,1],
  [1,2,1,1,1,2,1,1,1,2,1,1,1,2,1,1,1,2,2,1],
  [1,2,1,3,1,2,1,3,1,2,1,3,1,2,1,3,1,2,2,1],
  [1,2,1,1,1,2,1,1,1,2,1,1,1,2,1,1,1,2,2,1],
  [1,2,2,2,2,2,2,2,2,2,2,2,2,2,2,2,2,2,2,1],
  [1,2,2,2,2,2,2,2,2,2,2,2,2,2,2,2,2,2,2,1],
  [1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1]
];

const monsterTemplates = {
  skeleton: {
    idPrefix: "sk",
    hp: 30,
    maxHp: 30,
    speed: 40,
    damage: 6,
    color: "#C5C1B6",
    size: 12,
    agroRange: 120,
    attackRange: 20,
    xp: 12,
    loot: { gold: [3,8], potion: [0,0] },
  },
  zombie: {
    idPrefix: "zb",
    hp: 45,
    maxHp: 45,
    speed: 25,
    damage: 10,
    color: "#4f874f",
    size: 14,
    agroRange: 100,
    attackRange: 18,
    xp: 18,
    loot: { gold: [5,12], potion: [0,1] },
  }
};

function makeMonster(type, x, y) {
  const t = monsterTemplates[type];
  return {
    id: uid(t.idPrefix),
    type,
    x,
    y,
    vx: 0,
    vy: 0,
    hp: t.hp,
    maxHp: t.maxHp,
    speed: t.speed,
    damage: t.damage,
    color: t.color,
    size: t.size,
    agroRange: t.agroRange,
    attackRange: t.attackRange,
    xp: t.xp,
    loot: t.loot,
    state: "idle",
    anim: "idle",
    animTime: 0,
    cooldown: 0
  };
}

function randomInt(min, max) {
  return Math.floor(Math.random() * (max - min + 1)) + min;
}

function makeHero() {
  return {
    id: "hero",
    x: WIDTH / 2,
    y: HEIGHT / 2,
    vx: 0,
    vy: 0,
    speed: 90,
    size: 14,
    hp: 100,
    maxHp: 100,
    mp: 60,
    maxMp: 60,
    level: 1,
    xp: 0,
    nextXp: 100,
    attack: 12,
    magic: 18,
    inv: { gold: 0, potions: 1 },
    facing: { x: 1, y: 0 },
    anim: "idle",
    animTime: 0,
    swordCooldown: 0,
    castCooldown: 0,
    swordRange: 20,
    isAttacking: false,
    isCasting: false,
    dash: { ready: true, cooldown: 0 }
  };
}

function clampMap(map, x, y) {
  const rx = clamp(Math.floor(x / TILE), 0, W - 1);
  const ry = clamp(Math.floor(y / TILE), 0, H - 1);
  return { tx: rx, ty: ry };
}

function tileAt(map, x, y) {
  const rx = Math.floor(x / TILE);
  const ry = Math.floor(y / TILE);
  if (ry < 0 || ry >= map.length || rx < 0 || rx >= map[0].length) return TILE_WALL;
  return map[ry][rx];
}

function rectanglesCollide(a, b) {
  return !(a.x + a.w < b.x || b.x + b.w < a.x || a.y + a.h < b.y || b.y + b.h < a.y);
}

function circleRectCollide(cx, cy, r, rx, ry, rw, rh) {
  const nearestX = Math.max(rx, Math.min(cx, rx + rw));
  const nearestY = Math.max(ry, Math.min(cy, ry + rh));
  const dx = cx - nearestX;
  const dy = cy - nearestY;
  return dx * dx + dy * dy < r * r;
}

export default function Game() {
  const canvasRef = useRef(null);
  const [map, setMap] = useState(() => deepClone(defaultMap));
  const [hero, setHero] = useState(() => makeHero());
  const [monsters, setMonsters] = useState(() => {
    const arr = [];
    arr.push(makeMonster(ENEMY_SKELETON, 80, 80));
    arr.push(makeMonster(ENEMY_SKELETON, 200, 160));
    arr.push(makeMonster(ENEMY_ZOMBIE, 300, 60));
    arr.push(makeMonster(ENEMY_ZOMBIE, 680, 220));
    arr.push(makeMonster(ENEMY_SKELETON, 120, 340));
    arr.push(makeMonster(ENEMY_SKELETON, 540, 120));
    arr.push(makeMonster(ENEMY_ZOMBIE, 420, 300));
    arr.push(makeMonster(ENEMY_SKELETON, 160, 260));
    arr.push(makeMonster(ENEMY_ZOMBIE, 720, 80));
    return arr;
  });
  const [projectiles, setProjectiles] = useState([]);
  const [particles, setParticles] = useState([]);
  const [gameState, setGameState] = useState(GAME_STATE_PLAYING);
  const [keys, setKeys] = useState({});
  const lastTimeRef = useRef(performance.now());
  const [uiOpen, setUiOpen] = useState({ inventory: false, map: false });
  const [messages, setMessages] = useState([]);
  const [paused, setPaused] = useState(false);
  const [shake, setShake] = useState(0);
  const [difficulty, setDifficulty] = useState(1);
  const animRef = useRef(null);

  useEffect(() => {
    const onKeyDown = (e) => {
      setKeys(k => ({ ...k, [e.key.toLowerCase()]: true }));
      if (e.key.toLowerCase() === "p") {
        setPaused(p => !p);
        setGameState(s => (s === GAME_STATE_PLAYING ? GAME_STATE_PAUSED : GAME_STATE_PLAYING));
      }
      if (e.key.toLowerCase() === "i") setUiOpen(u => ({ ...u, inventory: !u.inventory }));
      if (e.key.toLowerCase() === "m") setUiOpen(u => ({ ...u, map: !u.map }));
      if (e.key.toLowerCase() === "r") {
        restart();
      }
      if (e.key === " ") {
        e.preventDefault();
        heroAttack();
      }
      if (e.key.toLowerCase() === "q") {
        heroCast();
      }
      if (e.key.toLowerCase() === "e") {
        heroDash();
      }
    };
    const onKeyUp = (e) => {
      setKeys(k => {
        const copy = { ...k };
        delete copy[e.key.toLowerCase()];
        return copy;
      });
    };
    window.addEventListener("keydown", onKeyDown);
    window.addEventListener("keyup", onKeyUp);
    return () => {
      window.removeEventListener("keydown", onKeyDown);
      window.removeEventListener("keyup", onKeyUp);
    };
    // eslint-disable-next-line
  }, [hero]);

  const pushMessage = useCallback((text) => {
    setMessages(m => {
      const arr = [...m, { id: uid("msg"), text, time: Date.now() }];
      return arr.slice(-6);
    });
  }, []);

  useEffect(() => {
    const interval = setInterval(() => {
      setMessages(m => m.filter(msg => Date.now() - msg.time < 5000));
    }, 1000);
    return () => clearInterval(interval);
  }, []);

  const restart = useCallback(() => {
    setHero(makeHero());
    setMonsters(() => {
      const arr = [];
      arr.push(makeMonster(ENEMY_SKELETON, 80, 80));
      arr.push(makeMonster(ENEMY_SKELETON, 200, 160));
      arr.push(makeMonster(ENEMY_ZOMBIE, 300, 60));
      arr.push(makeMonster(ENEMY_ZOMBIE, 680, 220));
      arr.push(makeMonster(ENEMY_SKELETON, 120, 340));
      arr.push(makeMonster(ENEMY_SKELETON, 540, 120));
      arr.push(makeMonster(ENEMY_ZOMBIE, 420, 300));
      arr.push(makeMonster(ENEMY_SKELETON, 160, 260));
      arr.push(makeMonster(ENEMY_ZOMBIE, 720, 80));
      return arr;
    });
    setProjectiles([]);
    setParticles([]);
    setMap(deepClone(defaultMap));
    setGameState(GAME_STATE_PLAYING);
    setPaused(false);
    setUiOpen({ inventory: false, map: false });
    pushMessage("Game restarted");
  }, [pushMessage]);

  useEffect(() => {
    lastTimeRef.current = performance.now();
    const loop = (t) => {
      const dt = (t - lastTimeRef.current) / MS_TO_SEC;
      lastTimeRef.current = t;
      if (!paused) {
        update(dt);
      }
      animRef.current = requestAnimationFrame(loop);
    };
    animRef.current = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(animRef.current);
    // eslint-disable-next-line
  }, [paused, hero, monsters, projectiles, particles, keys]);

  const spawnParticle = useCallback((x, y, color = "#fff", life = 0.6, count = 6, size = 2) => {
    setParticles(p => {
      const newP = [...p];
      for (let i = 0; i < count; i++) {
        newP.push({
          id: uid("prt"),
          x,
          y,
          vx: (Math.random() - 0.5) * 120,
          vy: (Math.random() - 0.5) * 120,
          life,
          maxLife: life,
          color,
          size: size + Math.random() * size,
        });
      }
      return newP;
    });
  }, []);

  const heroAttack = useCallback(() => {
    setHero(h => {
      if (h.swordCooldown > 0) return h;
      pushMessage("Slash!");
      spawnParticle(h.x + h.facing.x * 12, h.y + h.facing.y * 6, "#ffd1b3", 0.4, 8, 3);
      const nh = { ...h, swordCooldown: 0.35, anim: "swing", animTime: 0, isAttacking: true };
      return nh;
    });
  }, [pushMessage, spawnParticle]);

  const heroCast = useCallback(() => {
    setHero(h => {
      if (h.castCooldown > 0 || h.mp < 8) {
        return h;
      }
      pushMessage("Magic!");
      spawnParticle(h.x, h.y - 8, "#b3d1ff", 12, 12, 2);
      const angle = Math.atan2(h.facing.y, h.facing.x);
      const speed = 320;
      setProjectiles(ps => [...ps, {
        id: uid("prj"),
        x: h.x + Math.cos(angle) * 12,
        y: h.y + Math.sin(angle) * 12,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed,
        life: 2,
        damage: h.magic,
        color: "#7fc6ff",
        size: 6,
      }]);
      const nh = { ...h, mp: h.mp - 8, castCooldown: 0.6, anim: "cast", animTime: 0, isCasting: true };
      return nh;
    });
  }, [pushMessage, spawnParticle]);

  const heroDash = useCallback(() => {
    setHero(h => {
      if (!h.dash.ready) return h;
      const dashSpeed = 360;
      const nh = { ...h, vx: h.facing.x * dashSpeed, vy: h.facing.y * dashSpeed, dash: { ready: false, cooldown: 2.0 } };
      pushMessage("Dash!");
      spawnParticle(h.x, h.y, "#fff0d1", 0.5, 10, 3);
      return nh;
    });
  }, [pushMessage, spawnParticle]);

  const update = (dt) => {
    setHero(h => {
      let nh = { ...h };
      nh.animTime += dt;
      if (nh.swordCooldown > 0) nh.swordCooldown = Math.max(0, nh.swordCooldown - dt);
      if (nh.castCooldown > 0) nh.castCooldown = Math.max(0, nh.castCooldown - dt);
      if (!nh.dash.ready) {
        nh.dash.cooldown = Math.max(0, nh.dash.cooldown - dt);
        if (nh.dash.cooldown <= 0) nh.dash.ready = true;
      }
      const input = {
        left: keys["arrowleft"] || keys["a"],
        right: keys["arrowright"] || keys["d"],
        up: keys["arrowup"] || keys["w"],
        down: keys["arrowdown"] || keys["s"]
      };
      let mx = 0, my = 0;
      if (input.left) mx -= 1;
      if (input.right) mx += 1;
      if (input.up) my -= 1;
      if (input.down) my += 1;
      if (mx !== 0 || my !== 0) {
        const len = Math.sqrt(mx * mx + my * my) || 1;
        const speed = nh.speed;
        nh.vx = (mx / len) * speed;
        nh.vy = (my / len) * speed;
        nh.anim = "walk";
        nh.facing = { x: mx / len, y: my / len };
      } else {
        nh.vx = nh.vx * 0.6;
        nh.vy = nh.vy * 0.6;
        if (!nh.isAttacking && !nh.isCasting) nh.anim = "idle";
      }
      const nx = nh.x + nh.vx * dt;
      const ny = nh.y + nh.vy * dt;
      if (!collidesWithMap(map, nx, nh.y, nh.size)) nh.x = nx;
      if (!collidesWithMap(map, nh.x, ny, nh.size)) nh.y = ny;
      if (Math.abs(nh.vx) < 0.5) nh.vx = 0;
      if (Math.abs(nh.vy) < 0.5) nh.vy = 0;
      if (nh.isAttacking && nh.anim !== "swing") nh.isAttacking = false;
      if (nh.isCasting && nh.anim !== "cast") nh.isCasting = false;
      if (nh.animTime > 1.2) nh.animTime = 0;
      if (nh.mp < nh.maxMp) nh.mp = Math.min(nh.maxMp, nh.mp + dt * 6);
      return nh;
    });

    setProjectiles(pr => {
      let newPr = pr.map(p => ({ ...p, x: p.x + p.vx * dt, y: p.y + p.vy * dt, life: p.life - dt }));
      newPr.forEach(p => {
        if (p.life > 0) {
          const hit = monsters.find(m => dist({ x: p.x, y: p.y }, m) < m.size + p.size);
          if (hit) {
            hit.hp -= p.damage;
            spawnParticle(p.x, p.y, "#7fd1ff", 0.4, 8, 2);
            setShake(s => Math.min(8, s + 1));
            p.life = -1;
            if (hit.hp <= 0) {
              killMonster(hit.id);
            }
          }
        }
      });
      newPr = newPr.filter(p => p.life > 0);
      return newPr;
    });

    setParticles(ps => {
      const newP = [];
      for (const p of ps) {
        const np = { ...p };
        np.life -= dt;
        np.x += np.vx * dt;
        np.y += np.vy * dt;
        np.vx *= 0.98;
        np.vy *= 0.98;
        if (np.life > 0) newP.push(np);
      }
      return newP;
    });

    setMonsters(ms => {
      const newM = ms.map(m => ({ ...m }));
      for (const m of newM) {
        m.animTime += dt;
        if (m.cooldown > 0) m.cooldown = Math.max(0, m.cooldown - dt);
        const h = hero;
        const d = dist(m, h);
        if (d < m.agroRange) {
          const dx = h.x - m.x;
          const dy = h.y - m.y;
          const len = Math.sqrt(dx * dx + dy * dy) || 1;
          m.vx = (dx / len) * m.speed;
          m.vy = (dy / len) * m.speed;
          m.state = "chase";
          m.anim = "walk";
        } else {
          m.vx *= 0.85;
          m.vy *= 0.85;
          m.state = "idle";
          m.anim = "idle";
        }
        const nx = m.x + m.vx * dt;
        const ny = m.y + m.vy * dt;
        if (!collidesWithMap(map, nx, m.y, m.size)) m.x = nx;
        if (!collidesWithMap(map, m.x, ny, m.size)) m.y = ny;
        if (d < m.attackRange + m.size + 2 && m.cooldown <= 0) {
          const hit = { dmg: m.damage, x: m.x, y: m.y };
          hurtHero(hit);
          m.cooldown = 1.0 + Math.random() * 0.6;
          spawnParticle(m.x, m.y, "#ffb3b3", 6, 6, 2);
          setShake(s => Math.min(10, s + 2));
        }
        if (m.hp <= 0) {
          // handled elsewhere
        }
      }
      return newM;
    });

    setHero(hh => {
      const nh = { ...hh };
      if (nh.swordCooldown > 0) nh.swordCooldown = Math.max(0, nh.swordCooldown - dt);
      if (nh.castCooldown > 0) nh.castCooldown = Math.max(0, nh.castCooldown - dt);
      if (nh.swordCooldown <= 0 && nh.isAttacking) {
        const hitList = monsters.filter(m => {
          const dx = m.x - nh.x;
          const dy = m.y - nh.y;
          const ang = Math.atan2(dy, dx);
          const facingAng = Math.atan2(nh.facing.y, nh.facing.x);
          const da = Math.abs(normalizeAngle(ang - facingAng));
          const dlen = Math.sqrt(dx * dx + dy * dy);
          return da < Math.PI / 2 && dlen < nh.swordRange + m.size;
        });
        for (const mm of hitList) {
          mm.hp -= nh.attack;
          spawnParticle(mm.x, mm.y, "#ffd1b3", 0.4, 10, 2);
          setShake(s => Math.min(12, s + 2));
          if (mm.hp <= 0) {
            killMonster(mm.id);
          }
        }
        nh.isAttacking = false;
      }
      return nh;
    });
    if (shake > 0) {
      setShake(s => Math.max(0, s - dt * 8));
    }
  };

  const normalizeAngle = (a) => {
    while (a > Math.PI) a -= Math.PI * 2;
    while (a < -Math.PI) a += Math.PI * 2;
    return a;
  };

  const collidesWithMap = (map, cx, cy, size) => {
    const r = size / 2;
    const left = cx - r;
    const right = cx + r;
    const top = cy - r;
    const bottom = cy + r;
    const tx1 = Math.floor(left / TILE), ty1 = Math.floor(top / TILE);
    const tx2 = Math.floor(right / TILE), ty2 = Math.floor(bottom / TILE);
    for (let ty = ty1; ty <= ty2; ty++) {
      for (let tx = tx1; tx <= tx2; tx++) {
        const tile = (ty < 0 || ty >= map.length || tx < 0 || tx >= map[0].length) ? TILE_WALL : map[ty][tx];
        if (tile === TILE_WALL) return true;
        if (tile === TILE_WATER) {
          // water slows down but doesn't block here
        }
      }
    }
    return false;
  };

  const hurtHero = (hit) => {
    setHero(h => {
      const nh = { ...h };
      nh.hp -= hit.dmg;
      if (nh.hp <= 0) {
        nh.hp = 0;
        setGameState(GAME_STATE_OVER);
        setPaused(true);
        pushMessage("You died");
      } else {
        pushMessage(`Hit for ${hit.dmg}`);
      }
      return nh;
    });
  };

  const killMonster = (id) => {
    setMonsters(ms => {
      const idx = ms.findIndex(m => m.id === id);
      if (idx >= 0) {
        const m = ms[idx];
        spawnParticle(m.x, m.y, "#ffffff", 1, 18, 3);
        setHero(h => {
          const nh = { ...h };
          nh.xp += m.xp;
          nh.inv.gold += randomInt(m.loot.gold[0], m.loot.gold[1]);
          const potionChance = m.loot.potion[1];
          if (randomInt(0, 10) < potionChance) nh.inv.potions += 1;
          while (nh.xp >= nh.nextXp) {
            nh.xp -= nh.nextXp;
            nh.level += 1;
            nh.nextXp = Math.round(nh.nextXp * 1.4);
            nh.maxHp += 8;
            nh.hp = nh.maxHp;
            nh.attack += 2;
            nh.magic += 2;
            pushMessage("Level up!");
          }
          return nh;
        });
        const newMs = [...ms];
        newMs.splice(idx, 1);
        return newMs;
      }
      return ms;
    });
  };

  const draw = () => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    ctx.save();
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.scale(SCALE, SCALE);
    ctx.fillStyle = "#0b0b0b";
    ctx.fillRect(0, 0, WIDTH, HEIGHT);
    for (let y = 0; y < map.length; y++) {
      for (let x = 0; x < map[0].length; x++) {
        const t = map[y][x];
        const px = x * TILE;
        const py = y * TILE;
        if (t === TILE_WALL) {
          ctx.fillStyle = "#2f2f2f";
          ctx.fillRect(px, py, TILE, TILE);
          ctx.fillStyle = "#1e1e1e";
          ctx.fillRect(px + 2, py + 2, TILE - 4, TILE - 4);
        } else if (t === TILE_FLOOR || t === TILE_EMPTY) {
          ctx.fillStyle = "#292929";
          ctx.fillRect(px, py, TILE, TILE);
          ctx.fillStyle = "#252525";
          ctx.fillRect(px + 1, py + 1, TILE - 2, TILE - 2);
        } else if (t === TILE_WATER) {
          ctx.fillStyle = "#102030";
          ctx.fillRect(px, py, TILE, TILE);
          ctx.fillStyle = "#12344f";
          ctx.fillRect(px + 1, py + 1, TILE - 2, TILE - 2);
        } else if (t === TILE_CHEST) {
          ctx.fillStyle = "#2d2d2d";
          ctx.fillRect(px, py, TILE, TILE);
          ctx.fillStyle = "#b38f00";
          ctx.fillRect(px + 3, py + 3, TILE - 6, TILE - 6);
        } else if (t === TILE_DOOR) {
          ctx.fillStyle = "#443322";
          ctx.fillRect(px, py, TILE, TILE);
          ctx.fillStyle = "#221100";
          ctx.fillRect(px + 3, py + 3, TILE - 6, TILE - 6);
        }
      }
    }
    for (const p of particles) {
      const alpha = p.life / p.maxLife;
      ctx.globalAlpha = Math.max(0, alpha);
      ctx.fillStyle = p.color;
      ctx.fillRect(p.x - p.size / 2, p.y - p.size / 2, p.size, p.size);
      ctx.globalAlpha = 1;
    }
    for (const pr of projectiles) {
      ctx.fillStyle = pr.color;
      ctx.beginPath();
      ctx.arc(pr.x, pr.y, pr.size, 0, Math.PI * 2);
      ctx.fill();
    }
    for (const m of monsters) {
      ctx.fillStyle = m.color;
      ctx.beginPath();
      ctx.arc(m.x, m.y, m.size, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = "#000000";
      ctx.fillRect(m.x - m.size, m.y - m.size - 8, (m.maxHp > 0 ? (m.hp / m.maxHp) : 0) * m.size * 2, 4);
    }
    const h = hero;
    ctx.fillStyle = "#ffd1b3";
    ctx.beginPath();
    ctx.arc(h.x, h.y, h.size, 0, Math.PI * 2);
    ctx.fill();
    if (h.isAttacking) {
      ctx.strokeStyle = "#ffd1b3";
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(h.x, h.y);
      ctx.lineTo(h.x + h.facing.x * 24, h.y + h.facing.y * 24);
      ctx.stroke();
    }
    ctx.fillStyle = "#fff";
    ctx.fillRect(6, HEIGHT - 20, 120, 8);
    ctx.fillStyle = "#ff6b6b";
    ctx.fillRect(6, HEIGHT - 20, clamp((h.hp / h.maxHp) * 120, 0, 120), 8);
    ctx.fillStyle = "#fff";
    ctx.fillRect(6, HEIGHT - 10, 120, 6);
    ctx.fillStyle = "#6bb3ff";
    ctx.fillRect(6, HEIGHT - 10, clamp((h.mp / h.maxMp) * 120, 0, 120), 6);
    ctx.fillStyle = "#ffffffcc";
    ctx.font = "10px monospace";
    ctx.fillText(`HP ${Math.round(h.hp)}/${h.maxHp}`, 8, HEIGHT - 24);
    ctx.fillText(`MP ${Math.round(h.mp)}/${h.maxMp}`, 8, HEIGHT - 2);
    ctx.fillStyle = "#ffffff99";
    ctx.fillText(`Lvl ${h.level} XP ${h.xp}/${h.nextXp}`, WIDTH - 120, HEIGHT - 2);
    ctx.restore();
  };

  useEffect(() => {
    draw();
    // eslint-disable-next-line
  }, [map, hero, monsters, projectiles, particles, shake]);

  return (
    <div className="game-root" style={{ userSelect: "none" }}>
      <div className="topbar">
        <div className="title">Pixel Dungeon — Hero of Light</div>
        <div className="controls">
          <button onClick={() => { heroAttack(); }} className="btn">Sword (Space)</button>
          <button onClick={() => { heroCast(); }} className="btn">Magic (Q)</button>
          <button onClick={() => { heroDash(); }} className="btn">Dash (E)</button>
          <button onClick={() => { setPaused(p => !p); setGameState(s => s === GAME_STATE_PLAYING ? GAME_STATE_PAUSED : GAME_STATE_PLAYING); }} className="btn">{paused ? "Resume" : "Pause"}</button>
          <button onClick={() => restart()} className="btn">Restart (R)</button>
        </div>
      </div>
      <div className="layout">
        <div className="viewport" style={{ transform: `scale(${SCALE})` }}>
          <div className="canvaswrap" style={{ transform: `translate(${(Math.random() - 0.5) * shake}px, ${(Math.random() - 0.5) * shake}px)` }}>
            <canvas ref={canvasRef} width={WIDTH * SCALE} height={HEIGHT * SCALE} style={{ width: WIDTH * SCALE, height: HEIGHT * SCALE }} />
          </div>
        </div>
        <div className="sidebar">
          <div className="panel">
            <div className="section">
              <div className="label">Hero</div>
              <div className="stat">HP: {Math.round(hero.hp)}/{hero.maxHp}</div>
              <div className="stat">MP: {Math.round(hero.mp)}/{hero.maxMp}</div>
              <div className="stat">Level: {hero.level}</div>
              <div className="stat">XP: {hero.xp}/{hero.nextXp}</div>
              <div className="stat">Attack: {hero.attack}</div>
              <div className="stat">Magic: {hero.magic}</div>
            </div>
            <div className="section">
              <div className="label">Inventory</div>
              <div className="inv">
                <div className="invitem">
                  <div>Gold</div>
                  <div className="invval">{hero.inv.gold}</div>
                </div>
                <div className="invitem">
                  <div>Potions</div>
                  <div className="invval">{hero.inv.potions}</div>
                </div>
              </div>
              <div className="invbuttons">
                <button className="btn" onClick={() => setHero(h => { if (h.inv.potions > 0 && h.hp < h.maxHp) { const nh = { ...h, hp: Math.min(h.maxHp, h.hp + 40), inv: { ...h.inv, potions: h.inv.potions - 1 } }; pushMessage("Used potion"); spawnParticle(h.x, h.y, "#ffd1b3", 0.6, 12, 3); return nh; } return h; })}>Use Potion</button>
                <button className="btn" onClick={() => { setHero(h => ({ ...h, hp: h.maxHp, mp: h.maxMp })); pushMessage("Healed"); }}>Heal</button>
              </div>
            </div>
            <div className="section">
              <div className="label">Quests</div>
              <div className="quest">Clear the dungeon</div>
              <div className="quest small">Find chests for loot</div>
            </div>
            <div className="section">
              <div className="label">Map</div>
              <div className="mini-map">
                <MiniMap map={map} hero={hero} monsters={monsters} />
              </div>
            </div>
            <div className="section">
              <div className="label">Messages</div>
              <div className="msgbox">
                <AnimatePresence>
                  {messages.map(m => (
                    <motion.div key={m.id} initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -6 }} className="msg">{m.text}</motion.div>
                  ))}
                </AnimatePresence>
              </div>
            </div>
          </div>
          <div className="panel small">
            <div className="label">Enemies</div>
            <div className="enemylist">
              {monsters.map(m => (
                <div key={m.id} className="enemy">
                  <div className="dot" style={{ background: m.color }} />
                  <div className="ename">{m.type} ({Math.round(m.hp)})</div>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

function MiniMap({ map = [[]], hero = { x: 0, y: 0 }, monsters = [] }) {
  const w = 160;
  const h = 96;
  const cols = (map[0] && map[0].length) || 1;
  const rows = map.length || 1;
  const cellW = w / cols;
  const cellH = h / rows;
  return (
    <svg
      width={w}
      height={h}
      viewBox={`0 0 ${w} ${h}`}
      style={{ display: "block", background: "#0b0b0b", borderRadius: 6 }}
    >
      {map.map((row, ry) =>
        row.map((t, rx) => {
          let fill = "#111";
          if (t === TILE_WALL) fill = "#333";
          if (t === TILE_FLOOR) fill = "#1a1a1a";
          if (t === TILE_WATER) fill = "#052036";
          if (t === TILE_CHEST) fill = "#4a3c00";
          return (
            <rect
              key={`${rx}-${ry}`}
              x={rx * cellW}
              y={ry * cellH}
              width={cellW}
              height={cellH}
              fill={fill}
              stroke="#000"
              strokeWidth="0.2"
            />
          );
        })
      )}
      <circle cx={(hero.x / WIDTH) * w} cy={(hero.y / HEIGHT) * h} r={3} fill="#ffd1b3" />
      {monsters.map(m => (
        <circle key={m.id} cx={(m.x / WIDTH) * w} cy={(m.y / HEIGHT) * h} r={2} fill={m.color} />
      ))}
    </svg>
  );
}

