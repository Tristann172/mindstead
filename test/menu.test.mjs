import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  MENU_MAPS, MENU_MODES, MENU_TABS, TUTORIAL_MODE, availableModes, launchUrl, parseLaunch, menuUrl, menuMode,
} from '../shared/menu.mjs';

test('menu: có Chơi, Hướng dẫn, Skin và Nhiệm vụ (hai mục sau đánh dấu sắp có)', () => {
  const ids = MENU_TABS.map(t => t.id);
  assert.deepEqual(ids, ['play', 'tutorial', 'skins', 'pass']);
  assert.equal(MENU_TABS.find(t => t.id === 'skins').soon, true);
  assert.equal(MENU_TABS.find(t => t.id === 'pass').soon, true);
  assert.equal(MENU_TABS.find(t => t.id === 'play').soon, false);
});

test('menu: bản đồ của mọi chế độ đều có thật', () => {
  const mapIds = new Set(MENU_MAPS.map(m => m.id));
  for (const m of [...MENU_MODES, TUTORIAL_MODE]) for (const id of m.maps) assert.ok(mapIds.has(id), `${m.id}: ${id}`);
});

test('menu: địa chỉ mở từng lựa chọn, và đọc lại đúng lựa chọn đó', () => {
  assert.equal(launchUrl({ mode: 'village', map: 'valley' }), '?play=village&map=valley');
  assert.deepEqual(parseLaunch('?play=village&map=valley'), { mode: 'village', map: 'valley' });
  assert.deepEqual(parseLaunch(launchUrl({ mode: 'tutorial', map: 'lake' })), { mode: 'tutorial', map: 'lake' });
  // Bản đồ lạ thì về bản đồ đầu tiên của chế độ.
  assert.equal(launchUrl({ mode: 'village', map: 'mars' }), '?play=village&map=lake');
  assert.deepEqual(parseLaunch('?play=village&map=mars'), { mode: 'village', map: 'lake' });
  // Chế độ ở trang khác: chuyển trang.
  assert.equal(launchUrl({ mode: 'duel' }), '/duel.html');
  assert.equal(launchUrl({ mode: 'arena' }), '/arena.html');
  assert.equal(availableModes(false).find(m => m.id === 'arena').disabled, true);
  assert.equal(launchUrl({ mode: 'nope' }), null);
  // Không có tham số (hoặc chế độ ở trang khác) thì hiện menu.
  assert.equal(parseLaunch(''), null);
  assert.equal(parseLaunch('?play=duel'), null);
});

test('menu: giữ cách kết nối (chơi đơn / máy chủ khác) khi đổi chế độ và khi về menu', () => {
  assert.equal(launchUrl({ mode: 'tutorial', map: 'valley' }, '?offline&play=village&map=lake'), '?offline=&play=tutorial&map=valley');
  assert.equal(menuUrl('?offline&play=village&map=lake'), '?offline=');
  assert.equal(menuUrl('?play=village&map=lake'), './');
});

test('menu: chế độ cần máy chủ bị khoá khi chơi đơn', () => {
  const offline = availableModes(false);
  assert.equal(offline.find(m => m.id === 'duel').disabled, true);
  assert.equal(offline.find(m => m.id === 'village').disabled, false);
  assert.ok(availableModes(true).every(m => !m.disabled));
  assert.equal(menuMode('tutorial'), TUTORIAL_MODE);
});
