import {
  BIOMES, VALLEY_BIOMES, getBiomeAt, ACTION_LABELS, hazardsAt, ROCKSLIDE_BLOCK, FEEDBACK_WEIGHT,
  gameClock, describeState, rollingAverageReward, hazardRadius, currentQRow, currentStateKey,
  ambientTemp, houseLevel, capacityOf, HOUSE_LEVELS, N_FEATURES, isPolluted, NODES,
  leaderboard, sellPrice, buyPrice, STOCK_KEYS, STOCK_NAMES, MARKET_CAP, CENTER_SEATS,
  POTION, SEAT_RENT, HOUSE_TAX, SECOND_HOUSE, SECOND_HOUSE_LEVELS, SECOND_HOUSE_MAX, house2Level, REBIRTH, rebirthBoard, MARKET_DECAY, RANK_RULES, centerOpen, seatRent, noticeBoardAt,
  rockslideSite, forecastText, forecastIn, wolvesOut, CRAFT_COSTS, cheapestFreePlot, TORCH, DAY_SECONDS,
  SKILL_INFO, isNewcomer, SPOIL_RATES, ECONOMY, skillsOn, formatCoins, coinsOf,
  MASTERY, masteryRank, PERKS, RECIPES, canCraft, SKILL_KEYS,
  DISASTER_DEFS, isDisasterActive, canRunClinic, tripRationsCap, TRIP_RATIONS, plotsAt, CLINIC_RULES,
  firesAt, daylightAt, VALLEY_PONDS,
} from '../shared/sim.mjs';
import { drawMap, mapToWorld, MAP_LEGEND } from './minimap.mjs';
import { SPEED_STEPS, FEEDBACK_DELTA } from '../shared/commands.mjs';
import { createWorld } from './world.mjs';
import { createVillageAudio } from './village-audio.mjs';
import { createTutorialUi } from './tutorial-ui.mjs';
import { createSession, isOfflineMode } from './session.mjs';
import { setAuthMap, ensureLoggedIn, chooseEntrySetup, currentUser, logout, buildSkillPicker, PLAYER_SKILLS } from './auth.mjs';
import { MENU_MAPS, MENU_TABS, TUTORIAL_MODE, availableModes, launchUrl, parseLaunch, menuUrl } from '../shared/menu.mjs';
import { normalizeTutorialProgress, tutorialChapters, tutorialOpenChapter, tutorialReset, tutorialShow } from '../shared/tutorial.mjs';

const $ = selector => document.querySelector(selector);
const keys = new Set();
const touches = new Set();
let DEFAULT_HINT = 'WASD di chuyển camera · Trỏ chuột vào nhân vật để xem tên · Bấm vào nhân vật của bạn để theo dõi · Kéo chuột xoay · Lăn chuột zoom';

const loadingEl = $('#loading');
const netPillEl = $('#net-pill');
const online = !isOfflineMode();

let state = null;
let selectedNpcId = null;
let lockedNpcId = null;
let firstPersonActive = false;
let sessionRef = null; // set once the session exists (world callbacks may fire before)
let uiReady = false; // the HUD is built (hover events can come while the page is still loading)
let tutorialUi = null;

/** Players can only follow their own character; the admin (and offline play) can watch anyone. */
const canWatch = id => Boolean(sessionRef) && (sessionRef.isAdmin || (sessionRef.myAgentId != null && id === sessionRef.myAgentId));

const TUTORIAL_STORAGE_KEY = 'mindstead.tutorial';
const TUTORIAL_UI_KEY = 'mindstead.tutorial.ui';
const MAP_BY_ID = new Map(MENU_MAPS.map(m => [m.id, m]));

function loadTutorialProgress() {
  try {
    const raw = localStorage.getItem(TUTORIAL_STORAGE_KEY);
    return normalizeTutorialProgress(raw ? JSON.parse(raw) : null);
  } catch {
    return normalizeTutorialProgress(null);
  }
}

function saveTutorialProgress(progress, uiState = null) {
  try {
    localStorage.setItem(TUTORIAL_STORAGE_KEY, JSON.stringify(progress));
    if (uiState) localStorage.setItem(TUTORIAL_UI_KEY, JSON.stringify(uiState));
  } catch {
    /* ignore storage errors */
  }
}

function goToMenu(tab = '') {
  sessionRef?.save?.(true);
  const base = menuUrl(location.search);
  const target = location.protocol === 'file:' && base === './' ? location.pathname : base;
  location.href = tab ? `${target}#tab=${encodeURIComponent(tab)}` : target;
}

function navigateLaunch(opts) {
  const url = launchUrl(opts, location.search);
  if (url) location.href = url;
}

async function fetchMenuSummary() {
  if (!online) return null;
  try {
    const res = await fetch('/api/menu', { credentials: 'same-origin' });
    if (!res.ok) return null;
    return await res.json();
  } catch {
    return null;
  }
}

function openMainMenu({ user }) {
  const overlay = $('#main-menu');
  const userPillEl = $('#menu-user-pill');
  const logoutBtn = $('#menu-logout');
  const tabsEl = $('#menu-tabs');
  const bodyEl = $('#menu-body');

  if (online && user) {
    userPillEl.textContent = `${user.name}${user.admin ? ' · Admin' : ''}`;
    userPillEl.classList.add('online');
    logoutBtn.hidden = false;
    logoutBtn.onclick = () => logout();
  } else {
    userPillEl.textContent = '💻 Chơi đơn (ngoại tuyến)';
    userPillEl.classList.remove('online');
    logoutBtn.hidden = true;
  }

  const hashTab = new URLSearchParams(location.hash.replace(/^#/, '')).get('tab');
  let activeTab = MENU_TABS.some(t => t.id === hashTab) ? hashTab : 'play';
  const modes = availableModes(online);
  let selectedModeId = modes.find(m => !m.disabled)?.id || 'village';
  let selectedPlayMap = MENU_MAPS[0]?.id || 'lake';
  let selectedTutMap = TUTORIAL_MODE.maps[0] || 'lake';
  let summary = null;
  const tutProgress = loadTutorialProgress();

  const renderTabs = () => {
    const chs = tutorialChapters(tutProgress, true);
    const done = chs.reduce((a, c) => a + c.done, 0);
    const total = chs.reduce((a, c) => a + c.total, 0);
    tabsEl.replaceChildren(
      ...MENU_TABS.map(tab => {
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'menu-tab';
        btn.setAttribute('role', 'tab');
        btn.setAttribute('aria-selected', String(tab.id === activeTab));
        btn.dataset.menuTab = tab.id;
        btn.textContent = `${tab.icon} ${tab.name}`;
        if (tab.soon) {
          const badge = document.createElement('span');
          badge.className = 'menu-tab-badge soon';
          badge.textContent = 'Sắp có';
          btn.append(badge);
        } else if (tab.id === 'tutorial') {
          const badge = document.createElement('span');
          badge.className = `menu-tab-badge ${tutProgress.finished ? 'done' : done === 0 ? 'new' : ''}`;
          badge.textContent = tutProgress.finished ? '✓ Xong' : done === 0 ? 'Nên thử' : `${done}/${total}`;
          btn.append(badge);
        }
        btn.addEventListener('click', () => {
          activeTab = tab.id;
          renderMenu();
        });
        return btn;
      })
    );
  };

  const makeMapCards = (mapIds, currentMapId, { onSelect, onLaunch, showLive = false }) => {
    const grid = document.createElement('div');
    grid.className = 'menu-map-grid';
    for (const id of mapIds) {
      const m = MAP_BY_ID.get(id);
      if (!m) continue;
      const live = showLive ? summary?.maps?.[id] : null;
      const selected = id === currentMapId;
      const card = document.createElement('button');
      card.type = 'button';
      card.className = 'menu-map-card';
      card.dataset.mapId = id;
      card.setAttribute('aria-pressed', String(selected));

      const thumb = document.createElement('div');
      thumb.className = 'menu-map-thumb';
      const img = document.createElement('img');
      img.src = m.preview;
      img.alt = m.name;
      thumb.append(img);

      const pill = document.createElement('span');
      pill.className = 'menu-map-pill';
      if (live) pill.textContent = `● ${live.players} người online · Ngày ${live.day}`;
      else pill.textContent = showLive ? (online ? 'Đang tải…' : 'Chơi đơn') : '🌿 Làng tập sự';
      thumb.append(pill);

      if (selected) {
        const chk = document.createElement('span');
        chk.className = 'menu-map-check';
        chk.textContent = '✓ Đang chọn';
        thumb.append(chk);
      }

      const info = document.createElement('div');
      info.className = 'menu-map-info';
      const nameEl = document.createElement('div');
      nameEl.className = 'menu-map-name';
      nameEl.textContent = m.name;
      const blurbEl = document.createElement('p');
      blurbEl.className = 'menu-map-blurb';
      blurbEl.textContent = m.blurb;
      info.append(nameEl, blurbEl);

      if (showLive) {
        const agentEl = document.createElement('div');
        agentEl.className = 'menu-map-agent';
        if (!online) {
          agentEl.classList.add('muted');
          agentEl.textContent = '💾 Tự động lưu trên trình duyệt này';
        } else if (summary?.user?.admin || user?.admin) {
          agentEl.textContent = '👑 Tài khoản quản trị viên';
        } else if (live?.hasAgent) {
          if (live.alive) {
            const skillPart = [live.skillIcon, live.skillName].filter(Boolean).join(' ');
            const rankPart = [live.rankIcon, live.rankName].filter(Boolean).join(' ');
            agentEl.textContent = `★ Nhân vật của bạn: ${skillPart || 'Dân làng'}${rankPart ? ` · ${rankPart}` : ''}`;
          } else {
            agentEl.classList.add('dead');
            agentEl.textContent = '☠ Nhân vật của bạn đã mất · Vào để sống lại';
          }
        } else if (live) {
          agentEl.classList.add('muted');
          agentEl.textContent = '✨ Chưa có nhân vật ở bản đồ này';
        } else {
          agentEl.classList.add('muted');
          agentEl.textContent = 'Đang lấy thông tin bản đồ…';
        }
        info.append(agentEl);
      }

      card.append(thumb, info);
      card.addEventListener('click', () => onSelect(id));
      if (onLaunch) card.addEventListener('dblclick', () => onLaunch(id));
      grid.append(card);
    }
    return grid;
  };

  const renderPlayTab = () => {
    const nodes = [];
    if (!tutProgress.finished) {
      const banner = document.createElement('div');
      banner.className = 'menu-newbie';
      const p = document.createElement('p');
      p.innerHTML = '🌱 <strong>Người mới tới Mindstead?</strong> Hãy thử <strong>Làng tập sự riêng</strong> (khoảng 5 phút, trời yên, không sói) để quen cách nhìn làng và dạy nhân vật trước khi vào làng thật.';
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.id = 'menu-try-tut';
      btn.textContent = '❓ Vào Hướng dẫn →';
      btn.addEventListener('click', () => {
        activeTab = 'tutorial';
        renderMenu();
      });
      banner.append(p, btn);
      nodes.push(banner);
    }

    const grid = document.createElement('div');
    grid.className = 'menu-play-grid';

    // Left: Mode selector
    const leftCol = document.createElement('div');
    const leftLabel = document.createElement('p');
    leftLabel.className = 'menu-sec-label';
    leftLabel.textContent = 'Chọn chế độ chơi';
    const modeList = document.createElement('div');
    modeList.className = 'menu-mode-list';
    for (const m of modes) {
      const card = document.createElement('button');
      card.type = 'button';
      card.className = 'menu-mode-card';
      card.dataset.modeId = m.id;
      card.disabled = Boolean(m.disabled);
      card.setAttribute('aria-pressed', String(m.id === selectedModeId));

      const top = document.createElement('div');
      top.className = 'menu-mode-top';
      const title = document.createElement('span');
      title.className = 'menu-mode-title';
      title.textContent = `${m.icon} ${m.name}`;

      const tag = document.createElement('span');
      tag.className = 'menu-mode-tag';
      if (m.disabled) {
        tag.classList.add('locked');
        tag.textContent = '🔒 Cần máy chủ';
      } else if (m.id === 'duel' && summary?.duel) {
        if (summary.duel.live > 0) {
          tag.classList.add('live');
          tag.textContent = `● ${summary.duel.live} trận đang đấu`;
        } else {
          tag.textContent = 'Thi đấu 1v1';
        }
      } else if (m.id === 'arena' && summary?.arena) {
        if (summary.arena.live > 0) {
          tag.classList.add('live');
          tag.textContent = `● ${summary.arena.live} trận đang đấu`;
        } else {
          tag.textContent = 'Đánh tay đôi 1v1';
        }
      } else if (m.id === 'village' && summary?.maps) {
        const totalOnline = Object.values(summary.maps).reduce((acc, item) => acc + (item.players || 0), 0);
        tag.classList.add('live');
        tag.textContent = `● ${totalOnline} online`;
      } else {
        tag.textContent = m.shared ? (online ? 'Thế giới chung' : 'Chơi đơn') : 'Thế giới riêng';
      }
      top.append(title, tag);

      const blurb = document.createElement('p');
      blurb.className = 'menu-mode-blurb';
      blurb.textContent = m.blurb;

      card.append(top, blurb);
      card.addEventListener('click', () => {
        if (m.disabled) return;
        selectedModeId = m.id;
        renderMenu();
      });
      modeList.append(card);
    }
    leftCol.append(leftLabel, modeList);

    // Right: Selected mode details + map picker + launch button
    const curMode = modes.find(m => m.id === selectedModeId) || modes[0];
    const rightCol = document.createElement('div');
    rightCol.className = 'menu-detail-box';

    const head = document.createElement('div');
    head.className = 'menu-detail-head';
    const h2 = document.createElement('h2');
    h2.textContent = `${curMode.icon} ${curMode.name}`;
    head.append(h2);
    const desc = document.createElement('p');
    desc.className = 'menu-detail-desc';
    desc.textContent = curMode.blurb;
    rightCol.append(head, desc);

    if (curMode.maps.length > 0) {
      if (!curMode.maps.includes(selectedPlayMap)) selectedPlayMap = curMode.maps[0];
      const mapLabel = document.createElement('p');
      mapLabel.className = 'menu-sec-label';
      mapLabel.style.marginBottom = '0';
      mapLabel.textContent = 'Chọn bản đồ';
      rightCol.append(
        mapLabel,
        makeMapCards(curMode.maps, selectedPlayMap, {
          showLive: true,
          onSelect: id => {
            selectedPlayMap = id;
            renderMenu();
          },
          onLaunch: id => navigateLaunch({ mode: curMode.id, map: id }),
        })
      );
    } else {
      const feats = document.createElement('div');
      feats.className = 'menu-feature-list';
      const items = curMode.id === 'duel'
        ? [
            ['⏱ Nhịp trận 20 phút', 'Hai làng thi đấu trực tiếp trên bản đồ Thung Lũng Đôi.'],
            ['🏆 Có xếp hạng', summary?.duel ? `Hiện có ${summary.duel.live} trận đang diễn ra.` : 'Ghép trận nhanh với người chơi hoặc AI.'],
            ['🧠 Não quản lý riêng', 'Huấn luyện và đồng bộ kinh nghiệm từ Làng thường sang đấu trường.'],
          ]
        : curMode.id === 'arena'
          ? [
              ['🥊 4 lối đánh khắc chế', 'Đấm bốc, Vật, Kiếm và Cung — mỗi lối có bộ đòn, né và đỡ riêng.'],
              ['✨ Tranh 7 Cổ vật', 'Giữ đủ 7 cổ vật liên tục 15 giây (Lôi Đài Gió: 10 giây) để thắng ngay.'],
              ['⚡ Nhịp nhanh 2–3 phút', summary?.arena ? `Hiện có ${summary.arena.live} trận đang diễn ra. Đấu với máy hoặc bạn bè.` : 'Hai sân đấu: Sân Đình có cột đá và Lôi Đài Gió tốc độ cao.'],
            ]
          : [
              ['🌲 Khám phá tự do', 'Không gian rừng ánh sáng tách biệt để dạo chơi và thư giãn.'],
              ['✨ Không cần máy chủ', 'Hoạt động mượt cả khi chơi trực tuyến lẫn bản chơi đơn.'],
            ];
      for (const [k, v] of items) {
        const box = document.createElement('div');
        box.className = 'menu-feature-item';
        const st = document.createElement('strong');
        st.textContent = k;
        box.append(st, v);
        feats.append(box);
      }
      rightCol.append(feats);
    }

    const launchBar = document.createElement('div');
    launchBar.className = 'menu-launch-bar';
    const meta = document.createElement('div');
    meta.className = 'menu-launch-meta';
    const mapName = curMode.maps.length ? MAP_BY_ID.get(selectedPlayMap)?.name : '';
    const strongMode = document.createElement('strong');
    strongMode.textContent = curMode.name;
    meta.append('Đang chọn: ', strongMode, mapName ? ` · ${mapName}` : '');

    const actions = document.createElement('div');
    actions.className = 'menu-launch-actions';
    const playBtn = document.createElement('button');
    playBtn.type = 'button';
    playBtn.id = 'menu-launch-btn';
    playBtn.className = 'menu-primary-btn';
    playBtn.disabled = Boolean(curMode.disabled);
    playBtn.textContent = curMode.maps.length ? `▶ Vào ${mapName || curMode.name}` : `▶ Vào ${curMode.name}`;
    playBtn.addEventListener('click', () => navigateLaunch({ mode: curMode.id, map: selectedPlayMap }));
    actions.append(playBtn);
    launchBar.append(meta, actions);
    rightCol.append(launchBar);

    grid.append(leftCol, rightCol);
    nodes.push(grid);
    bodyEl.replaceChildren(...nodes);
  };

  const renderTutorialTab = () => {
    const chs = tutorialChapters(tutProgress, true);
    const done = chs.reduce((a, c) => a + c.done, 0);
    const total = chs.reduce((a, c) => a + c.total, 0);
    const pct = total ? Math.round((done / total) * 100) : 0;

    const hero = document.createElement('div');
    hero.className = 'menu-tut-hero';
    const h2 = document.createElement('h2');
    h2.textContent = `${TUTORIAL_MODE.icon} ${TUTORIAL_MODE.name} · Làng tập sự riêng`;
    const p = document.createElement('p');
    p.textContent = TUTORIAL_MODE.blurb;
    const pills = document.createElement('div');
    pills.className = 'menu-tut-pills';
    for (const label of ['🌿 Trời yên, không thiên tai thật', '🐺 Sói không săn người', '💾 Lưu tiến độ riêng theo bản đồ']) {
      const sp = document.createElement('span');
      sp.className = 'pill';
      sp.textContent = label;
      pills.append(sp);
    }
    hero.append(h2, p, pills);

    const mapWrap = document.createElement('div');
    mapWrap.className = 'menu-tut-maps';
    const mapLabel = document.createElement('p');
    mapLabel.className = 'menu-sec-label';
    mapLabel.textContent = 'Chọn bản đồ cho làng tập sự';
    mapWrap.append(
      mapLabel,
      makeMapCards(TUTORIAL_MODE.maps, selectedTutMap, {
        showLive: false,
        onSelect: id => {
          selectedTutMap = id;
          renderMenu();
        },
        onLaunch: id => {
          if (!tutProgress.finished) {
            tutorialShow(tutProgress);
            saveTutorialProgress(tutProgress);
          }
          navigateLaunch({ mode: 'tutorial', map: id });
        },
      })
    );

    const progBox = document.createElement('div');
    progBox.className = 'menu-tut-progress';
    const progHead = document.createElement('div');
    progHead.className = 'tut-menu-sub';
    progHead.innerHTML = `<span>6 phần hướng dẫn (bấm vào một phần để vào thẳng phần đó)</span><strong>${done}/${total} bước (${pct}%)</strong>`;
    const track = document.createElement('div');
    track.className = 'tut-progress-track';
    const fill = document.createElement('div');
    fill.className = 'tut-progress-fill';
    fill.style.width = `${pct}%`;
    track.append(fill);

    const chGrid = document.createElement('div');
    chGrid.className = 'menu-tut-ch-grid';
    for (const ch of chs) {
      const chBtn = document.createElement('button');
      chBtn.type = 'button';
      chBtn.className = `menu-tut-ch${ch.complete ? ' done' : ''}`;
      const nm = document.createElement('span');
      nm.textContent = `${ch.icon} ${ch.title}`;
      const st = document.createElement('span');
      st.className = 'menu-tut-ch-stat';
      st.textContent = ch.complete ? '✓ Xong' : `${ch.done}/${ch.total}`;
      chBtn.append(nm, st);
      chBtn.addEventListener('click', () => {
        tutorialOpenChapter(tutProgress, ch.id, true);
        saveTutorialProgress(tutProgress);
        navigateLaunch({ mode: 'tutorial', map: selectedTutMap });
      });
      chGrid.append(chBtn);
    }
    progBox.append(progHead, track, chGrid);

    const launchBar = document.createElement('div');
    launchBar.className = 'menu-launch-bar';
    const meta = document.createElement('div');
    meta.className = 'menu-launch-meta';
    const strongMap = document.createElement('strong');
    strongMap.textContent = MAP_BY_ID.get(selectedTutMap)?.name || selectedTutMap;
    meta.append('Làng tập sự: ', strongMap);

    const actions = document.createElement('div');
    actions.className = 'menu-launch-actions';
    if (done > 0 || tutProgress.finished) {
      const resetBtn = document.createElement('button');
      resetBtn.type = 'button';
      resetBtn.textContent = '↺ Học lại từ đầu';
      resetBtn.addEventListener('click', () => {
        tutorialReset(tutProgress);
        saveTutorialProgress(tutProgress, { congratsShown: false });
        navigateLaunch({ mode: 'tutorial', map: selectedTutMap });
      });
      actions.append(resetBtn);
    }
    const startBtn = document.createElement('button');
    startBtn.type = 'button';
    startBtn.id = 'menu-tut-start';
    startBtn.className = 'menu-primary-btn';
    startBtn.textContent = tutProgress.finished
      ? '↺ Vào lại làng tập sự'
      : done > 0
        ? `▶ Tiếp tục hướng dẫn (${done}/${total})`
        : '❓ Bắt đầu hướng dẫn →';
    startBtn.addEventListener('click', () => {
      if (!tutProgress.finished) {
        tutorialShow(tutProgress);
        saveTutorialProgress(tutProgress);
      }
      navigateLaunch({ mode: 'tutorial', map: selectedTutMap });
    });
    actions.append(startBtn);
    launchBar.append(meta, actions);

    bodyEl.replaceChildren(hero, mapWrap, progBox, launchBar);
  };

  const renderSoonTab = tab => {
    const box = document.createElement('div');
    box.className = 'menu-soon-box';
    const icon = document.createElement('div');
    icon.className = 'menu-soon-icon';
    icon.textContent = tab.icon;
    const pill = document.createElement('span');
    pill.className = 'menu-soon-pill';
    pill.textContent = '🚧 Sắp có';
    const h2 = document.createElement('h2');
    h2.textContent = tab.name;
    const p = document.createElement('p');
    p.textContent = tab.blurb;

    const previews = tab.id === 'skins'
      ? [
          ['🧥 Trang phục theo nghề', 'Áo choàng thợ rèn, nón lá hái lượm, áo thầy thuốc nổi bật giữa làng.'],
          ['🎨 Bảng màu & Phụ kiện', 'Đổi màu khăn, túi hành trang và kiểu đèn lồng mang ban đêm.'],
          ['✨ Hiệu ứng dấu ấn', 'Hiệu ứng lấp lánh nhẹ khi nhân vật lên bậc nghề hoặc xây xong nhà.'],
        ]
      : [
          ['📅 Nhiệm vụ hằng ngày', 'Mục tiêu ngắn gọn như dạy nhân vật, mở rộng nhà hoặc vượt qua bão.'],
          ['🎁 Mốc thưởng theo mùa', 'Tích điểm mở khóa trang phục, danh hiệu và vật phẩm trang trí.'],
          ['🏅 Huy hiệu thành tựu', 'Ghi dấu những cột mốc sống sót và bậc nghề cao nhất của bạn.'],
        ];
    const grid = document.createElement('div');
    grid.className = 'menu-soon-grid';
    for (const [k, v] of previews) {
      const item = document.createElement('div');
      item.className = 'menu-feature-item';
      const st = document.createElement('strong');
      st.textContent = k;
      item.append(st, v);
      grid.append(item);
    }

    box.append(icon, pill, h2, p, grid);
    bodyEl.replaceChildren(box);
  };

  const renderMenu = () => {
    renderTabs();
    const tab = MENU_TABS.find(t => t.id === activeTab) || MENU_TABS[0];
    if (tab.id === 'play') renderPlayTab();
    else if (tab.id === 'tutorial') renderTutorialTab();
    else renderSoonTab(tab);
  };

  overlay.hidden = false;
  renderMenu();
  if (online) {
    fetchMenuSummary().then(data => {
      if (!data) return;
      summary = data;
      renderMenu();
    });
  }

  return new Promise(() => {});
}

// Startup flow: login (online) -> Main Menu (when no ?play=...) -> launch selected village or tutorial village.
const launch = parseLaunch(location.search);
let loggedUser = null;
if (online) {
  if (launch?.mode === 'village') setAuthMap(launch.map);
  loadingEl.textContent = 'Đang kiểm tra đăng nhập…';
  loggedUser = await ensureLoggedIn({ onShow: () => { loadingEl.hidden = true; } });
}
if (!launch) {
  loadingEl.hidden = true;
  await openMainMenu({ user: loggedUser });
}

const playMode = launch.mode;
const mapId = launch.map;
const isTutorialLaunch = playMode === 'tutorial';

// Start loading the 3D scene right away (it loads behind the entry modal if shown).
let worldReady = false;
loadingEl.hidden = false;
loadingEl.textContent = isTutorialLaunch
  ? `Đang chuẩn bị làng tập sự (${mapId === 'valley' ? 'Thung lũng ven suối' : 'Bờ Hồ Trăng Sương'})…`
  : (mapId === 'valley' ? 'Đang tải Thung lũng ven suối…' : 'Đang tải Bờ Hồ Trăng Sương…');
const menuBtnEl = $('#menu-btn');
const sysMenuEl = $('#sys-menu');
const sysStatusEl = $('#sys-status');
const fpsToggleEl = $('#fps-toggle');
function setSysMenuOpen(open) {
  if (!sysMenuEl || !menuBtnEl) return;
  const next = Boolean(open);
  sysMenuEl.hidden = !next;
  menuBtnEl.setAttribute('aria-expanded', String(next));
  menuBtnEl.setAttribute('aria-pressed', String(next));
}
menuBtnEl.onclick = event => {
  event.stopPropagation();
  const next = sysMenuEl.hidden;
  if (next && uiReady) {
    if (!drawerEl.hidden) setDrawerOpen(false);
    if (!villagePanelEl.hidden) setVillageOpen(false);
    tutorialUi?.closeMenu?.();
  }
  setSysMenuOpen(next);
};
$('#sys-close').onclick = () => setSysMenuOpen(false);
$('#switch-map').onclick = () => goToMenu();
document.addEventListener('click', event => {
  if (sysMenuEl && !sysMenuEl.hidden && !sysMenuEl.contains(event.target) && !menuBtnEl.contains(event.target)) {
    setSysMenuOpen(false);
  }
});
if (!online) for (const el of document.querySelectorAll('.duel-link')) el.hidden = true;

const worldPromise = createWorld($('#scene'), {
  mapId,
  onSelectNpc: id => {
    const npc = state && findNpc(id);
    if (!npc) return;
    if (canWatch(id)) lockCameraOnNpc(id);
    else setMessage(`Đó là ${npc.name} (${npcRole(npc)}). Bạn chỉ theo dõi được nhân vật của mình.`);
  },
  canSelect: id => canWatch(id),
  onHover: (info, x, y) => { if (uiReady) showHoverTip(info, x, y); },
  onFirstPersonChange: active => { if (uiReady) syncFirstPersonUi(active); },
  onCameraInteract: () => { if (uiReady) tutorialUi?.emit('camera:rotate'); },
}).then(w => {
  worldReady = true;
  return w;
});

// Online village: choose trade / continue before joining the shared world (skipped in tutorial village).
if (online && !isTutorialLaunch) {
  const backMenuBtn = $('#entry-back-menu');
  if (backMenuBtn) {
    backMenuBtn.hidden = false;
    backMenuBtn.onclick = () => goToMenu();
  }
  await chooseEntrySetup(loggedUser, { onShow: () => { loadingEl.hidden = true; } });
  if (backMenuBtn) backMenuBtn.hidden = true;
  if (!worldReady) {
    loadingEl.hidden = false;
    loadingEl.textContent = 'Đang vào thế giới…';
  }
}

const session = isTutorialLaunch
  ? createSession(mapId, { mode: 'tutorial', name: loggedUser?.name })
  : createSession(mapId);
sessionRef = session;
session.onStatus(status => {
  if (status.needLogin) {
    location.reload(); // shows the login screen again
    return;
  }
  const fullText = status.online
    ? `● Online · ${status.players} người${session.isAdmin ? ' · Admin' : ''}`
    : session.isTutorial
      ? '🎓 Làng tập sự · Trời yên'
      : session.mode === 'local'
        ? 'Chơi đơn'
        : status.text || 'Mất kết nối';
  const shortText = status.online
    ? `● ${status.players}${session.isAdmin ? ' · Admin' : ''}`
    : session.isTutorial
      ? '🎓 Tập sự'
      : session.mode === 'local'
        ? 'Chơi đơn'
        : 'Mất kết nối';
  netPillEl.textContent = shortText;
  netPillEl.title = fullText;
  if (sysStatusEl) sysStatusEl.textContent = fullText;
  netPillEl.classList.toggle('offline', session.mode === 'remote' && !status.online);
  netPillEl.classList.toggle('tutorial', Boolean(session.isTutorial));
  if (session.mode === 'remote' && loadingEl && !loadingEl.hidden && status.text) loadingEl.textContent = status.text;
});

await session.ready;
state = session.state;
selectedNpcId = session.myAgentId ?? state.npcs[0].id;

let last = 0;
let uiTime = 0;
let messageTime = 0;
let fpsFrames = 0;
let fpsElapsed = 0;
let currentFps = 0;
let avgFrameMs = 0;
const biomeNameById = Object.fromEntries(BIOMES.map(b => [b.id, b.shortName]));
const camBiomeNameById = mapId === 'valley'
  ? {
      lake_camp: 'Thung Lũng',
      ...Object.fromEntries(['deep_forest', 'rocky_gorge', 'reed_marsh', 'ancient_ruins']
        .map(id => [id, VALLEY_BIOMES.find(b => b.id === id)?.shortName || biomeNameById[id]])),
    }
  : biomeNameById;
function npcBiomeName(npc) {
  if (state?.mapId === 'valley') return getBiomeAt(npc.x, npc.z, state).shortName;
  return biomeNameById[npc.currentBiome] || 'Trại';
}

const uiCache = {
  day: '',
  stock: '',
  shelter: '',
  garden: '',
  hearth: '',
  incText: '',
  incActive: null,
  goal: '',
  logKey: '',
  inspTitle: '',
  inspStats: '',
  inspState: '',
  inspQKey: '',
  inspLessonsKey: '',
  speed: '',
  feedbackKey: '',
  quickFbKey: '',
  listKey: '',
};

const dayLabelEl = $('#day-label');
const fpsBadgeEl = $('#fps-badge');
const hudAlertsEl = $('#hud-alerts');
const stockEl = $('#stock');
const spoilListEl = $('#spoil-list');
const skillsToggleEl = $('#skills-toggle');
const shelterEl = $('#shelter');
const gardenEl = $('#garden');
const hearthEl = $('#hearth');
const incPillEl = $('#incident-pill');
const camPillEl = $('#cam-pill');
const viewLabelEl = $('#view-label');
const unlockCamBtn = $('#unlock-cam');
const fpvToggleEl = $('#fpv-toggle');
const fpvLabelEl = $('#fpv-label');
const fpvVignetteEl = $('#fpv-vignette');
const fpvDotEl = $('#fpv-dot');
const fpvCompassEl = $('#fpv-compass');
const fpvCompassCanvas = $('#fpv-compass-canvas');
const fpvCompassCtx = fpvCompassCanvas.getContext('2d');
const fpvCaptionEl = $('#fpv-caption');
const drawerToggleEl = $('#drawer-toggle');
const villageToggleEl = $('#village-toggle');
const villageBadgeEl = $('#village-badge');
const villagePanelEl = $('#village-panel');
const dockBarEl = $('#dock-bar');
const boardToggleEl = $('#board-toggle');
const boardPanelEl = $('#board-panel');
const boardCountEl = $('#board-count');
const boardOrdersEl = $('#board-orders');
const boardHistoryEl = $('#board-history');
const clinicToggleEl = $('#clinic-toggle');
const clinicPanelEl = $('#clinic-panel');
const clinicOpenCountEl = $('#clinic-open-count');
const clinicOpenListEl = $('#clinic-open-list');
const clinicSickCountEl = $('#clinic-sick-count');
const clinicSickListEl = $('#clinic-sick-list');
const clinicReqCountEl = $('#clinic-req-count');
const clinicReqListEl = $('#clinic-req-list');
const rankToggleEl = $('#rank-toggle');
const rankPanelEl = $('#rank-panel');
const rankListEl = $('#rank-list');
const marketListEl = $('#market-list');
const rebirthListEl = $('#rebirth-list');
let rebirthHtml = '';
const rebirthTopEl = $('#rebirth-top');
let rebirthTopHtml = '';
const tradeBestEl = $('#trade-best');
let tradeBestHtml = '';
const marketNoteEl = $('#market-note');
const drawerEl = $('#drawer');
const hintEl = $('#hint');
const goalEl = $('#goal');
const eventsEl = $('#events');
const inspTitleEl = $('#insp-title');
const inspStatsEl = $('#insp-stats');
const inspStateEl = $('#insp-state');
const inspQEl = $('#insp-q');
const inspLessonsEl = $('#insp-lessons');
const feedbackGoodEl = $('#feedback-good');
const feedbackBadEl = $('#feedback-bad');
const feedbackActionEl = $('#feedback-action');
const feedbackNoteEl = $('#feedback-note');
const feedbackWaitEl = $('#feedback-wait');
const quickFbEl = $('#quick-fb');
const quickFbWhoEl = $('#quick-fb-who');
const quickFbActEl = $('#quick-fb-act');
const quickFbGoodEl = $('#quick-fb-good');
const quickFbBadEl = $('#quick-fb-bad');
const quickFbWaitEl = $('#quick-fb-wait');
const audioToggleEl = $('#audio-toggle');
const musicToggleEl = $('#music-toggle');
const stockOwnerEl = $('#stock-owner');
const audio = createVillageAudio();

function syncAudioUi() {
  const muted = audio.isMuted();
  const musicOn = audio.isMusicEnabled();
  audioToggleEl.textContent = muted ? '🔇 Tắt tiếng' : '🔊 Âm thanh';
  audioToggleEl.setAttribute('aria-pressed', String(!muted));
  audioToggleEl.classList.toggle('muted', muted);
  audioToggleEl.title = muted ? 'Bật âm thanh (phím M)' : 'Tắt toàn bộ âm thanh (phím M)';
  const activeMusic = !muted && musicOn;
  musicToggleEl.textContent = activeMusic ? '🎵 Nhạc nền' : '🎵 Tắt nhạc';
  musicToggleEl.setAttribute('aria-pressed', String(activeMusic));
  musicToggleEl.classList.toggle('muted', !activeMusic);
  musicToggleEl.title = muted
    ? 'Đang tắt âm thanh — bấm để bật nhạc nền'
    : musicOn
      ? 'Tắt nhạc nền (giữ tiếng thiên nhiên & hiệu ứng)'
      : 'Bật nhạc nền làng quê';
}
syncAudioUi();
if (fpsToggleEl) {
  let showFps = false;
  try { showFps = localStorage.getItem('mindstead.showFps') === '1'; } catch {}
  fpsToggleEl.checked = showFps;
  fpsBadgeEl.hidden = !showFps;
  fpsToggleEl.addEventListener('change', () => {
    const on = fpsToggleEl.checked;
    fpsBadgeEl.hidden = !on;
    try { localStorage.setItem('mindstead.showFps', on ? '1' : '0'); } catch {}
  });
}
for (const ev of ['pointerdown', 'keydown']) {
  addEventListener(ev, () => audio.unlock(), { passive: true, once: true });
}
audioToggleEl.addEventListener('click', () => {
  audio.toggleMute();
  syncAudioUi();
});
musicToggleEl.addEventListener('click', () => {
  if (audio.isMuted()) {
    audio.setMuted(false);
    audio.setMusicEnabled(true);
  } else {
    audio.toggleMusic();
  }
  syncAudioUi();
});
const ACTION_KEYS = Object.keys(ACTION_LABELS);
const FEEDBACK_STEP = (FEEDBACK_DELTA * FEEDBACK_WEIGHT).toFixed(1);
feedbackActionEl.replaceChildren(...ACTION_KEYS.map(a => new Option(ACTION_LABELS[a], a)));
let inspectedNpcId = null; // the NPC the RL panel currently shows
let pillHazardIndex = 0;
const speedEl = $('#speed');
const priorityEl = $('#priority');

const world = await worldPromise;
loadingEl.hidden = true;
world.setOwnNpc(session.myAgentId);

// Environment controls are admin-only in the shared world.
for (const el of document.querySelectorAll('[data-admin]')) el.hidden = !session.isAdmin;
speedEl.hidden = !session.isAdmin;
if (!session.isAdmin) {
  speedEl.disabled = true;
  speedEl.title = session.isTutorial
    ? 'Tốc độ làng tập sự cố định 1× để bạn dễ quan sát'
    : 'Tốc độ thế giới chung do quản trị viên điều khiển';
}
const drawerTitleEl = $('#drawer-title');
if (drawerTitleEl) drawerTitleEl.textContent = session.isAdmin ? 'Điều phối & Tâm trí RL' : '🧠 Tâm trí nhân vật';
$('#env-note').hidden = session.isAdmin;
function liveSkillCounts() {
  const counts = Object.fromEntries(PLAYER_SKILLS.map(k => [k, 0]));
  for (const n of state?.npcs || []) if (n?.skill && Object.hasOwn(counts, n.skill)) counts[n.skill]++;
  return counts;
}

const charMenuEl = $('#char-menu');
charMenuEl.hidden = session.mode !== 'remote' || session.isAdmin;
charMenuEl.addEventListener('click', async () => {
  setSysMenuOpen(false);
  charMenuEl.disabled = true;
  try {
    const fresh = (await currentUser()) || {
      id: session.accountId,
      name: session.myName,
      admin: false,
      hasAliveAgent: Boolean(findNpc(session.myAgentId) && !findNpc(session.myAgentId).dead),
      agentSkill: findNpc(session.myAgentId)?.skill || null,
      savedModels: session.savedModels || {},
      skillCounts: liveSkillCounts(),
    };
    if (!fresh.skillCounts) fresh.skillCounts = liveSkillCounts();
    const res = await chooseEntrySetup(fresh, { forceShow: true });
    if (res?.user?.savedModels) session.savedModels = res.user.savedModels;
    if (res?.action === 'new' || res?.action === 'create') {
      const info = SKILL_INFO[res.skill];
      toast(`🔄 Đã làm lại nhân vật với nghề ${info ? `${info.icon} ${info.name}` : res.skill}.`);
      if (session.myAgentId != null) lockCameraOnNpc(session.myAgentId, { quiet: true });
    }
  } finally {
    charMenuEl.disabled = false;
  }
});

const logoutEl = $('#logout');
logoutEl.hidden = session.mode !== 'remote';
logoutEl.addEventListener('click', () => {
  setSysMenuOpen(false);
  if (confirm('Đăng xuất? Nhân vật của bạn vẫn tiếp tục sống và học trong thế giới.')) logout();
});

function findNpc(id) {
  return state?.npcs.find(n => n.id === id) || null;
}

const isMine = npc => npc && session.myAgentId != null && npc.id === session.myAgentId;

function npcRole(npc) {
  if (isMine(npc)) return 'nhân vật của bạn';
  if (npc.ownerId != null) return npc.online ? 'người chơi · online' : 'người chơi · offline';
  return 'dân làng';
}

/**
 * NPCs listed in the dock and the drawer. A player only gets their own character (others: hover to see names).
 * The admin watches everyone: players online first, then offline players, then villagers.
 */
function listedNpcs() {
  const mine = findNpc(session.myAgentId);
  if (!session.isAdmin) return mine ? [mine] : [];
  const rank = n => (n.id === session.myAgentId ? 0 : n.ownerId != null ? (n.online ? 1 : 2) : 3) + (n.dead ? 4 : 0);
  return [...state.npcs].sort((a, b) => rank(a) - rank(b) || a.id - b.id);
}

// ---------- NPC chips (dock) and cards (drawer), rebuilt when the list changes ----------

let chipRefs = new Map();
let detailRefs = new Map();

function rebuildLists() {
  const npcs = listedNpcs();
  const key = npcs.map(n => n.id).join(',');
  if (uiCache.listKey === key) return;
  uiCache.listKey = key;

  chipRefs = new Map(
    npcs.map(npc => {
      const chip = document.createElement('button');
      chip.type = 'button';
      chip.className = isMine(npc) ? 'chip mine' : 'chip';
      chip.setAttribute('aria-pressed', 'false');
      const label = document.createElement('strong');
      label.textContent = npc.name;
      const biomeTag = document.createElement('span');
      biomeTag.className = 'biome-tag';
      chip.append(label, biomeTag);
      chip.addEventListener('click', () => {
        if (lockedNpcId === npc.id) unlockCamera();
        else lockCameraOnNpc(npc.id);
      });
      return [npc.id, { chip, biomeTag, lastBiome: '', lastPressed: '' }];
    })
  );
  $('#people').replaceChildren(...[...chipRefs.values()].map(c => c.chip));
  if (dockBarEl) dockBarEl.classList.toggle('multi', npcs.length > 1);

  detailRefs = new Map(
    npcs.map(npc => {
      const card = document.createElement('button');
      card.type = 'button';
      card.className = 'npc-detail';
      const head = document.createElement('div');
      head.className = 'npc-head';
      const name = document.createElement('strong');
      name.textContent = isMine(npc) ? `★ ${npc.name}` : npc.name;
      const biomeTag = document.createElement('span');
      head.append(name, biomeTag);
      const needs = document.createElement('div');
      const task = document.createElement('p');
      card.append(head, needs, task);
      card.addEventListener('click', () => lockCameraOnNpc(npc.id));
      return [npc.id, { card, biomeTag, needs, task, lastBiome: '', lastNeeds: '', lastTask: '', lastPressed: '' }];
    })
  );
  const detailsGrid = $('#people-details');
  detailsGrid.classList.toggle('single', npcs.length <= 1);
  detailsGrid.replaceChildren(...[...detailRefs.values()].map(c => c.card));
}

function clearBiomePressed() {
  for (const btn of document.querySelectorAll('[data-cam]')) {
    btn.setAttribute('aria-pressed', 'false');
  }
}

function syncFirstPersonUi(active) {
  firstPersonActive = Boolean(active);
  fpvToggleEl.setAttribute('aria-pressed', String(firstPersonActive));
  if (fpvLabelEl) fpvLabelEl.textContent = firstPersonActive ? 'Trên cao' : 'Thứ 1';
  fpvVignetteEl.hidden = !firstPersonActive;
  fpvDotEl.hidden = !firstPersonActive;
  fpvCompassEl.hidden = !firstPersonActive;
  updateCamHeader();
}

function setFirstPersonMode(enabled, { quiet = false } = {}) {
  if (!enabled) {
    world.setFirstPerson(false);
    syncFirstPersonUi(false);
    if (!quiet) setMessage('Đã chuyển về góc nhìn trên cao.');
    renderUi();
    return false;
  }
  let targetId = lockedNpcId;
  if (targetId == null || !canWatch(targetId)) {
    const candidates = [session.myAgentId, selectedNpcId, listedNpcs()[0]?.id].filter(id => id != null && canWatch(id));
    targetId = candidates[0] ?? null;
  }
  const npc = targetId != null ? findNpc(targetId) : null;
  if (!npc) {
    if (!quiet) setMessage('Chưa có nhân vật nào để nhập vai góc nhìn thứ nhất.');
    return false;
  }
  if (npc.dead) {
    if (!quiet) setMessage(`${npc.name} đang mất mạng, chưa thể bật góc nhìn thứ nhất.`);
    return false;
  }
  if (lockedNpcId !== npc.id) {
    selectedNpcId = npc.id;
    lockedNpcId = npc.id;
    clearBiomePressed();
    world.setCameraTarget({ mode: 'npc', id: npc.id });
  }
  const ok = world.setFirstPerson(true);
  syncFirstPersonUi(ok);
  if (ok) tutorialUi?.emit('fpv:on');
  if (ok && !quiet) {
    setMessage(`Góc nhìn thứ nhất: ${npc.name} · Kéo chuột hoặc A/D để nhìn quanh · R nhìn thẳng · V/Esc thoát`);
  }
  renderUi();
  return ok;
}

const COMPASS_POINTS = [
  [-Math.PI / 2, 'B', true],
  [-Math.PI / 4, 'ĐB', false],
  [0, 'Đ', true],
  [Math.PI / 4, 'ĐN', false],
  [Math.PI / 2, 'N', true],
  [(3 * Math.PI) / 4, 'TN', false],
  [Math.PI, 'T', true],
  [(-3 * Math.PI) / 4, 'TB', false],
];

function drawFpvCompass() {
  if (!firstPersonActive || !state) return;
  const view = world.getView();
  if (!view.firstPerson) return;
  const npc = findNpc(lockedNpcId);
  if (!npc) return;

  const w = fpvCompassCanvas.width;
  const h = fpvCompassCanvas.height;
  const g = fpvCompassCtx;
  const cx = w / 2;
  const pxPerRad = w / (Math.PI * 0.92);
  const heading = view.heading;

  g.clearRect(0, 0, w, h);
  g.strokeStyle = 'rgba(240,207,150,0.35)';
  g.lineWidth = 1;
  g.beginPath();
  g.moveTo(8, h - 7);
  g.lineTo(w - 8, h - 7);
  g.stroke();

  g.textAlign = 'center';
  g.textBaseline = 'middle';
  for (const [ang, label, major] of COMPASS_POINTS) {
    const diff = Math.atan2(Math.sin(ang - heading), Math.cos(ang - heading));
    const x = cx + diff * pxPerRad;
    if (x < 10 || x > w - 10) continue;
    const edgeFade = Math.min(1, Math.min(x - 10, w - 10 - x) / 28);
    g.strokeStyle = major ? `rgba(244,206,144,${0.85 * edgeFade})` : `rgba(185,204,189,${0.55 * edgeFade})`;
    g.beginPath();
    g.moveTo(x, h - 7);
    g.lineTo(x, h - (major ? 14 : 11));
    g.stroke();
    g.font = major ? '700 11px system-ui, sans-serif' : '500 9.5px system-ui, sans-serif';
    g.fillStyle = major ? `rgba(255,240,205,${0.95 * edgeFade})` : `rgba(195,212,199,${0.78 * edgeFade})`;
    g.fillText(label, x, 10);
  }

  // Subtle markers for Central Camp, own house (if any), and nearby hunting wolf.
  const marks = [{ x: -1, z: 2, icon: '🔥', color: '#ffb55a' }];
  const homePlot = npc.plotId != null ? plotsAt(state)[npc.plotId] : null;
  if (homePlot) {
    const p = homePlot;
    marks.push({ x: p.x, z: p.z, icon: '🏠', color: '#9fe0a8' });
  }
  for (const wolf of state.wolves || []) {
    if (wolf.mode === 'den') continue;
    if (Math.hypot(wolf.x - npc.x, wolf.z - npc.z) < 28) {
      marks.push({ x: wolf.x, z: wolf.z, icon: '🐺', color: '#ff705c' });
    }
  }
  g.font = '11px system-ui, sans-serif';
  for (const m of marks) {
    const d = Math.hypot(m.x - npc.x, m.z - npc.z);
    if (d < 4) continue;
    const bearing = Math.atan2(m.z - npc.z, m.x - npc.x);
    const diff = Math.atan2(Math.sin(bearing - heading), Math.cos(bearing - heading));
    const x = Math.max(12, Math.min(w - 12, cx + diff * pxPerRad));
    g.fillStyle = m.color;
    g.fillText(m.icon, x, h - 14);
  }

  // Center indicator triangle
  g.fillStyle = '#f4ce90';
  g.beginPath();
  g.moveTo(cx, h - 1);
  g.lineTo(cx - 4.5, h - 6);
  g.lineTo(cx + 4.5, h - 6);
  g.closePath();
  g.fill();

  const biomeName = npcBiomeName(npc);
  const torchTag = npc.torch > 0 ? ' · 🔦 Đuốc' : '';
  const caption = `👁 ${npc.name} · ${npc.activity || 'Đang quan sát'} · ${biomeName}${torchTag}`;
  if (fpvCaptionEl.textContent !== caption) fpvCaptionEl.textContent = caption;
}

function updateCamHeader(label) {
  const isLocked = lockedNpcId !== null;
  camPillEl.hidden = !isLocked;
  camPillEl.classList.toggle('locked', isLocked);
  unlockCamBtn.hidden = !isLocked;
  viewLabelEl.textContent = isLocked
    ? `${firstPersonActive ? '👁 Góc nhìn 1: ' : '🎯 Theo dõi: '}${findNpc(lockedNpcId)?.name || 'NPC'}`
    : label || 'Camera tự do';
}

function lockCameraOnNpc(id, { quiet = false } = {}) {
  const npc = findNpc(id);
  if (!npc || !canWatch(id)) return;
  selectedNpcId = id;
  lockedNpcId = id;
  clearBiomePressed();
  world.setCameraTarget({ mode: 'npc', id });
  updateCamHeader();
  if (!quiet && session.myAgentId != null && id === session.myAgentId) tutorialUi?.emit('camera:lock-own');
  if (!quiet) setMessage(`Đang theo dõi ${npc.name} (${npcRole(npc)}) · Bấm V nhập vai góc nhìn 1 · WASD hoặc × để tự do`);
  renderUi();
}

function unlockCamera(syncWorld = true) {
  if (lockedNpcId === null && !firstPersonActive && !syncWorld) return;
  lockedNpcId = null;
  clearBiomePressed();
  if (syncWorld) world.setCameraTarget({ mode: 'free' });
  if (firstPersonActive) syncFirstPersonUi(false);
  updateCamHeader('Camera tự do');
  renderUi();
}

function focusBiome(biomeId) {
  lockedNpcId = null;
  world.setCameraTarget({ mode: 'biome', id: biomeId });
  if (firstPersonActive) syncFirstPersonUi(false);
  for (const btn of document.querySelectorAll('[data-cam]')) {
    btn.setAttribute('aria-pressed', String(btn.dataset.cam === `biome:${biomeId}`));
  }
  updateCamHeader(`Camera tự do · ${camBiomeNameById[biomeId] || biomeId}`);
  renderUi();
}

function setTextIfChanged(el, key, value) {
  if (uiCache[key] !== value) {
    uiCache[key] = value;
    el.textContent = value;
    return true;
  }
  return false;
}

function setMessage(text) {
  hintEl.textContent = text;
  hintEl.classList.add('visible');
  messageTime = performance.now() + 4200;
}

let activeVillageTab = 'rank';

function syncVillageTabs() {
  const open = !villagePanelEl.hidden;
  villageToggleEl.setAttribute('aria-expanded', String(open));
  villageToggleEl.setAttribute('aria-pressed', String(open));
  const tabs = [
    ['rank', rankToggleEl, rankPanelEl],
    ['board', boardToggleEl, boardPanelEl],
    ['clinic', clinicToggleEl, clinicPanelEl],
  ];
  for (const [id, btn, pane] of tabs) {
    const active = id === activeVillageTab;
    pane.hidden = !active;
    btn.setAttribute('aria-selected', String(active));
    btn.setAttribute('aria-expanded', String(open && active));
  }
}

function setVillageOpen(open, tab = activeVillageTab) {
  const next = Boolean(open);
  if (tab) activeVillageTab = tab;
  villagePanelEl.hidden = !next;
  if (next) {
    if (!drawerEl.hidden) setDrawerOpen(false);
    setSysMenuOpen(false);
  }
  syncVillageTabs();
  if (next) {
    if (activeVillageTab === 'rank') {
      renderRanking();
      tutorialUi?.emit('panel:rank');
    } else if (activeVillageTab === 'board') {
      renderNoticeBoard();
      tutorialUi?.emit('panel:board');
    } else if (activeVillageTab === 'clinic') {
      renderClinic();
      tutorialUi?.emit('panel:clinic');
    }
  }
  tutorialUi?.reposition();
}

function setRankOpen(open) {
  setVillageOpen(open, 'rank');
}

function setBoardOpen(open) {
  setVillageOpen(open, 'board');
}

function setClinicOpen(open) {
  setVillageOpen(open, 'clinic');
}

let clinicOpenHtml = '', clinicSickHtml = '', clinicReqHtml = '';
function renderClinic() {
  const clinics = state.npcs.filter(n => canRunClinic(state, n));
  const sickList = state.npcs.filter(n => !n.dead && n.sick);
  const reqs = state.clinicRequests || [];
  const badge = sickList.length ? `🏥 Trạm xá (${sickList.length})` : clinics.length ? `🏥 Trạm xá (${clinics.length})` : '🏥 Trạm xá';
  setTextIfChanged(clinicToggleEl, 'clinicBtn', badge);
  if (villageBadgeEl) {
    villageBadgeEl.hidden = sickList.length === 0;
    if (sickList.length > 0) setTextIfChanged(villageBadgeEl, 'villageBadge', `🤒${sickList.length}`);
  }
  if (villagePanelEl.hidden || clinicPanelEl.hidden) return;

  setTextIfChanged(clinicOpenCountEl, 'clinicOpenCount', String(clinics.length));
  const openHtml = clinics.length
    ? clinics.map(doc => {
      const p = plotsAt(state)[doc.plotId];
      const rank = MASTERY.ranks[masteryRank(doc)];
      const busy = reqs.find(r => r.accepted && r.doctorId === doc.id);
      return `<div class="order-card"><div class="order-head"><span>🏥 <strong>${escapeHtml(doc.name)}</strong> (${rank.icon} ${rank.name})</span><button type="button" data-focus-plot="${doc.plotId}">📍 Ô ${doc.plotId + 1}</button></div><div class="order-meta">${p?.hamlet || ''} · Thảo dược trong kho: 🌿${doc.stock?.herbs ?? 0}${busy ? ` · Đang chữa cho ${escapeHtml(busy.patientName)} (${Math.min(100, Math.round((100 * (busy.progress || 0)) / CLINIC_RULES.treatSeconds))}%)` : ' · Sẵn sàng'}</div></div>`;
    }).join('')
    : '<p class="rank-rules">Chưa có Thầy thuốc nào đạt bậc Thợ cả (400 điểm) và có nhà để mở Trạm xá.</p>';
  if (openHtml !== clinicOpenHtml) { clinicOpenHtml = openHtml; clinicOpenListEl.innerHTML = openHtml; }

  setTextIfChanged(clinicSickCountEl, 'clinicSickCount', String(sickList.length));
  const sickHtml = sickList.length
    ? sickList.map(n => {
      const req = reqs.find(r => r.patientId === n.id);
      const status = n.sick.selfCureLeft > 0
        ? `🌿 Đang tự chữa (khỏi sau ~${gameHours(n.sick.selfCureLeft)} giờ)`
        : req?.accepted
          ? `🏥 Đang được ${escapeHtml(req.doctorName)} chữa (${Math.min(100, Math.round((100 * (req.progress || 0)) / CLINIC_RULES.treatSeconds))}%)`
          : req
            ? '⏳ Đã gửi yêu cầu Trạm xá, chờ nhận'
            : `⚠ Chưa chữa (còn ~${gameHours(n.sick.remaining)} giờ trước khi mất 1 mạng · 🌿${n.stock?.herbs ?? 0}, 🪙${Math.floor(n.coins || 0)})`;
      return `<div class="order-card"><div class="order-head"><span>🤒 <strong>${escapeHtml(n.name)}</strong></span><button type="button" data-focus-npc="${n.id}">📍 Xem</button></div><div class="order-meta">${status}</div></div>`;
    }).join('')
    : '<p class="rank-rules">Không có ai đang mắc dịch bệnh.</p>';
  if (sickHtml !== clinicSickHtml) { clinicSickHtml = sickHtml; clinicSickListEl.innerHTML = sickHtml; }

  setTextIfChanged(clinicReqCountEl, 'clinicReqCount', String(reqs.length));
  const mine = findNpc(session.myAgentId);
  const iRunClinic = canRunClinic(state, mine);
  const reqHtml = reqs.length
    ? reqs.map(r => {
      const pay = r.herbs > 0 ? `${r.herbs} 🌿 + ${r.coins} 🪙` : `${r.coins} 🪙 (Thầy thuốc dùng 2 🌿)`;
      const canAct = iRunClinic && r.patientId !== mine.id && !r.accepted && !(r.declinedBy || []).includes(mine.id);
      const btns = canAct
        ? `<div style="margin-top:4px"><button type="button" data-clinic-id="${r.id}" data-clinic-accept="1">Nhận chữa</button> <button type="button" data-clinic-id="${r.id}" data-clinic-accept="0">Từ chối</button></div>`
        : '';
      return `<div class="order-card"><div class="order-head"><span>🤒 ${escapeHtml(r.patientName)}</span><small>${r.accepted ? `🏥 ${escapeHtml(r.doctorName)} đang chữa` : 'Chờ Thầy thuốc nhận'}</small></div><div class="order-meta">Phí khám: <strong>${pay}</strong></div>${btns}</div>`;
    }).join('')
    : '<p class="rank-rules">Chưa có yêu cầu khám chữa nào.</p>';
  if (reqHtml !== clinicReqHtml) { clinicReqHtml = reqHtml; clinicReqListEl.innerHTML = reqHtml; }
}

const escapeHtml = t => String(t).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
let rankHtml = '', marketHtml = '', boardHtml = '', boardHistHtml = '';
function formatItemsHtml(map) {
  return Object.entries(map || {}).map(([k, q]) => `${ICONS[k] || ''}${q} ${STOCK_NAMES[k] || k}`).join(', ');
}
function renderNoticeBoard() {
  const nb = state.noticeBoard || { orders: [], history: [] };
  const orders = nb.orders || [];
  setTextIfChanged(boardToggleEl, 'boardBtn', orders.length ? `📋 Ủy thác (${orders.length})` : '📋 Ủy thác');
  if (villagePanelEl.hidden || boardPanelEl.hidden) return;
  // An order pays coins, goods, or both.
  const payHtml = (o, coinIcon = '') => [o.offerCoins > 0 ? `${coinIcon}${o.offerCoins} xu` : '', Object.keys(o.offerItems || {}).length ? formatItemsHtml(o.offerItems) : ''].filter(Boolean).join(' + ') || '0 xu';
  setTextIfChanged(boardCountEl, 'boardCount', String(orders.length));
  const nowClock = state.day * DAY_SECONDS + state.time;
  const oHtml = orders.length
    ? orders.map(o => {
      const rewardStr = payHtml(o, '🪙 ');
      const wantStr = formatItemsHtml(o.want);
      const hours = Math.max(1, Math.ceil((o.expiresAt - nowClock) / (DAY_SECONDS / 24)));
      const badge = o.kind === 'barter'
        ? '<span class="order-badge barter">🔄 Đổi hàng</span>'
        : '<span class="order-badge">🪙 Trả xu</span>';
      const urg = (o.urgent ? ' <span class="order-badge urgent">⚡ Gấp</span>' : '')
        + (o.markup ? ` <span class="order-badge">+${Math.round(o.markup * 100)}% giá chợ</span>` : '');
      const status = o.claimedName ? `Nhận: <strong>${escapeHtml(o.claimedName)}</strong>` : 'Chờ nhận';
      return `<div class="order-card${o.claimedBy != null ? ' claimed' : ''}">`
        + `<div class="order-head"><strong>#${o.id} · ${escapeHtml(o.posterName)}</strong><span>${badge}${urg}</span></div>`
        + `<div class="order-trade">Cần ${wantStr} ↔ Trả ${rewardStr}</div>`
        + `<div class="order-meta"><span>${status}</span><span>⏳ ~${hours} giờ</span></div>`
        + `</div>`;
    }).join('')
    : '<p class="rank-rules" style="padding-left:0;margin:2px 0 6px">Chưa có đơn ủy thác nào trên bảng.</p>';
  if (oHtml !== boardHtml) { boardOrdersEl.innerHTML = oHtml; boardHtml = oHtml; }
  const hist = nb.history || [];
  const hHtml = hist.length
    ? hist.map(h => {
      const rewardStr = payHtml(h);
      return `<li>Ngày ${h.day} (${h.time}): <strong>${escapeHtml(h.workerName)}</strong> giao ${formatItemsHtml(h.want)} cho <strong>${escapeHtml(h.posterName)}</strong> → ${rewardStr}</li>`;
    }).join('')
    : '<li>Chưa có giao dịch P2P hoàn thành.</li>';
  const bankLine = `<li>🏦 Quỹ làng: <strong>${Math.round(state.bank?.coins || 0)} xu</strong> (thu thuế nhà, thuế nửa dưới và 1 xu mỗi bên mỗi đơn; trả giải xếp hạng và thưởng cứu người)</li>`;
  if (bankLine + hHtml !== boardHistHtml) { boardHistoryEl.innerHTML = bankLine + hHtml; boardHistHtml = bankLine + hHtml; }
}
/** The coin ranking (top half green, bottom half red) and the centre market's stock and prices. */
function renderRanking() {
  if (villagePanelEl.hidden || rankPanelEl.hidden) return;
  const board = leaderboard(state);
  const rows = [];
  board.forEach((r, i) => {
    if (i > 0 && board[i - 1].top && !r.top) rows.push('<div class="rank-split">▲ nửa trên · nửa dưới ▼</div>');
    const me = r.id === session.myAgentId ? ' me' : '';
    const n = findNpc(r.id), chain = n?.rebirths || 0, badge = MASTERY.ranks[masteryRank(n)];
    rows.push(`<div class="rank-row ${r.top ? 'top' : 'bottom'}${me}" title="${r.coins} xu + nhà ${r.house}"><span>${r.rank}</span><span>${escapeHtml(r.name)} <small title="${badge.name}">${badge.icon}</small>${r.ownerId == null ? ' <small>(dân làng)</small>' : ''}<br><small>🪙 ${r.coins} · 🏠 ${r.house}${chain ? ` · 🔁 ${chain}` : ''}</small></span><strong>${r.worth}</strong></div>`);
  });
  const html = rows.join('') || '<p>Chưa có ai.</p>';
  if (html !== rankHtml) { rankListEl.innerHTML = html; rankHtml = html; }
  // Ranked by the highest number of rebirths ever reached; the chain running now is shown only when there is one.
  const rb = rebirthBoard(state).filter(r => r.best > 0);
  const rbHtml = rb.length
    ? rb.map((r, i) => `<div class="rank-row${r.id === session.myAgentId ? ' me' : ''}${r.dead ? ' dead' : ''}"><span>${i + 1}</span><span>${escapeHtml(r.name)}${r.ownerId == null ? ' <small>(dân làng)</small>' : ''}${r.dead ? ' <small>☠</small>' : ''}${r.current > 0 ? `<br><small>đang chuỗi 🔁 ${r.current}</small>` : ''}</span><strong>🏅 ${r.best}</strong></div>`).join('')
    : '<p class="rank-rules">Chưa ai chuyển sinh. Xây xong nhà cấp 4, nhà phụ cấp 3, bếp đá và vườn thì nhân vật chuyển sinh, chuỗi +1.</p>';
  if (rbHtml !== rebirthHtml) { rebirthListEl.innerHTML = rbHtml; rebirthHtml = rbHtml; }
  // The record holder, at the top of the panel so it shows without scrolling.
  const rec = rb[0];
  const live = rebirthBoard(state).filter(r => r.current > 0).sort((a, b) => b.current - a.current)[0];
  const recHtml = rec
    ? `🏅 Kỷ lục chuyển sinh: <strong>${escapeHtml(rec.name)}</strong> ${rec.best} lần${rec.dead ? ' ☠' : ''}${live ? ` · 🔁 chuỗi dài nhất đang chạy: <strong>${escapeHtml(live.name)}</strong> ${live.current}` : ''}${state.bestModel ? ` · 🧠 đã lưu bộ não của ${escapeHtml(state.bestModel.name)} (${state.bestModel.rebirths} lần)` : ''}`
    : '🔁 Chưa ai chuyển sinh.';
  if (recHtml !== rebirthTopHtml) { rebirthTopEl.innerHTML = recHtml; rebirthTopHtml = recHtml; }
  // The best of each trade (living characters, most mastery points).
  const tbHtml = SKILL_KEYS.map(k => {
    const best = state.npcs.filter(n => !n.dead && n.skill === k).sort((a, b) => (b.mastery || 0) - (a.mastery || 0))[0];
    const r = best ? MASTERY.ranks[masteryRank(best)] : null;
    return `<div class="rank-row${best?.id === session.myAgentId ? ' me' : ''}"><span>${SKILL_INFO[k].icon}</span><span>${SKILL_INFO[k].name}<br><small>${best ? `${escapeHtml(best.name)} · ${r.icon} ${r.name}` : 'chưa có ai'}</small></span><strong>${best ? Math.floor(best.mastery || 0) : ''}</strong></div>`;
  }).join('');
  if (tbHtml !== tradeBestHtml) { tradeBestEl.innerHTML = tbHtml; tradeBestHtml = tbHtml; }
  const me = findNpc(session.myAgentId);
  const m = state.market?.stock || {};
  const mhtml = STOCK_KEYS.map(k => `<tr><td>${STOCK_NAMES[k]}</td><td>${Math.floor(m[k] || 0)}/${MARKET_CAP[k]}</td><td>${sellPrice(state, k).toFixed(1)}</td><td>${buyPrice(state, k, me)}</td></tr>`).join('')
    + `<tr><td>🧪 ${POTION.name} (+1 mạng)</td><td>∞</td><td>—</td><td>${POTION.price}</td></tr>`
    + `<tr><td>🪑 Thuê ghế (ngày / đêm, ngày 1 miễn phí)</td><td>${CENTER_SEATS.length} ghế</td><td>—</td><td>${SEAT_RENT.day} / ${SEAT_RENT.night}</td></tr>`;
  if (mhtml !== marketHtml) { marketListEl.innerHTML = mhtml; marketHtml = mhtml; }
  const open = centerOpen(state);
  setTextIfChanged(marketNoteEl, 'marketNote', `${open ? `Trung tâm đang mở (ghế giờ này ${seatRent(state)} xu).` : `🔒 Hôm nay trung tâm đóng cửa, mở lại ngày ${state.day + 1}.`} Mở 2 ngày, nghỉ 1 ngày. Kho chung mất ${Math.round(MARKET_DECAY.water * 100)}% nước, ${Math.round(MARKET_DECAY.food * 100)}% thức ăn, ${Math.round(MARKET_DECAY.wood * 100)}% gỗ mỗi sáng. Thuế nhà ${HOUSE_TAX} xu × cấp nhà mỗi sáng. Thương lái mỗi sáng mua 20% phần vượt nửa kệ (trừ nước), trả 50% giá gốc vào Quỹ làng. Chợ trả ít dần khi kho chung đã nhiều (giữ giá, tránh lạm phát); giá mua = 1,2 × giá bán lúc đó (nửa trên rẻ hơn ${Math.round((1 - RANK_RULES.topDiscount) * 100)}%, nửa dưới đắt hơn ${Math.round((RANK_RULES.bottomMarkup - 1) * 100)}%). Tổng xu chợ đã trả ${state.market?.paid || 0}, đã thu về ${state.market?.taken || 0}.${me ? ' Giá mua tính theo hạng của nhân vật bạn.' : ''}`);
}

function setDrawerOpen(open) {
  if (open && !villagePanelEl.hidden) setVillageOpen(false);
  if (open) setSysMenuOpen(false);
  drawerEl.hidden = !open;
  drawerToggleEl.setAttribute('aria-expanded', String(open));
  drawerToggleEl.setAttribute('aria-pressed', String(open));
  if (open) {
    renderUi();
    tutorialUi?.emit('panel:drawer');
  }
  tutorialUi?.reposition();
}

function renderInspector() {
  const npc = findNpc(selectedNpcId) || findNpc(session.myAgentId) || state.npcs[0];
  const rl = npc.rl;
  const avg = rollingAverageReward(rl);
  const titleText = `Tâm trí RL · ${npc.name} — ${npcRole(npc)}${skillText(npc) ? ` · ${skillText(npc)}` : ''} (${npc.dead ? '☠ đã mất' : `${livesText(npc)} · ${npcBiomeName(npc)}`})`;
  const statsText = `DQN · ε=${rl.epsilon.toFixed(2)} · Học: ${rl.updates} · TB: ${avg.toFixed(1)} · Tổng: ${Math.round(rl.totalReward)}`;
  setTextIfChanged(inspTitleEl, 'inspTitle', titleText);
  setTextIfChanged(inspStatsEl, 'inspStats', statsText);
  setTextIfChanged(inspStateEl, 'inspState', describeState(npc.lastStateKey));

  // Feedback: the player picks any action and praises / warns it for the character's CURRENT situation.
  // Online the server sends qNow/stateNow; offline the full Q-table is local.
  const qNow = npc.qNow || (npc.rl.brain ? currentQRow(state, npc) : {});
  const stateNow = npc.stateNow || (npc.rl.brain ? currentStateKey(state, npc) : npc.lastStateKey);
  if (inspectedNpcId !== npc.id) {
    inspectedNpcId = npc.id;
    if (npc.action && ACTION_LABELS[npc.action]) feedbackActionEl.value = npc.action;
  }
  const optKey = `${npc.id}:${ACTION_KEYS.map(a => (qNow[a] ?? 0).toFixed(1)).join(',')}`;
  if (uiCache.fbOpts !== optKey) {
    uiCache.fbOpts = optKey;
    for (const opt of feedbackActionEl.options) opt.textContent = `${ACTION_LABELS[opt.value]} · Q ${(qNow[opt.value] ?? 0).toFixed(1)}`;
  }
  const doing = npc.action && ACTION_LABELS[npc.action] ? ` Đang làm: ${ACTION_LABELS[npc.action]}.` : '';
  setTextIfChanged(feedbackNoteEl, 'fbNote',
    `Tình huống lúc này: ${describeState(stateNow)}. Khen/nhắc cộng/trừ ${FEEDBACK_STEP} vào Q của việc đã chọn trong đúng tình huống này.${doing}`);

  // Reward / punish only works on your own agent (admins and offline play: any NPC), with a cooldown.
  const allowed = session.canFeedback(npc);
  const waitS = Math.max(0, Math.ceil((session.feedbackReadyAt - Date.now()) / 1000));
  const feedbackKey = `${npc.id}:${allowed}:${waitS}`;
  if (uiCache.feedbackKey !== feedbackKey) {
    uiCache.feedbackKey = feedbackKey;
    const tip = !allowed ? 'Bạn chỉ được thưởng/phạt nhân vật của chính mình' : waitS ? `Chờ ${waitS} giây nữa` : '';
    for (const btn of [feedbackGoodEl, feedbackBadEl]) {
      btn.disabled = !allowed || waitS > 0;
      btn.title = tip;
    }
    feedbackActionEl.disabled = !allowed;
    feedbackWaitEl.textContent = allowed && waitS ? `⏳ ${waitS}s` : '';
  }

  const qKey = npc.topChoices?.length
    ? `${npc.id}:${npc.topChoices.map(c => `${c.action}=${c.q.toFixed(1)}`).join(',')}`
    : `empty:${npc.id}`;

  if (uiCache.inspQKey !== qKey) {
    uiCache.inspQKey = qKey;
    if (npc.topChoices?.length) {
      const maxAbs = Math.max(10, ...npc.topChoices.map(c => Math.abs(c.q)));
      inspQEl.replaceChildren(
        ...npc.topChoices.map((choice, idx) => {
          const card = document.createElement('div');
          card.className = 'q-item';
          const row = document.createElement('div');
          row.className = 'q-row';
          const label = document.createElement('span');
          label.textContent = `${idx === 0 ? '★ ' : ''}${choice.label}`;
          const val = document.createElement('strong');
          val.textContent = `Q=${choice.q.toFixed(1)}`;
          row.append(label, val);
          const bar = document.createElement('div');
          bar.className = 'q-bar';
          const fill = document.createElement('div');
          fill.className = 'q-fill';
          const pct = Math.max(6, Math.min(100, ((choice.q + maxAbs) / (2 * maxAbs)) * 100));
          fill.style.width = `${pct}%`;
          bar.append(fill);
          card.append(row, bar);
          return card;
        })
      );
    } else {
      const empty = document.createElement('div');
      empty.className = 'q-item';
      empty.textContent = 'Đang tích lũy trải nghiệm đầu tiên...';
      inspQEl.replaceChildren(empty);
    }
  }

  const lessonsKey = `${npc.id}:${rl.lessons?.length ? rl.lessons.join('\n') : 'empty'}`;
  if (uiCache.inspLessonsKey !== lessonsKey) {
    uiCache.inspLessonsKey = lessonsKey;
    if (rl.lessons?.length) {
      inspLessonsEl.replaceChildren(
        ...rl.lessons.map(line => {
          const li = document.createElement('li');
          li.textContent = line;
          return li;
        })
      );
    } else {
      const li = document.createElement('li');
      li.textContent = 'Chưa có bài học nổi bật — hãy khen khi nó làm tốt, nhắc khi nó làm dở.';
      inspLessonsEl.replaceChildren(li);
    }
  }
}

let shownOwnAgentId = session.myAgentId;
let ownWasDead = Boolean(findNpc(session.myAgentId)?.dead);
let deathDismissed = false;
const livesText = npc => npc.dead ? '☠' : '❤'.repeat(npc.lives ?? 3) + '🖤'.repeat(Math.max(0, 3 - (npc.lives ?? 3)));
const skillText = npc => {
  const info = SKILL_INFO[npc?.skill];
  if (!info) return '';
  const r = MASTERY.ranks[masteryRank(npc)];
  return `${info.icon} ${info.name} · ${r.icon} ${r.name}${state && !skillsOn(state) ? ' (đang tắt)' : ''}`;
};

// ---------- death: your character stays dead until you choose to bring it back ----------
const deathEl = $('#death');
const deathInfoEl = $('#death-info');
const deathErrorEl = $('#death-error');
const deathReviveEl = $('#death-revive');
const deathUseSavedEl = $('#death-use-saved');
const deathUseFreshEl = $('#death-use-fresh');
const deathSavedLabelEl = $('#death-saved-label');
const revivePillEl = $('#revive-pill');
let deathSkills = null;

function updateDeathModelOption(skill) {
  const snap = session.savedModels?.[skill];
  deathUseSavedEl.disabled = !snap;
  if (snap) {
    deathSavedLabelEl.textContent = `🧠 Kế thừa 15% trọng số tốt nhất đã lưu của bạn (${snap.updates} bước học, ${snap.rebirths} chuyển sinh)`;
    deathUseSavedEl.checked = true;
  } else {
    deathSavedLabelEl.textContent = 'Chưa có bản sao lưu 15% cho nghề này (chỉ lưu được nghề bạn đã chơi thử)';
    deathUseFreshEl.checked = true;
  }
}

function setDeathOpen(open) {
  const own = findNpc(session.myAgentId);
  if (open && !own?.dead) return;
  deathEl.hidden = !open;
  if (!open) return;
  const d = own.death;
  deathInfoEl.textContent = d
    ? `${own.name} (${skillText(own) || 'không nghề'}) đã mất ngày ${d.day} tại ${d.place}. Nguyên nhân cuối: ${d.cause}.`
    : `${own.name} đã mất sau 3 lần kiệt sức.`;
  deathErrorEl.textContent = '';
  const initSkill = PLAYER_SKILLS.includes(own.skill) ? own.skill : PLAYER_SKILLS[0];
  const counts = liveSkillCounts();
  if (!deathSkills) {
    deathSkills = buildSkillPicker($('#death-skills'), $('#death-skill-hint'), initSkill, {
      onChange: updateDeathModelOption,
      savedModels: session.savedModels,
      skillCounts: counts,
    });
  } else {
    deathSkills.refreshBadges(session.savedModels, counts);
    deathSkills.select(initSkill);
  }
  updateDeathModelOption(deathSkills.value);
  deathReviveEl.focus();
}
$('#death-later').addEventListener('click', () => {
  deathDismissed = true;
  setDeathOpen(false);
  revivePillEl.hidden = false;
  setMessage('Bạn vẫn xem thế giới được. Bấm "☠ Sống lại?" ở góc trên khi muốn quay lại.');
});
revivePillEl.addEventListener('click', () => setDeathOpen(true));
deathReviveEl.addEventListener('click', async () => {
  deathReviveEl.disabled = true;
  try {
    const useSaved = !deathUseSavedEl.disabled && deathUseSavedEl.checked;
    const result = await runCommand({ type: 'revive', skill: deathSkills.value, useSaved });
    if (!result.ok) deathErrorEl.textContent = result.message || 'Không sống lại được, thử lại.';
  } finally {
    deathReviveEl.disabled = false;
  }
});

/** Your character died / came back: open the death panel, then follow the new life. */
function watchOwnAgent() {
  if (session.myAgentId !== shownOwnAgentId) {
    shownOwnAgentId = session.myAgentId;
    world.setOwnNpc(session.myAgentId);
  }
  const own = findNpc(session.myAgentId);
  const dead = Boolean(own?.dead);
  // Updated first: the camera calls below re-render the UI, which comes back here.
  const wasDead = ownWasDead;
  ownWasDead = dead;
  if (dead && !wasDead) deathDismissed = false;
  if (dead && !deathDismissed && deathEl.hidden) setDeathOpen(true);
  revivePillEl.hidden = !dead || !deathEl.hidden;
  if (dead && !wasDead && lockedNpcId === own.id) unlockCamera();
  if (!dead && wasDead && own) {
    setDeathOpen(false);
    lockCameraOnNpc(own.id, { quiet: true });
    setMessage(`${own.name} đã sống lại với nghề ${skillText(own)}. Hãy giúp nó sống sót lâu hơn!`);
  }
}

// ---------- hover name tag ----------
const hoverTipEl = $('#hover-tip');
let hoverInfo = null, hoverX = 0, hoverY = 0;
function showHoverTip(info, x, y) {
  hoverInfo = info;
  if (Number.isFinite(x)) { hoverX = x; hoverY = y; }
  renderHoverTip();
}
function renderHoverTip() {
  if (!hoverInfo || !state) { hoverTipEl.hidden = true; return; }
  let html = '';
  if (hoverInfo.kind === 'wolf') {
    html = '<strong>🐺 Sói hoang</strong><br><small>Đi săn ban đêm và khi sương mù. Đi theo nhóm hoặc cầm đuốc thì an toàn.</small>';
  } else {
    const npc = findNpc(hoverInfo.id);
    if (!npc) { hoverTipEl.hidden = true; return; }
    const where = npcBiomeName(npc);
    const extra = session.isAdmin || isMine(npc) ? `<br><small>${escapeHtml(npc.activity || '')}</small>` : '';
    const skill = skillText(npc);
    const fresh = (isNewcomer(state, npc) ? ' · 🌱 người mới (được hỗ trợ 1 ngày)' : '') + (npc.rebirths ? ` · 🔁 chuyển sinh ${npc.rebirths} lần` : '');
    html = `<strong>${escapeHtml(npc.name)}</strong>${npc.sick ? ' 🤒' : ''} · ${npcRole(npc)}${skill || fresh ? `<br><small>${skill ? `Nghề: ${skill}` : ''}${fresh}</small>` : ''}<br><small>${livesText(npc)} · ${where}${npc.torch > 0 ? ' · 🔦 cầm đuốc' : ''}${npc.hasBag ? ' · 🎒 có túi' : ''}${npc.hasAmulet ? ' · 🛡 Bùa Hộ Mệnh' : ''}${npc.hasVault ? ' · 🗿 Bảo Tháp' : ''}${npc.sick ? ' · 🤒 Đang mắc bệnh' : ''}</small>${extra}`;
  }
  if (hoverTipEl.innerHTML !== html) hoverTipEl.innerHTML = html;
  hoverTipEl.hidden = false;
  const w = hoverTipEl.offsetWidth, h = hoverTipEl.offsetHeight;
  hoverTipEl.style.left = `${Math.min(innerWidth - w - 6, hoverX + 14)}px`;
  hoverTipEl.style.top = `${Math.min(innerHeight - h - 6, hoverY + 16)}px`;
}

// ---------- alerts: forecast pill, wolves pill and short toasts when something starts ----------
const forecastPillEl = $('#forecast-pill');
const wolfPillEl = $('#wolf-pill');
const toastEl = $('#toast');
let toastTimer = 0;
function toast(text, bad = false) {
  toastEl.textContent = text;
  toastEl.classList.toggle('bad', bad);
  toastEl.hidden = false;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => { toastEl.hidden = true; }, 6000);
}
const gameHours = seconds => Math.max(1, Math.round(seconds / (DAY_SECONDS / 24)));
let seen = null; // what the last update saw, to announce changes only once
function renderAlerts(hudNpc) {
  const f = state.forecast;
  const dForecasts = Object.entries(state.disasters?.forecast || {}).filter(([, v]) => v);
  const dActive = Object.entries(DISASTER_DEFS).filter(([k]) => isDisasterActive(state, k)).map(([, d]) => `${d.icon} ${d.name}`);
  const alertParts = [];
  if (f) alertParts.push(`⚠ ${forecastText(f)} · còn ~${gameHours(forecastIn(state))} giờ`);
  for (const [k, v] of dForecasts) {
    const def = DISASTER_DEFS[k];
    if (def) alertParts.push(`⚠ Sắp ${def.icon} ${def.name}${v.zoneName ? ` (${v.zoneName})` : ''} · ~${gameHours(v.in)} giờ`);
  }
  forecastPillEl.hidden = !alertParts.length;
  if (alertParts.length) setTextIfChanged(forecastPillEl, 'forecast', alertParts.join(' · '));
  const out = wolvesOut(state);
  wolfPillEl.hidden = !out;
  if (out) {
    const mine = findNpc(session.myAgentId);
    setTextIfChanged(wolfPillEl, 'wolfPill', `🐺 Sói đang đi săn${mine && !mine.dead ? (mine.torch > 0 ? ' · 🔦 nhân vật của bạn có đuốc' : ` · cần ≥${TORCH.minWood} gỗ để mang đuốc`) : ''}`);
  }
  const own = findNpc(session.myAgentId);
  const now = {
    forecast: f ? `${f.type}:${f.site?.name || ''}` : '',
    incident: state.incident?.type || 'none',
    disasters: dActive.join('|'),
    dirty: state.nodes.filter(n => n.kind === 'water' && isPolluted(state, n.id)).map(n => n.id),
    wolves: out,
    bitten: own?.bittenAt || 0,
    sick: Boolean(own?.sick),
  };
  if (seen) {
    if (now.forecast && now.forecast !== seen.forecast) toast(`⚠ Dấu hiệu: ${forecastText(f)} (khoảng ${gameHours(forecastIn(state))} giờ nữa).`);
    if (now.incident !== 'none' && now.incident !== seen.incident) {
      const rs = rockslideSite(state);
      toast(`Biến cố: ${state.incident.name}${rs ? ` tại ${rs.name}` : ''}!`, true);
    }
    if (now.disasters && now.disasters !== seen.disasters) toast(`Thiên tai: ${dActive.join(' · ')}!`, true);
    for (const id of now.dirty) if (!seen.dirty.includes(id)) toast(`☣ ${state.nodes.find(n => n.id === id)?.name} bị ô nhiễm! Phải lấy nước ở hồ khác.`, true);
    if (now.wolves && !seen.wolves) toast('🐺 Sói bắt đầu đi săn ở các vùng hoang. Ai đi một mình, không có đuốc, dễ bị tấn công.');
    if (now.bitten && now.bitten !== seen.bitten && own) toast(`🐺 ${own.name} bị sói tấn công!`, true);
    if (now.sick && !seen.sick && own) toast(`🤒 ${own.name} bị mắc dịch bệnh! Cần 3 thảo dược tự chữa hoặc Trạm xá Thầy thuốc.`, true);
  }
  seen = now;
}

// ---------- minimap, large map and crafting list ----------
const mapPanelEl = $('#map-panel');
const minimapEl = $('#minimap');
const bigmapEl = $('#bigmap');
const bigmapCanvasEl = $('#bigmap-canvas');
const mapPaneEl = $('#map-pane');
const craftPaneEl = $('#craft-pane');
const craftListEl = $('#craft-list');
craftListEl.addEventListener('click', e => {
  if (e.target.closest('[data-save-model]')) {
    runCommand({ type: 'saveModel' });
    return;
  }
  const clinicBtn = e.target.closest('[data-clinic-id]');
  if (clinicBtn) {
    runCommand({ type: 'clinic', reqId: Number(clinicBtn.dataset.clinicId), accept: clinicBtn.dataset.clinicAccept === '1' });
    return;
  }
  const key = e.target.closest('[data-recipe]')?.dataset.recipe;
  if (key) runCommand({ type: 'craft', recipe: key });
});
const craftOwnerEl = $('#craft-owner');
$('#map-legend').innerHTML = MAP_LEGEND.map(([c, t]) => `<span><i style="background:${c}"></i>${t}</span>`).join('');
function mapOptions(big) {
  return { me: session.myAgentId, watched: lockedNpcId, view: world.getView(), big, names: session.isAdmin };
}
function renderMaps() {
  if (!mapPanelEl.classList.contains('min') && !mapPaneEl.hidden) drawMap(minimapEl, state, mapOptions(false));
  if (!bigmapEl.hidden) drawMap(bigmapCanvasEl, state, mapOptions(true));
}
function setBigMapOpen(open) {
  bigmapEl.hidden = !open;
  if (open) {
    drawMap(bigmapCanvasEl, state, mapOptions(true));
    $('#bigmap-close').focus();
    tutorialUi?.emit('map:big');
  }
  tutorialUi?.reposition();
}
function setMapTab(tab) {
  mapPaneEl.hidden = tab !== 'map';
  craftPaneEl.hidden = tab !== 'craft';
  $('#tab-map').setAttribute('aria-pressed', String(tab === 'map'));
  $('#tab-craft').setAttribute('aria-pressed', String(tab === 'craft'));
  if (mapPanelEl.classList.contains('min')) setMapPanelMin(false);
  renderUi();
}
function setMapPanelMin(min) {
  mapPanelEl.classList.toggle('min', min);
  const btn = $('#map-panel-min');
  btn.textContent = min ? '+' : '–';
  btn.setAttribute('aria-expanded', String(!min));
  btn.setAttribute('aria-label', min ? 'Mở bảng' : 'Thu gọn bảng');
}

const ICONS = { water: '💧', food: '🍎', wood: '🪵', coal: '🪨', reeds: '🌾', herbs: '🌿', relics: '✨' };
/** Everything a character can build or make, with what it has against what it needs. */
/** How much of each kind in this store goes bad by tomorrow morning. */
function renderSpoil(npc) {
  const s = npc.stock || {};
  const rows = STOCK_KEYS.filter(k => SPOIL_RATES[k] > 0).map(k => {
    const pct = Math.round(SPOIL_RATES[k] * 100);
    const loss = (s[k] || 0) * SPOIL_RATES[k];
    return { k, pct, loss, text: `${ICONS[k] || k} −${pct}%${loss >= 0.05 ? ` (~${loss.toFixed(1).replace('.', ',')})` : ''}` };
  });
  const html = `<span class="spoil-title">Hỏng sau 1 ngày:</span>${rows.map(r => `<span class="need ${r.loss >= 1 ? 'no' : ''}" title="${STOCK_NAMES[r.k]}: mất ${r.pct}% số đang có mỗi sáng">${r.text}</span>`).join('')}<span class="spoil-note">than, cổ vật không hỏng (cổ vật mòn 1 món / ${ECONOMY.relicWearDays} ngày)</span>`;
  if (spoilListEl.innerHTML !== html) spoilListEl.innerHTML = html;
  stockEl.title = `Mỗi sáng một phần đồ trong kho bị hỏng: ${rows.map(r => `${STOCK_NAMES[r.k]} ${r.pct}%`).join(', ')}.`;
}

function renderCrafting(npc) {
  renderSpoil(npc);
  if (craftPaneEl.hidden || mapPanelEl.classList.contains('min')) return;
  const s = npc.stock || {};
  const coins = Math.floor(npc.coins || 0);
  const level = houseLevel(npc);
  const chip = (have, need, label) => `<span class="need ${have >= need ? 'ok' : 'no'}">${label} ${Math.floor(have)}/${need}</span>`;
  const needs = (cost = {}, coinCost = 0) => [
    ...Object.entries(cost).map(([k, v]) => chip(s[k] || 0, v, ICONS[k] || k)),
    ...(coinCost ? [chip(coins, coinCost, '🪙')] : []),
  ].join('');
  const affordable = (cost = {}, coinCost = 0) => Object.entries(cost).every(([k, v]) => (s[k] || 0) >= v) && coins >= coinCost;
  const cheapest = cheapestFreePlot(state);
  const info = SKILL_INFO[npc.skill], rank = masteryRank(npc), r = MASTERY.ranks[rank], next = MASTERY.ranks[rank + 1];
  const ownSaved = npc.id === session.myAgentId ? session.savedModels?.[npc.skill] : null;
  const saveModelBtn = online && npc.id === session.myAgentId && !npc.dead
    ? ` <button type="button" data-save-model="1">💾 Lưu 15% trọng số nghề này</button>`
    : '';
  const tradeItems = info ? [
    {
      icon: r.icon, name: `Nghề ${info.name} · ${r.name}`, done: !next,
      needs: `<span class="need">${Math.floor(npc.mastery || 0)}${next ? `/${next.at} điểm → ${next.icon} ${next.name}` : ' điểm'}</span>${ownSaved ? `<span class="need ok">★ Đã lưu 15% (${ownSaved.updates} bước)</span>` : ''}${saveModelBtn}`,
      perk: `Thêm 1 món mỗi lần: ${Math.round(r.extra * 100)}% · làm nhanh hơn ${Math.round(MASTERY.speedPerRank * rank * 100)}%. Thợ cả: ${PERKS[npc.skill] || '—'}${npc.skill !== 'support' ? '. Bậc thầy: bán món nghề mình được giá hơn.' : '.'}`,
      ok: true, auto: true,
    },
    ...Object.entries(RECIPES).filter(([, rc]) => rc.skill === npc.skill).map(([key, rc]) => ({
      icon: '⚒', name: rc.name, recipe: npc.id === session.myAgentId ? key : null,
      needs: needs(rc.from) + `<span class="need">→ ${Object.entries(rc.to).map(([k, v]) => `${v} ${ICONS[k] || k}`).join(' ')}</span>`,
      perk: 'Tự làm khi nghỉ nếu dư gỗ và thiếu than.' + (npc.id === session.myAgentId ? ' Bấm để làm ngay.' : ''),
      lock: rank < 3 ? 'cần bậc Thợ cả' : '', ok: canCraft(state, npc, key),
    })),
  ] : [];
  const items = [
    ...tradeItems,
    {
      icon: '🟫', name: 'Ô đất', done: npc.plotId != null, needs: Number.isFinite(cheapest) ? chip(coins, cheapest, '🪙') : '<span class="need no">Hết ô trống</span>',
      perk: 'Phải mua đất trước khi xây (6–20 xu, ô gần tài nguyên và chợ đắt hơn).', ok: coins >= cheapest,
    },
    ...HOUSE_LEVELS.map(l => ({
      icon: '🏠', name: `Nhà cấp ${l.level} · ${l.name}`, done: level >= l.level, needs: needs(l.cost, l.coins), perk: l.perk,
      lock: npc.plotId == null ? 'cần ô đất' : level < l.level - 1 ? `cần nhà cấp ${l.level - 1}` : '', ok: affordable(l.cost, l.coins),
    })),
    {
      icon: '🏡', name: 'Nhà phụ', done: npc.plot2Id != null, needs: needs(SECOND_HOUSE.cost, SECOND_HOUSE.coins) + '<span class="need">+ 1 ô đất</span>',
      perk: `+${SECOND_HOUSE.capacity} sức chứa, chỗ cất đồ và nghỉ gần nơi làm việc.`, lock: level < SECOND_HOUSE.minLevel ? `cần nhà cấp ${SECOND_HOUSE.minLevel}` : '',
      ok: affordable(SECOND_HOUSE.cost, SECOND_HOUSE.coins + (Number.isFinite(cheapest) ? cheapest : 0)),
    },
    ...SECOND_HOUSE_LEVELS.map(l => ({
      icon: '🏡', name: l.name, done: house2Level(npc) >= l.level, needs: needs(l.cost, l.coins), perk: `+${l.capacity} sức chứa.`,
      lock: npc.plot2Id == null ? 'cần nhà phụ' : level < HOUSE_LEVELS.length ? 'cần nhà chính cấp 4' : house2Level(npc) < l.level - 1 ? `cần nhà phụ cấp ${l.level - 1}` : '',
      ok: affordable(l.cost, l.coins),
    })),
    { icon: '🔥', name: 'Bếp đá', done: npc.hasHearth, needs: needs(CRAFT_COSTS.hearth), perk: 'Lửa nhà ấm hơn 40%, đốt ít củi hơn; đêm chỉ đốt 1 than.', lock: level < 1 ? 'cần nhà cấp 1' : '', ok: affordable(CRAFT_COSTS.hearth) },
    { icon: '🌱', name: 'Vườn rau', done: npc.hasGarden, needs: needs(CRAFT_COSTS.garden), perk: 'Mỗi sáng tưới 1 nước, thu 4 thức ăn (thêm nhờ cổ vật), chỉ tới nửa sức chứa.', lock: level < 1 ? 'cần nhà cấp 1' : '', ok: affordable(CRAFT_COSTS.garden) },
    { icon: '🎒', name: 'Túi hành trang', done: npc.hasBag, needs: needs(CRAFT_COSTS.bag), perk: `Mang tối đa ${TRIP_RATIONS.bagCap} phần nước, đồ ăn & thảo dược đi đường (mặc định ${TRIP_RATIONS.baseCap}); giảm 15% mệt đường xa.`, lock: level < 1 ? 'cần nhà cấp 1' : '', ok: affordable(CRAFT_COSTS.bag) },
    { icon: '🛡', name: 'Bùa Hộ Mệnh', done: npc.hasAmulet, needs: needs(CRAFT_COSTS.amulet), perk: 'Tự vỡ khi sắp mất mạng cuối (kiệt sức hoặc bệnh nặng) để cứu sống về nhà với +60 sức; tiêu hao sau khi dùng.', lock: level < 1 ? 'cần nhà cấp 1' : '', ok: affordable(CRAFT_COSTS.amulet) },
    { icon: '🗿', name: 'Bảo Tháp Giữ Kho', done: npc.hasVault, needs: needs(CRAFT_COSTS.vault), perk: 'Giảm 50% lượng đồ hỏng mỗi sáng (không đổi điểm RL), chống mất 20% kho khi Lũ Lụt, +20% tốc độ làm việc.', lock: level < 2 ? 'cần nhà cấp 2' : '', ok: affordable(CRAFT_COSTS.vault) },
    {
      icon: '🔁', name: `Chuyển sinh${npc.rebirths ? ` (đã ${npc.rebirths} lần)` : ''}`, needs: '<span class="need">nhà 4 + nhà phụ 3 + bếp đá + vườn</span>',
      perk: `Xây xong tất cả thì bắt đầu lại từ đầu (mất nhà, đồ, xu; giữ trí nhớ), +${REBIRTH.reward} điểm, chuỗi chuyển sinh +1. Chết thì chuỗi về 0.`,
      lock: level < HOUSE_LEVELS.length || house2Level(npc) < SECOND_HOUSE_MAX || !npc.hasHearth || !npc.hasGarden ? 'chưa xây xong tất cả' : '', ok: true, auto: true,
    },
    { icon: '🔦', name: 'Đuốc', needs: chip(s.wood || 0, TORCH.minWood, '🪵') + '<span class="need">dùng 1</span>', perk: 'Tự đốt khi ra khỏi trại lúc sói đi săn; sói không dám lại gần.', ok: (s.wood || 0) >= TORCH.minWood, auto: true },
    { icon: '🧪', name: POTION.name, needs: chip(coins, POTION.price, '🪙'), perk: 'Hồi 1 mạng. Mua ở chợ trung tâm (khi trung tâm mở cửa).', ok: coins >= POTION.price },
  ];
  const clinicHtml = canRunClinic(state, npc) && (state.clinicRequests || []).length
    ? (state.clinicRequests || []).filter(r => r.patientId !== npc.id && !(r.declinedBy || []).includes(npc.id)).map(r => {
      const pay = r.herbs > 0 ? `${r.herbs} 🌿 + ${r.coins} 🪙` : `${r.coins} 🪙 (dùng 2 🌿 của bạn)`;
      const btns = npc.id === session.myAgentId && !r.accepted
        ? `<div class="craft-needs"><button type="button" data-clinic-id="${r.id}" data-clinic-accept="1">Nhận chữa</button> <button type="button" data-clinic-id="${r.id}" data-clinic-accept="0">Từ chối</button></div>`
        : '';
      return `<div class="craft-item ready"><div class="craft-title"><span>🏥 Ca bệnh: ${escapeHtml(r.patientName)}</span><small>${r.accepted ? (r.doctorId === npc.id ? 'đang chữa' : 'đã có người nhận') : 'chờ nhận'}</small></div><div class="craft-needs"><span class="need ok">${pay}</span></div>${btns}</div>`;
    }).join('')
    : '';
  const html = clinicHtml + items.map(it => {
    const status = it.done ? '✓ đã có' : it.lock ? `🔒 ${it.lock}` : it.ok ? (it.auto ? 'tự dùng' : 'đủ để làm') : 'còn thiếu';
    const cls = it.done ? 'done' : !it.lock && it.ok ? 'ready' : '';
    return `<div class="craft-item ${cls}"${it.recipe && !it.lock && it.ok ? ` data-recipe="${it.recipe}" role="button" tabindex="0" style="cursor:pointer"` : ''}><div class="craft-title"><span>${it.icon} ${escapeHtml(it.name)}</span><small>${status}</small></div><div class="craft-needs">${it.needs}</div><div class="craft-perk">${escapeHtml(it.perk)}</div></div>`;
  }).join('');
  if (craftListEl.innerHTML !== html) craftListEl.innerHTML = html;
  setTextIfChanged(craftOwnerEl, 'craftOwner', `Đồ của ${npc.id === session.myAgentId ? 'nhân vật bạn' : npc.name}:`);
}

function quickFeedbackTarget() {
  const candidates = [findNpc(lockedNpcId), findNpc(session.myAgentId), findNpc(selectedNpcId)];
  for (const npc of candidates) {
    if (npc && !npc.dead && session.canFeedback(npc)) return npc;
  }
  return null;
}

function quickFeedbackActionFor(npc) {
  if (npc?.action && ACTION_LABELS[npc.action]) return npc.action;
  if (npc?.lastAction && ACTION_LABELS[npc.lastAction]) return npc.lastAction;
  return feedbackActionEl.value || 'eat_drink_rest';
}

function renderQuickFeedback() {
  const npc = quickFeedbackTarget();
  if (!npc) {
    if (!quickFbEl.hidden) quickFbEl.hidden = true;
    uiCache.quickFbKey = 'hidden';
    return;
  }
  const act = quickFeedbackActionFor(npc);
  const waitS = Math.max(0, Math.ceil((session.feedbackReadyAt - Date.now()) / 1000));
  const multi = listedNpcs().length > 1;
  const key = `${npc.id}:${npc.name}:${act}:${waitS}:${multi}`;
  if (uiCache.quickFbKey === key) return;
  uiCache.quickFbKey = key;
  quickFbEl.hidden = false;
  quickFbWhoEl.hidden = !multi;
  if (multi) quickFbWhoEl.textContent = isMine(npc) ? `★ ${npc.name}` : npc.name;
  const actLabel = ACTION_LABELS[act] || act;
  quickFbActEl.textContent = multi ? `· ${actLabel}` : actLabel;
  quickFbActEl.title = `Đang làm: ${actLabel}`;
  const tip = waitS ? `Chờ ${waitS} giây nữa` : '';
  quickFbGoodEl.disabled = waitS > 0;
  quickFbBadEl.disabled = waitS > 0;
  quickFbGoodEl.title = tip || `Khen ${npc.name}: ${actLabel} (+${FEEDBACK_STEP} điểm RL)`;
  quickFbBadEl.title = tip || `Nhắc ${npc.name}: ${actLabel} (-${FEEDBACK_STEP} điểm RL)`;
  quickFbWaitEl.hidden = waitS <= 0;
  quickFbWaitEl.textContent = waitS > 0 ? `⏳${waitS}s` : '';
}

const prevNpcSnaps = new Map();
let snapSeeded = false;
let prevIncidentType = 'none';
let prevWolvesOut = false;

function observeVillageEvents() {
  if (!state?.npcs) return;
  const focus = world.getFocus();
  const incType = state.incident?.type || 'none';
  const wolvesNow = wolvesOut(state);

  if (snapSeeded) {
    if (incType === 'storm' && prevIncidentType !== 'storm') audio.alert('storm');
    if (wolvesNow && !prevWolvesOut) audio.alert('wolf');
  }
  prevIncidentType = incType;
  prevWolvesOut = wolvesNow;

  const aliveIds = new Set();
  for (const npc of state.npcs) {
    aliveIds.add(npc.id);
    const cur = {
      coins: coinsOf(npc),
      houseLv: houseLevel(npc),
      house2Lv: house2Level(npc),
      plotId: npc.plotId ?? null,
      hasGarden: Boolean(npc.hasGarden),
      hasHearth: Boolean(npc.hasHearth),
      hasBag: Boolean(npc.hasBag),
      hasAmulet: Boolean(npc.hasAmulet),
      hasVault: Boolean(npc.hasVault),
      rank: masteryRank(npc),
      rebirths: npc.rebirths || 0,
      relics: npc.stock?.relics || 0,
      sick: Boolean(npc.sick),
      lives: npc.lives ?? 3,
      dead: Boolean(npc.dead),
      rescuedUntil: npc.rescuedUntil || 0,
    };
    const prev = prevNpcSnaps.get(npc.id);
    prevNpcSnaps.set(npc.id, cur);
    if (!snapSeeded || !prev) continue;

    const isPriority = npc.id === lockedNpcId || npc.id === session.myAgentId;
    const dist = Math.hypot(npc.x - focus.x, npc.z - focus.z);
    const showPop = isPriority || dist < 54;
    const playSfx = isPriority || dist < 26;

    // Nhận xu
    const coinDiff = cur.coins - prev.coins;
    if (coinDiff >= 0.95) {
      const gained = Math.round(coinDiff);
      if (isPriority || (gained >= 2 && dist < 48)) {
        world.spawnPopup(npc.id, `+${gained}🪙`, 'coin', 1.75);
      }
      if (playSfx) audio.coins(gained);
    }

    // Thăng bậc nghề & chuyển sinh
    if (cur.rank > prev.rank) {
      const r = MASTERY.ranks[cur.rank];
      if (showPop && r) world.triggerReaction(npc.id, 'rank', `${r.icon} ${r.name}!`, 'rank');
      if (isPriority || dist < 46) audio.rankUp();
    }
    if (cur.rebirths > prev.rebirths) {
      if (showPop) world.triggerReaction(npc.id, 'rank', `🔁 Chuyển sinh #${cur.rebirths}!`, 'rank');
      if (isPriority || dist < 55) audio.rankUp();
    }

    // Xây dựng, nâng nhà, mua đất, chế tạo
    if (cur.houseLv > prev.houseLv) {
      if (showPop) world.triggerReaction(npc.id, 'build', `🏠 Nhà cấp ${cur.houseLv}!`, 'build');
      if (playSfx) audio.build();
    } else if (cur.house2Lv > prev.house2Lv) {
      if (showPop) world.triggerReaction(npc.id, 'build', `🏘 Nhà phụ ${cur.house2Lv}!`, 'build');
      if (playSfx) audio.build();
    } else if (prev.plotId == null && cur.plotId != null) {
      if (showPop) world.spawnPopup(npc.id, '🏡 Mua đất!', 'build');
      if (playSfx) audio.build();
    }
    if (!prev.hasGarden && cur.hasGarden) {
      if (showPop) world.spawnPopup(npc.id, '🌱 Có vườn!', 'build');
      if (playSfx) audio.build();
    }
    if (!prev.hasHearth && cur.hasHearth) {
      if (showPop) world.spawnPopup(npc.id, '🔥 Có bếp đá!', 'build');
      if (playSfx) audio.build();
    }
    if (!prev.hasBag && cur.hasBag) {
      if (showPop) world.spawnPopup(npc.id, '🎒 Túi lớn!', 'build');
      if (playSfx) audio.build();
    }
    if (!prev.hasAmulet && cur.hasAmulet) {
      if (showPop) world.spawnPopup(npc.id, '🛡 Bùa hộ mệnh!', 'build');
      if (playSfx) audio.build();
    }
    if (!prev.hasVault && cur.hasVault) {
      if (showPop) world.spawnPopup(npc.id, '🗿 Rương bảo vệ!', 'build');
      if (playSfx) audio.build();
    }

    // Cổ vật, bệnh tật, cứu hộ, mất mạng
    if (cur.relics > prev.relics) {
      if (showPop) world.spawnPopup(npc.id, '✨ Cổ vật!', 'rank');
      if (playSfx) audio.relic();
    }
    if (prev.sick && !cur.sick && !cur.dead) {
      if (showPop) world.spawnPopup(npc.id, '💊 Khỏi bệnh!', 'cure');
      if (playSfx) audio.cure();
    } else if (!prev.sick && cur.sick) {
      if (showPop) world.spawnPopup(npc.id, '🤒 Mắc bệnh!', 'bad');
      if (isPriority) audio.alert('sick');
    }
    if (cur.rescuedUntil > prev.rescuedUntil + 1) {
      if (showPop) world.spawnPopup(npc.id, '🤝 Được cứu!', 'cure');
      if (playSfx) audio.cure();
    }
    if (!cur.dead && cur.lives < prev.lives) {
      if (showPop) world.spawnPopup(npc.id, '💔 -1 mạng', 'bad');
      if (isPriority) audio.alert('death');
    } else if (!prev.dead && cur.dead && isPriority) {
      audio.alert('death');
    }
  }
  for (const id of prevNpcSnaps.keys()) if (!aliveIds.has(id)) prevNpcSnaps.delete(id);
  snapSeeded = true;
}

let workSfxTimer = 0.8;
function updateVillageAudio(dt) {
  if (!state) return;
  const focus = world.getFocus();
  const isStorm = state.incident?.type === 'storm';
  const isFog = state.incident?.type === 'fog';
  const isFlood = isDisasterActive(state, 'flood');
  const isWinter = isDisasterActive(state, 'winter');
  const isWildfire = isDisasterActive(state, 'wildfire');

  // Khoảng cách tới nguồn nước gần nhất (suối, hồ, bến nước)
  let waterDist = Infinity;
  for (const n of state.nodes || []) {
    if (n.kind === 'water') {
      const d = Math.hypot(n.x - focus.x, n.z - focus.z);
      if (d < waterDist) waterDist = d;
    }
  }
  if (state.mapId === 'valley') {
    if (Math.abs(focus.z) < 88) {
      const dStream = Math.max(0, Math.abs(focus.x - 3.2) - 4.5);
      if (dStream < waterDist) waterDist = dStream;
    }
    for (const pond of VALLEY_PONDS) {
      const dPond = Math.max(0, Math.hypot(focus.x - pond.x, focus.z - pond.z) - Math.max(pond.rx, pond.rz));
      if (dPond < waterDist) waterDist = dPond;
    }
  } else {
    const dLake = Math.max(0, Math.hypot(focus.x - 9, focus.z + 14) - 12);
    if (dLake < waterDist) waterDist = dLake;
  }
  const waterProx = Math.max(0, Math.min(1, 1 - waterDist / 28));

  // Khoảng cách tới bếp lửa đang cháy gần nhất
  let fireDist = Infinity;
  for (const f of firesAt(state)) {
    if (isStorm && f.id !== 'camp_hearth') continue;
    const d = Math.hypot(f.x - focus.x, f.z - focus.z);
    if (d < fireDist) fireDist = d;
  }
  const fireProx = Math.max(0, Math.min(1, 1 - fireDist / 22));

  audio.update({
    daylight: daylightAt(state.time),
    isStorm,
    isFlood,
    isWinter,
    isWildfire,
    waterProx,
    fireProx,
    windLevel: isFog ? 0.55 : 0.2,
    hidden: document.hidden,
  }, dt);

  // Tiếng làm việc nhẹ của nhân vật đang theo dõi (hoặc gần camera nhất)
  workSfxTimer -= dt;
  if (workSfxTimer <= 0) {
    workSfxTimer = 1.25;
    let worker = findNpc(lockedNpcId);
    let bestDist = worker ? Math.hypot(worker.x - focus.x, worker.z - focus.z) : Infinity;
    if (!worker || worker.dead || worker.phase !== 'work') {
      worker = null;
      bestDist = 18;
      for (const n of state.npcs) {
        if (n.dead || n.phase !== 'work') continue;
        const d = Math.hypot(n.x - focus.x, n.z - focus.z);
        if (d < bestDist) { bestDist = d; worker = n; }
      }
    }
    if (worker && !worker.dead && worker.phase === 'work') {
      const t = worker.task || '';
      const kind = t === 'gather_wood' ? 'wood'
        : t === 'gather_coal' ? 'coal'
        : (t === 'gather_water' || t === 'gather_marsh') ? 'water'
        : (t === 'gather_food' || t === 'gather_herbs') ? 'food'
        : t === 'build_or_garden' ? 'build'
        : null;
      if (kind) {
        const intensity = worker.id === lockedNpcId ? 0.88 : Math.max(0.25, 1 - bestDist / 20);
        audio.work(kind, intensity);
      }
    }
  }
}

function renderUi() {
  watchOwnAgent();
  observeVillageEvents();
  renderQuickFeedback();
  // Every character has its own stock: show the one being watched (else your own).
  const hudNpc = findNpc(lockedNpcId) || findNpc(session.myAgentId) || findNpc(selectedNpcId) || state.npcs[0];
  const s = hudNpc.stock || {};
  const temp = Math.round(ambientTemp(state, hudNpc.currentBiome || 'lake_camp'));
  const dirty = state.nodes.filter(n => n.kind === 'water' && isPolluted(state, n.id)).map(n => n.name);
  const disastersNow = Object.entries(DISASTER_DEFS).filter(([k]) => isDisasterActive(state, k)).map(([, d]) => `${d.icon} ${d.name}`);
  const sickTag = hudNpc.sick ? ' · 🤒 Đang bệnh' : '';
  setTextIfChanged(dayLabelEl, 'day', `Ngày ${state.day} · ${gameClock(state.time)} · 🌡${temp}°C${disastersNow.length ? ` · ${disastersNow.join(' · ')}` : ''}${dirty.length ? ` · ☣ ${dirty.join(', ')}` : ''}${sickTag}`);
  const showOwner = hudNpc.id !== session.myAgentId;
  stockOwnerEl.hidden = !showOwner;
  if (showOwner) setTextIfChanged(stockOwnerEl, 'stockOwner', `${hudNpc.name}:`);
  const gearTag = `${hudNpc.hasBag ? ` · 🎒${tripRationsCap(hudNpc)}` : ''}${hudNpc.hasAmulet ? ' · 🛡' : ''}${hudNpc.hasVault ? ' · 🗿' : ''}`;
  setTextIfChanged(stockEl, 'stock', `🪙${formatCoins(Math.floor(coinsOf(hudNpc) * 10) / 10)} · 💧${s.water ?? 0} 🍎${s.food ?? 0} 🪵${s.wood ?? 0} 🪨${s.coal ?? 0} 🌾${s.reeds ?? 0} 🌿${s.herbs ?? 0} ✨${s.relics ?? 0}${gearTag}`);
  renderRanking();
  renderNoticeBoard();
  renderClinic();
  const level = houseLevel(hudNpc), next = HOUSE_LEVELS[level];
  const cost = next ? [...Object.entries(next.cost).map(([k, v]) => `${v} ${{ wood: 'gỗ', reeds: 'lau', coal: 'than', herbs: 'thảo dược', relics: 'cổ vật' }[k] || k}`), `${next.coins} xu`].join(', ') : '';
  setTextIfChanged(shelterEl, 'shelter', `${hudNpc.plotId == null ? 'chưa có đất' : `cấp ${level}/4`}${hudNpc.plot2Id != null ? ` + nhà phụ ${house2Level(hudNpc)}/${SECOND_HOUSE_MAX}` : ''}${hudNpc.rebirths ? ` · 🔁${hudNpc.rebirths}` : ''} · chứa ${capacityOf(hudNpc)}`);
  shelterEl.title = (level ? `${HOUSE_LEVELS[level - 1].name}: ${HOUSE_LEVELS[level - 1].perk}. ` : 'Chưa có nhà. ') + (hudNpc.plotId == null ? 'Phải mua ô đất trước (6–20 xu, ô có đường đi tốt đắt hơn). ' : '') + (next ? `Cấp ${next.level} (${next.name}) cần ${cost}.` : 'Nhà đã hoàn chỉnh.') + (level >= SECOND_HOUSE.minLevel && hudNpc.plot2Id == null ? ` Có thể mua nhà phụ: ô đất + ${SECOND_HOUSE.coins} xu + 6 gỗ, 4 lau.` : '');
  setTextIfChanged(gardenEl, 'garden', hudNpc.hasGarden ? 'Có' : 'Chưa');
  setTextIfChanged(hearthEl, 'hearth', hudNpc.hasHearth ? 'Có' : 'Chưa');
  renderAlerts(hudNpc);
  if (hudAlertsEl) hudAlertsEl.hidden = forecastPillEl.hidden && wolfPillEl.hidden && revivePillEl.hidden;
  renderMaps();
  renderCrafting(hudNpc);
  renderHoverTip();
  if (setTextIfChanged(skillsToggleEl, 'skillsToggle', `Nghề: ${skillsOn(state) ? 'Bật' : 'Tắt'}`)) skillsToggleEl.setAttribute('aria-pressed', String(skillsOn(state)));

  // Speed and priority are shared values: mirror what the server says.
  if (setTextIfChanged(speedEl, 'speed', `${state.speed}×`)) {
    speedEl.setAttribute('aria-pressed', String(state.speed > 1));
  }
  if (document.activeElement !== priorityEl && priorityEl.value !== state.priority) {
    priorityEl.value = state.priority;
  }

  const incName = state.incident?.name || 'Trời yên';
  const incActive = Boolean(state.incident?.type && state.incident.type !== 'none');
  setTextIfChanged(incPillEl, 'incText', incName);
  if (uiCache.incActive !== incActive) {
    uiCache.incActive = incActive;
    incPillEl.classList.toggle('active', incActive);
  }

  rebuildLists();
  for (const npc of listedNpcs()) {
    const biomeStr = npcBiomeName(npc);
    const chipRef = chipRefs.get(npc.id);
    if (chipRef) {
      const lockStr = String(lockedNpcId === npc.id);
      if (chipRef.lastPressed !== lockStr) {
        chipRef.lastPressed = lockStr;
        chipRef.chip.setAttribute('aria-pressed', lockStr);
      }
      const chipTag = npc.dead ? '☠ Đã mất' : `${npc.sick ? '🤒 ' : ''}${'❤'.repeat(npc.lives ?? 3)} ${biomeStr}`;
      if (chipRef.lastBiome !== chipTag) {
        chipRef.lastBiome = chipTag;
        chipRef.biomeTag.textContent = chipTag;
        chipRef.chip.classList.toggle('dead', Boolean(npc.dead));
      }
    }

    const ref = detailRefs.get(npc.id);
    if (!drawerEl.hidden && ref) {
      const selStr = String(npc.id === selectedNpcId);
      if (ref.lastPressed !== selStr) {
        ref.lastPressed = selStr;
        ref.card.setAttribute('aria-pressed', selStr);
      }
      if (ref.lastBiome !== biomeStr) {
        ref.lastBiome = biomeStr;
        ref.biomeTag.textContent = biomeStr;
      }
      const h = Math.round(npc.hunger), t = Math.round(npc.thirst), e = Math.round(npc.energy), w = Math.round(npc.warmth);
      const needsKey = npc.dead ? 'dead' : `${npc.lives}:${Boolean(npc.sick)}:${h}:${t}:${e}:${w}`;
      if (ref.lastNeeds !== needsKey) {
        ref.lastNeeds = needsKey;
        if (npc.dead) {
          ref.needs.innerHTML = '<p style="margin:4px 0 0;color:#f0b8c4">☠ Đã mất mạng</p>';
        } else {
          const bar = (lbl, val) => {
            const pct = Math.max(0, Math.min(100, val));
            const cls = pct < 30 ? ' low' : pct < 55 ? ' mid' : '';
            return `<div class="need-bar-item"><div class="need-bar-lbl"><span>${lbl}</span><span>${pct}</span></div><div class="need-bar-track"><div class="need-bar-fill${cls}" style="width:${pct}%"></div></div></div>`;
          };
          ref.needs.innerHTML = `<p style="margin:3px 0 0">${livesText(npc)}${npc.sick ? ' · 🤒 Bệnh' : ''}</p><div class="need-bars">${bar('No', h)}${bar('Nước', t)}${bar('Sức', e)}${bar('Ấm', w)}</div>`;
        }
      }
      const taskStr = `${npc.activity} · ε=${npc.rl.epsilon.toFixed(2)}`;
      if (ref.lastTask !== taskStr) {
        ref.lastTask = taskStr;
        ref.task.textContent = taskStr;
      }
    }
  }

  tutorialUi?.checkState(findNpc(session.myAgentId));

  if (drawerEl.hidden) return;

  const goalText = state.finished
    ? state.outcome
    : state.milestone7
      ? state.outcome
      : session.isTutorial
        ? 'Làng tập sự riêng của bạn: trời yên, sói không săn người. Thực hành từng bước rồi về Menu chính để vào làng thật.'
        : session.mode === 'remote'
          ? 'Huấn luyện nhân vật của bạn sống sót và đóng góp cho trại qua các biến cố.'
          : 'Sống qua 7 ngày, xây nơi trú và huấn luyện NPC thích nghi biến cố.';
  setTextIfChanged(goalEl, 'goal', goalText);

  const logKey = state.log.join('\n');
  if (uiCache.logKey !== logKey) {
    uiCache.logKey = logKey;
    eventsEl.replaceChildren(
      ...state.log.map(line => {
        const item = document.createElement('li');
        item.textContent = line;
        return item;
      })
    );
  }

  renderInspector();
}

/** Sends a command to the world (server or offline) and shows the answer. */
async function runCommand(cmd) {
  const result = await session.send(cmd);
  state = session.state;
  if (result.message) setMessage(result.message);
  renderUi();
  return result;
}

function loop(now) {
  // Schedule the next frame first: one error in a frame must not freeze the whole game.
  requestAnimationFrame(loop);
  const rawDt = last ? (now - last) / 1000 : 0;
  const dt = last ? Math.min(rawDt, 0.08) : 0;
  last = now;
  if (rawDt > 0 && rawDt < 0.5) {
    fpsFrames++;
    fpsElapsed += rawDt;
    if (fpsElapsed >= 0.5) {
      currentFps = Math.round(fpsFrames / fpsElapsed);
      avgFrameMs = (fpsElapsed / fpsFrames) * 1000;
      const stats = world.getStats();
      fpsBadgeEl.textContent = `${currentFps} FPS · ${stats.calls} draws`;
      fpsFrames = 0;
      fpsElapsed = 0;
    }
  }
  if (!document.hidden) {
    const fwd =
      Number(keys.has('KeyW') || keys.has('ArrowUp') || touches.has('up')) -
      Number(keys.has('KeyS') || keys.has('ArrowDown') || touches.has('down'));
    const right =
      Number(keys.has('KeyD') || keys.has('ArrowRight') || touches.has('right')) -
      Number(keys.has('KeyA') || keys.has('ArrowLeft') || touches.has('left'));
    if (firstPersonActive) {
      if (fwd || right) world.turnFirstPerson(right, fwd, dt || 0.016);
    } else if (fwd || right) {
      if (lockedNpcId !== null) unlockCamera(false);
      else clearBiomePressed();
      if (viewLabelEl.textContent !== 'Camera tự do') updateCamHeader('Camera tự do');
      world.panCamera(fwd, right, dt || 0.016);
      tutorialUi?.emit('camera:move');
    }
  }

  session.tick(dt);
  state = session.state;

  world.render(state, dt);
  updateVillageAudio(dt);
  if (firstPersonActive) drawFpvCompass();
  uiTime += rawDt; // real time, so the HUD stays fresh even on slow devices
  if (uiTime > 0.25) {
    renderUi();
    uiTime = 0;
  }
  if (messageTime && now > messageTime) {
    messageTime = 0;
    hintEl.classList.remove('visible');
    hintEl.textContent = firstPersonActive
      ? 'Góc nhìn thứ 1: Kéo chuột hoặc WASD quay đầu nhìn quanh · Nháy đúp hoặc bấm R nhìn thẳng · V hoặc Esc về góc nhìn trên cao'
      : DEFAULT_HINT;
  }
}

addEventListener('keydown', event => {
  if (event.code === 'Escape' && !event.repeat) {
    if (tutorialUi?.isMenuOpen()) tutorialUi.closeMenu();
    else if (sysMenuEl && !sysMenuEl.hidden) setSysMenuOpen(false);
    else if (!deathEl.hidden) $('#death-later').click();
    else if (!bigmapEl.hidden) setBigMapOpen(false);
    else if (firstPersonActive) setFirstPersonMode(false);
    else if (lockedNpcId !== null) unlockCamera();
    else if (!drawerEl.hidden) setDrawerOpen(false);
    else if (!villagePanelEl.hidden) setVillageOpen(false);
    return;
  }
  if (event.target instanceof HTMLSelectElement || event.target instanceof HTMLInputElement) return;
  if (['KeyW', 'KeyA', 'KeyS', 'KeyD', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(event.code)) {
    event.preventDefault();
  }
  if (event.code === 'KeyM' && !event.repeat && !event.ctrlKey && !event.altKey && !event.metaKey) {
    const muted = audio.toggleMute();
    syncAudioUi();
    setMessage(muted ? '🔇 Đã tắt âm thanh.' : '🔊 Đã bật âm thanh.');
    return;
  }
  if (event.code === 'KeyV' && !event.repeat && !event.ctrlKey && !event.altKey && !event.metaKey) {
    event.preventDefault();
    setFirstPersonMode(!firstPersonActive);
    return;
  }
  if (event.code === 'KeyR' && !event.repeat && firstPersonActive && !event.ctrlKey && !event.altKey && !event.metaKey) {
    world.recenterFirstPerson();
    return;
  }
  keys.add(event.code);
});
addEventListener('keyup', event => keys.delete(event.code));
addEventListener('blur', () => {
  keys.clear();
  touches.clear();
});

for (const button of document.querySelectorAll('[data-hold]')) {
  button.addEventListener('pointerdown', event => {
    button.setPointerCapture(event.pointerId);
    touches.add(button.dataset.hold);
  });
  for (const name of ['pointerup', 'pointercancel', 'lostpointercapture']) {
    button.addEventListener(name, () => touches.delete(button.dataset.hold));
  }
}

for (const btn of document.querySelectorAll('[data-cam]')) {
  const [, camId] = btn.dataset.cam.split(':');
  if (mapId === 'valley' && camId && camBiomeNameById[camId]) btn.textContent = camBiomeNameById[camId];
  btn.addEventListener('click', () => {
    if (camId) {
      focusBiome(camId);
      tutorialUi?.emit('camera:biome');
    }
  });
}

unlockCamBtn.addEventListener('click', () => unlockCamera());
fpvToggleEl.addEventListener('click', () => setFirstPersonMode(!firstPersonActive));
minimapEl.addEventListener('click', () => setBigMapOpen(true));
$('#bigmap-close').addEventListener('click', () => setBigMapOpen(false));
bigmapEl.addEventListener('click', event => { if (event.target === bigmapEl) setBigMapOpen(false); });
bigmapCanvasEl.addEventListener('click', event => {
  const p = mapToWorld(bigmapCanvasEl, event.clientX, event.clientY);
  lockedNpcId = null;
  clearBiomePressed();
  world.setCameraTarget({ mode: 'point', x: p.x, z: p.z });
  if (firstPersonActive) syncFirstPersonUi(false);
  updateCamHeader('Camera tự do · bản đồ');
  setBigMapOpen(false);
  renderUi();
});
$('#tab-map').addEventListener('click', () => setMapTab('map'));
$('#tab-craft').addEventListener('click', () => setMapTab('craft'));
$('#map-panel-min').addEventListener('click', () => { setMapPanelMin(!mapPanelEl.classList.contains('min')); renderUi(); });
forecastPillEl.addEventListener('click', () => {
  const site = state.forecast?.site;
  if (!site) return;
  lockedNpcId = null;
  world.setCameraTarget({ mode: 'point', x: site.x, z: site.z });
  updateCamHeader(`Camera tự do · sắp đá lở ở ${site.name}`);
  renderUi();
});
if (matchMedia('(max-width: 860px)').matches) setMapPanelMin(true);
drawerToggleEl.addEventListener('click', () => setDrawerOpen(drawerEl.hidden));
villageToggleEl.addEventListener('click', () => setVillageOpen(villagePanelEl.hidden, activeVillageTab));
$('#village-close').addEventListener('click', () => setVillageOpen(false));
boardToggleEl.addEventListener('click', () => setVillageOpen(true, 'board'));
clinicToggleEl.addEventListener('click', () => setVillageOpen(true, 'clinic'));
clinicPanelEl.addEventListener('click', e => {
  const clinicBtn = e.target.closest('[data-clinic-id]');
  if (clinicBtn) {
    runCommand({ type: 'clinic', reqId: Number(clinicBtn.dataset.clinicId), accept: clinicBtn.dataset.clinicAccept === '1' });
    return;
  }
  const plotBtn = e.target.closest('[data-focus-plot]');
  if (plotBtn) {
    const p = plotsAt(state)[Number(plotBtn.dataset.focusPlot)];
    if (p) {
      lockedNpcId = null;
      clearBiomePressed();
      world.setCameraTarget({ mode: 'point', x: p.x, z: p.z });
      setClinicOpen(false);
    }
    return;
  }
  const npcBtn = e.target.closest('[data-focus-npc]');
  if (npcBtn) {
    const id = Number(npcBtn.dataset.focusNpc);
    const n = findNpc(id);
    if (n) {
      if (canWatch(id)) lockCameraOnNpc(id);
      else { lockedNpcId = null; clearBiomePressed(); world.setCameraTarget({ mode: 'point', x: n.x, z: n.z }); }
      setClinicOpen(false);
    }
  }
});
$('#board-focus').addEventListener('click', () => {
  lockedNpcId = null;
  clearBiomePressed();
  const board=noticeBoardAt(state);
  world.setCameraTarget({ mode: 'point', x: board.x, z: board.z });
  updateCamHeader('Camera tự do · Bảng ủy thác');
  renderUi();
});
rankToggleEl.addEventListener('click', () => setVillageOpen(true, 'rank'));
$('#drawer-close').addEventListener('click', () => setDrawerOpen(false));
$('#map-in').addEventListener('click', () => world.changeZoom(0.8));
$('#map-out').addEventListener('click', () => world.changeZoom(1.25));

speedEl.addEventListener('click', () => {
  const next = SPEED_STEPS[(SPEED_STEPS.indexOf(state.speed) + 1) % SPEED_STEPS.length];
  runCommand({ type: 'speed', value: next });
});

priorityEl.addEventListener('change', event => {
  runCommand({ type: 'priority', value: event.target.value });
});
priorityEl.value = state.priority;

$('#trigger-incident').addEventListener('click', () => {
  runCommand({ type: 'incident', value: $('#incident-select').value });
});
$('#trigger-disaster').addEventListener('click', () => {
  runCommand({ type: 'disaster', value: $('#disaster-select').value });
});

$('#beacon-btn').addEventListener('click', () => {
  const locked = findNpc(lockedNpcId);
  const targetPos = locked || world.getFocus();
  runCommand({ type: 'beacon', x: targetPos.x, z: targetPos.z });
});

async function sendFeedback(sign, { npcId: overrideNpcId = null, action: overrideAction = null } = {}) {
  audio.unlock();
  const npcId = overrideNpcId ?? inspectedNpcId ?? selectedNpcId;
  const action = overrideAction || feedbackActionEl.value;
  const result = await runCommand({ type: 'feedback', npc: npcId, action, sign });
  if (result.ok) {
    session.feedbackReadyAt = Date.now() + session.feedbackCooldownMs;
    tutorialUi?.emit('feedback:sent');
    if (sign > 0) {
      audio.praise();
      world.triggerReaction(npcId, 'praise', `👍 +${FEEDBACK_STEP}`);
    } else {
      audio.warn();
      world.triggerReaction(npcId, 'warn', `⚠️ -${FEEDBACK_STEP}`);
    }
  } else {
    const wait = /Chờ (\d+)/.exec(result.message || '');
    if (wait) session.feedbackReadyAt = Date.now() + Number(wait[1]) * 1000;
  }
  renderUi();
}
feedbackGoodEl.addEventListener('click', () => sendFeedback(1));
feedbackBadEl.addEventListener('click', () => sendFeedback(-1));
quickFbGoodEl.addEventListener('click', () => {
  const npc = quickFeedbackTarget();
  if (npc) sendFeedback(1, { npcId: npc.id, action: quickFeedbackActionFor(npc) });
});
quickFbBadEl.addEventListener('click', () => {
  const npc = quickFeedbackTarget();
  if (npc) sendFeedback(-1, { npcId: npc.id, action: quickFeedbackActionFor(npc) });
});

// Incident pill: fly the camera to where the trouble is (or show the danger zones one by one).
incPillEl.addEventListener('click', () => {
  const inc = state.incident?.type || 'none';
  let spot;
  let label;
  if (inc === 'rockslide') {
    spot = rockslideSite(state) || ROCKSLIDE_BLOCK;
    label = `Đá lở chặn ${spot.name || 'đường'}`;
  } else if (inc === 'drought') {
    focusBiome('lake_camp');
    setMessage('Hạn hán: mạch nước ở trại gần cạn.');
    return;
  } else {
    const allHazards = hazardsAt(state);
    const grown = allHazards.filter(h => hazardRadius(state, h) > h.radius * 1.05);
    const list = grown.length ? grown : allHazards;
    if (!list.length) {
      focusBiome('lake_camp');
      setMessage('Hiện chưa có vùng nguy hiểm cụ thể trên bản đồ.');
      return;
    }
    const h = list[pillHazardIndex++ % list.length];
    spot = h;
    label = `${h.name} (bán kính ${hazardRadius(state, h).toFixed(1)} m${grown.length ? ', đang lan rộng' : ''})`;
  }
  lockedNpcId = null;
  world.setCameraTarget({ mode: 'point', x: spot.x, z: spot.z });
  updateCamHeader(`Camera tự do · ${label}`);
  setMessage(`Vùng nguy hiểm: ${label}`);
  renderUi();
});

$('#restart').addEventListener('click', async () => {
  if (session.mode === 'remote' && !confirm('Bắt đầu ván mới cho TẤT CẢ người chơi? (Mọi nhân vật, cả của người chơi, sẽ mất trí nhớ RL)')) return;
  const result = await runCommand({ type: 'restart' });
  if (!result.ok) return;
  prevNpcSnaps.clear();
  snapSeeded = false;
  if (session.myAgentId != null) lockCameraOnNpc(session.myAgentId, { quiet: true });
  else {
    unlockCamera();
    focusBiome('lake_camp');
  }
});

skillsToggleEl.addEventListener('click', () => runCommand({ type: 'skills', value: !skillsOn(state) }));

$('#reset-rl').addEventListener('click', () => {
  if (session.mode === 'remote' && !confirm('Xóa trí nhớ RL của MỌI nhân vật, kể cả của người chơi?')) return;
  runCommand({ type: 'resetRL' });
});

window.__GAME__ = {
  getState: () => state,
  session,
  world,
  audio,
  ACTION_LABELS,
  getPerf: () => ({ fps: currentFps, avgFrameMs: Number(avgFrameMs.toFixed(2)), ...world.getStats() }),
  lockCameraOnNpc,
  unlockCamera,
  setFirstPersonMode,
  setDrawerOpen,
  get tutorial() { return tutorialUi; },
};

updateCamHeader('Camera tự do');
uiReady = true;
renderUi();
if (session.isAdmin) DEFAULT_HINT = 'WASD di chuyển camera · Bấm vào bất kỳ nhân vật nào để quan sát · Kéo chuột xoay · Lăn chuột zoom';
hintEl.textContent = DEFAULT_HINT;
// Online: start by watching your own character (the admin account has none: it starts at the camp).
if (session.isObserver) {
  setMessage(`Chào quản trị viên ${session.account?.name || ''}! Bấm vào bất kỳ nhân vật nào (hoặc danh sách bên dưới) để quan sát.`);
} else if (session.isTutorial && session.myAgentId != null) {
  lockCameraOnNpc(session.myAgentId, { quiet: true });
  setMessage(`Chào ${loggedUser?.name || 'bạn'}! Đây là làng tập sự riêng — trời yên, sói không săn. Làm theo thẻ hướng dẫn để làm quen nhé.`);
} else if (session.myAgentId != null) {
  lockCameraOnNpc(session.myAgentId, { quiet: true });
  setMessage(`Chào ${session.account?.name || 'bạn'}! Đây là nhân vật của bạn (vòng xanh). Bấm 👍 Khen / ⚠️ Nhắc ngay bên dưới để dạy nó.`);
}
if (session.isTutorial) {
  const tutBtn = $('#tutorial-toggle');
  if (tutBtn) tutBtn.hidden = false;
  tutorialUi = createTutorialUi({
    isOnline: () => session.myAgentId != null,
    onCompleteSound: kind => {
      if (kind === 'finish') audio.rankUp();
      else audio.praise();
    },
    onStepChange: stepId => {
      session.setTutorialStep?.(stepId);
      if (uiReady) renderUi();
    },
    onGoToMenu: () => goToMenu('play'),
  });
} else {
  const sysTutBtn = $('#sys-tutorial-btn');
  if (sysTutBtn) {
    const p = loadTutorialProgress();
    const chs = tutorialChapters(p, true);
    const done = chs.reduce((a, c) => a + c.done, 0);
    const total = chs.reduce((a, c) => a + c.total, 0);
    sysTutBtn.hidden = false;
    sysTutBtn.textContent = p.finished ? '❓ Hướng dẫn người mới' : `❓ Hướng dẫn người mới (${done}/${total})`;
    sysTutBtn.addEventListener('click', () => goToMenu('tutorial'));
  }
}
requestAnimationFrame(loop);
