// Renders build/icon.svg to build/icon.png (1024x1024). Run: electron scripts/render-icon.mjs
import { app, BrowserWindow } from 'electron';
import fs from 'node:fs';
import { setTimeout as sleep } from 'node:timers/promises';

const here = new URL('../build/', import.meta.url);
app.disableHardwareAcceleration();
await app.whenReady();
const svg = fs.readFileSync(new URL('icon.svg', here), 'utf8');
const win = new BrowserWindow({ show: false, width: 1024, height: 1024, useContentSize: true, transparent: true, frame: false, webPreferences: { offscreen: true } });
await win.loadURL('data:text/html,' + encodeURIComponent('<style>html,body{margin:0;background:transparent}svg{display:block}</style>' + svg));
await sleep(500);
const img = await win.webContents.capturePage();
fs.writeFileSync(new URL('icon.png', here), img.resize({ width: 1024, height: 1024 }).toPNG());
app.quit();
