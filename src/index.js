// File: src/index.js
import React from "react";
import { createRoot } from "react-dom/client";
import Game from "./Game";


const root = document.getElementById("root");
if (root) {
  createRoot(root).render(<Game />);
} else {
  const r = document.createElement("div");
  r.id = "root";
  document.body.style.margin = "0";
  document.body.style.background = "#080808";
  document.body.appendChild(r);
  createRoot(r).render(<Game />);
}

/* CSS injected for game */
const css = `
:root {
  --bg: #070707;
  --panel: #111111;
  --accent: #ffd1b3;
  --muted: #9a9a9a;
  --glass: rgba(255,255,255,0.03);
  font-family: ui-monospace, SFMono-Regular, Menlo, Monaco, "Roboto Mono", "Courier New", monospace;
}
body, html, #root {
  height: 100%;
}
.game-root {
  display:flex;
  flex-direction:column;
  min-height:100vh;
  color:var(--accent);
  padding:12px;
  box-sizing:border-box;
}
.topbar {
  display:flex;
  align-items:center;
  justify-content:space-between;
  gap:12px;
  margin-bottom:12px;
}
.title {
  font-size:18px;
  font-weight:700;
  color:var(--accent);
  text-shadow:0 1px 0 #000;
}
.controls {
  display:flex;
  gap:8px;
  align-items:center;
}
.btn {
  background: linear-gradient(180deg, rgba(255,255,255,0.03), rgba(0,0,0,0.2));
  border:1px solid rgba(255,255,255,0.04);
  padding:8px 10px;
  color:var(--accent);
  border-radius:8px;
  cursor:pointer;
  font-size:12px;
}
.btn:active {
  transform:translateY(1px);
}
.layout {
  display:flex;
  gap:12px;
  align-items:flex-start;
}
.viewport {
  background: linear-gradient(180deg, rgba(0,0,0,0.6), rgba(0,0,0,0.9));
  border-radius:12px;
  overflow:hidden;
  width:100vh;
  height:100%;
  box-shadow: 0 8px 40px rgba(0,0,0,0.6);
}
.canvaswrap {
  width:100%;
  height:100%;
  display:flex;
  align-items:center;
  justify-content:center;
}
.sidebar {
  display:flex;
  flex-direction:column;
  gap:12px;
  width:320px;
}
.panel {
  background: linear-gradient(180deg, rgba(255,255,255,0.02), rgba(0,0,0,0.2));
  border-radius:12px;
  padding:12px;
  border:1px solid rgba(255,255,255,0.03);
}
.panel.small {
  padding:10px;
}
.section {
  margin-bottom:10px;
}
.label {
  font-size:12px;
  color:var(--muted);
  margin-bottom:6px;
}
.stat {
  font-size:13px;
  margin-bottom:4px;
}
.inv {
  display:flex;
  gap:8px;
  margin-bottom:8px;
}
.invitem {
  flex:1;
  background:var(--glass);
  border-radius:8px;
  padding:8px;
  display:flex;
  align-items:center;
  justify-content:space-between;
  font-size:12px;
}
.invbuttons {
  display:flex;
  gap:8px;
}
.mini-map {
  width:100%;
  height:96px;
  border-radius:6px;
  overflow:hidden;
}
.msgbox {
  min-height:48px;
  max-height:96px;
  display:flex;
  flex-direction:column;
  gap:4px;
}
.msg {
  font-size:12px;
  color:var(--accent);
  background:linear-gradient(180deg, rgba(255,255,255,0.02), rgba(0,0,0,0.16));
  padding:6px 8px;
  border-radius:6px;
}
.enemylist {
  display:flex;
  flex-direction:column;
  gap:6px;
}
.enemy {
  display:flex;
  gap:8px;
  align-items:center;
  font-size:13px;
}
.dot {
  width:12px;
  height:12px;
  border-radius:50%;
  border:1px solid rgba(0,0,0,0.3);
}
.ename {
  color:#fff;
}
`;

// append style if not present
if (!document.getElementById("game-style")) {
  const style = document.createElement("style");
  style.id = "game-style";
  style.innerHTML = css;
  document.head.appendChild(style);
}
