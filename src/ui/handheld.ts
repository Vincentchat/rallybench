/** The page for phones and tablets: says where the game can be played, and takes the address over to the PC. It stands alone: nothing of the game is loaded. */
import './menus/face.css';
import './handheld.css';
import { h } from './dom';

const img = new Image(); img.alt = ''; img.className = 'photo'; img.onload = () => img.classList.add('on'); img.src = 'assets/ui/still.avif';
const title = h('div', 'title', h('span', '', 'Open'), h('span', '', 'Rally'));
const address = location.origin + location.pathname, share = h('button', 'share', 'share' in navigator ? 'Send the link to your PC' : 'Copy link'); share.type = 'button'; let back = 0;
const say = (t: string) => { const old = share.textContent; clearTimeout(back); share.textContent = t; back = window.setTimeout(() => { share.textContent = old; }, 2000); };
const copy = () => { const ok = () => say('Copied'), byHand = () => { const f = h('input'); f.value = address; f.readOnly = true; share.after(f); f.focus(); f.select(); let done = false; try { done = document.execCommand('copy'); } catch { /* not allowed */ } if (done) { f.remove(); ok(); } }; if (navigator.clipboard) navigator.clipboard.writeText(address).then(ok, byHand); else byHand(); };
share.addEventListener('click', () => { if (back) return; if ('share' in navigator) navigator.share({ title: document.title, url: address }).catch(e => { if (e?.name !== 'AbortError') copy(); }); else copy(); });
document.getElementById('view')?.remove(); document.documentElement.classList.add('handheld');
document.body.append(h('main', '', img, title, h('div', 'words', h('h1', '', 'This is only playable on\u00a0PC'), h('p', '', 'It needs a keyboard, a gamepad or a steering wheel.'), share)));
document.fonts.ready.then(() => { (window as any).__ready = true; });
