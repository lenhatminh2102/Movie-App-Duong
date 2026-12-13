import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { createButton } from '@gluestack-ui/button';
import { createPressable } from '@gluestack-ui/pressable';
import { UIIcon } from '@gluestack-ui/icon/lib/index.web.jsx';
import {
  ArrowLeft, Bookmark, Check, ChevronDown, ChevronLeft, ChevronRight, Clapperboard,
  Clock3, Download, Ellipsis, Flame, House, Lock, LockOpen, Mic, Play, Radio, Save, Search, Square, Ticket, Volume2, X
} from 'lucide-react';

// Existing WebView navigation uses native click and submit events. Map Gluestack's
// roots to HTML buttons so those events and the browser's focus behavior are kept.
const HtmlControl = React.forwardRef(({ children, disabled, 'data-ui': kind }, ref) => (
  <button ref={ref} disabled={disabled} data-ui={kind}>{children}</button>
));
const Button = createButton({ Root: HtmlControl, Text: 'span', Group: 'div', Spinner: 'span', Icon: UIIcon });
const Pressable = createPressable({ Root: HtmlControl });

function controlTags(Component, kind) {
  const parts = renderToStaticMarkup(<Component data-ui={kind}>VIETSTREAM_SLOT</Component>).split('VIETSTREAM_SLOT');
  if (parts.length !== 2 || !parts[0].startsWith('<button')) throw Error(`Invalid Gluestack ${kind} root`);
  return [parts[0].slice(0, -1), parts[1]];
}

export function compileControls(source) {
  const [buttonStart, buttonEnd] = controlTags(Button, 'button');
  const [pressableStart, pressableEnd] = controlTags(Pressable, 'pressable');
  return source.replace(/<ui-button(?=[\s>])/g, buttonStart).replaceAll('</ui-button>', buttonEnd)
    .replace(/<ui-pressable(?=[\s>])/g, pressableStart).replaceAll('</ui-pressable>', pressableEnd);
}

export function iconSprite() {
  const icons = {
    play: Play, home: House, new: Flame, series: Clapperboard, search: Search,
    bookmark: Bookmark, check: Check, back: ArrowLeft, next: ChevronRight, prev: ChevronLeft,
    down: ChevronDown, install: Download, lock: Lock, unlock: LockOpen, audio: Volume2, source: Radio, clear: X,
    mic: Mic, stop: Square, more: Ellipsis, history: Clock3, ticket: Ticket, backup: Save
  };
  const symbols = Object.entries(icons).map(([name, Icon]) => {
    const svg = renderToStaticMarkup(<UIIcon as={Icon} size={24} />);
    const inner = svg.match(/^<svg[^>]*>([\s\S]*)<\/svg>$/)?.[1];
    if (!inner) throw Error(`No SVG output for ${name}`);
    return `<symbol id="icon-${name}" viewBox="0 0 24 24">${inner}</symbol>`;
  });
  return `<svg xmlns="http://www.w3.org/2000/svg" class="icon-definitions" aria-hidden="true">${symbols.join('')}</svg>`;
}

export function brandIcon({ maskable = false } = {}) {
  return renderToStaticMarkup(
    <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64">
      <defs><linearGradient id="cpmv" x2="1" y2="1">
        <stop stopColor="#4e276c" /><stop offset="1" stopColor="#1c1029" />
      </linearGradient></defs>
      <rect width="64" height="64" rx={maskable ? 0 : 16} fill="url(#cpmv)" />
      <path d="M43 20 C33 11 17 18 17 32 C17 46 33 53 43 44" fill="none" stroke="#d8bdff" strokeWidth="5" strokeLinecap="round" />
      <path d="M33 23 L48 32 L33 41 Z" fill="#fcf5ff" stroke="#fcf5ff" strokeWidth="1.75" strokeLinejoin="round" />
    </svg>
  );
}
