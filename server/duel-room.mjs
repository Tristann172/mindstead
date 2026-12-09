// Đấu Làng (1 đấu 1): ghép cặp, chạy các trận riêng, bảng xếp hạng Elo, xem lại trận và chế độ khán giả.
//
// Kết nối: WebSocket tới /duel (cần đăng nhập như /ws). Tin đầu tiên:
//   { t: 'hello', vsBot?: true, code?: 'ABC123', watch?: 'ABC123', style?: 'balanced' | 'greedy' | 'aggressive', card?: CARD_IDS }
//   - vsBot: chơi ngay với máy.
//   - code: hai người nhập cùng mã thì vào cùng trận (chơi với bạn).
//   - watch: vào xem một trận đang diễn ra theo mã phòng (chỉ nhận state, không điều khiển).
//   - không có gì: vào hàng chờ, ghép với người tiếp theo.
// Máy chủ gửi:
//   { t: 'waiting', code? }                                     đang chờ đối thủ
//   { t: 'start', you: { team, spectator? }, code, map, nodes, rules, state }  trận bắt đầu
//   { t: 'state', state }                                       10 lần mỗi giây
//   { t: 'ack', id, ok, message }                               trả lời lệnh
//   { t: 'opponentLeft' }                                       đối thủ rời trận, máy chơi thay
//   { t: 'finished', replayId, eloChanges, progress, awards }   kết quả lưu bảng xếp hạng & mã xem lại;
//       progress[team] = { xpGained, xp, level, rank, leveledUp, levelXp, nextLevelXp, streak, bestStreak, awards } (null với máy)
//       awards[team] = [{ id, name, desc }] danh hiệu cuối trận (xem AWARDS trong shared/duel.mjs)
//   { t: 'error', message }                                     lỗi ghép/xem phòng
// Client gửi:
//   { t: 'input', mx, mz }                                      hướng đi của Thủ lĩnh (gửi khi đổi hướng, tối đa ~20 lần/giây)
//   { t: 'cmd', id, cmd: { type: 'build' | 'order' | 'trap' | 'barricade' | 'surrender', ... } }
import { existsSync, mkdirSync, readFileSync, unlinkSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import {
  createDuel, stepDuel, botThink, applyDuelCommand, sanitizeDuelCommand, duelPublicState,
  DUEL_MAP, DUEL_NODES, TICK_SECONDS, MATCH_SECONDS, WIN_POINTS, HOUSE_LEVELS, POINTS,
  HELPER_ORDERS, ORDER_LABELS, DAY_LENGTH, NIGHT_FROM, CARD_IDS,
} from '../shared/duel.mjs';
import { loadDuelBrain, createAutoController } from '../shared/duel-brain.mjs';
import {
  newHeroBrain, loadHeroBrain, saveHeroBrain, cloneHeroBrain,
  createHeroController, trainHeroBrainOneMatch, HERO_ACTIONS,
} from '../shared/duel-hero-brain.mjs';

const TICK_MS = TICK_SECONDS * 1000;
const STATE_MS = 100;
const BOT_THINK_MS = 250;
const CLOSE_AFTER_FINISH_MS = 60_000;
const RATE_WINDOW_MS = 10_000;
const RATE_MAX = 400; // input được gửi thường xuyên
const BOT_STYLES = ['balanced', 'greedy', 'aggressive'];
const BOT_ELO = { balanced: 980, greedy: 960, aggressive: 1020 };
const CODE_RE = /^[A-Za-z0-9]{3,12}$/;
const REPLAY_ID_RE = /^[A-Za-z0-9_-]{3,48}$/;
const CODE_CHARS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const REPLAY_INTERVAL = 0.5; // ghi state 2 Hz
const MAX_REPLAYS = 50;
const START_ELO = 1000;
const FEEDBACK_COOLDOWN_MS = 1500;
const MAX_TRAIN_MATCHES = 30;
const TRAIN_OPP_STYLES = ['mixed', 'balanced', 'greedy', 'aggressive'];
const TRAIN_FOCUS_STYLES = ['balanced', 'greedy', 'aggressive'];

function safeUserFileKey(id) {
  return String(id).replace(/[^A-Za-z0-9_-]/g, '_');
}

function mergeTopActions(prevCounts = {}, addCounts = {}) {
  const merged = { ...prevCounts };
  for (const [k, v] of Object.entries(addCounts || {})) {
    if (!HERO_ACTIONS.includes(k)) continue;
    merged[k] = (merged[k] || 0) + (Number(v) || 0);
  }
  return merged;
}

function computeTopActions(counts = {}) {
  return Object.entries(counts)
    .filter(([k, v]) => HERO_ACTIONS.includes(k) && v > 0)
    .sort((a, b) => b[1] - a[1])
    .slice(0, 3)
    .map(([k]) => k);
}

const RULES = { matchSeconds: MATCH_SECONDS, winPoints: WIN_POINTS, houseLevels: HOUSE_LEVELS, points: POINTS, orders: HELPER_ORDERS, orderLabels: ORDER_LABELS, dayLength: DAY_LENGTH, nightFrom: NIGHT_FROM };

function sanitizeCard(card) {
  return typeof card === 'string' && CARD_IDS.includes(card) ? card : undefined;
}

// Cấp bậc người chơi: kinh nghiệm cộng sau mỗi trận (kể cả thua), để ai chơi nhiều cũng thấy mình tiến lên.
export const RANKS = ['Tân binh', 'Trưởng xóm', 'Trưởng thôn', 'Lý trưởng', 'Chánh tổng', 'Tri huyện', 'Tri phủ', 'Tuần phủ', 'Tổng đốc', 'Thượng thư'];
export const LEVEL_XP = [0, 100, 250, 450, 700, 1000, 1400, 1900, 2500, 3200]; // sau cấp 10: mỗi cấp thêm 800
export const XP = { win: 60, draw: 35, loss: 20, award: 15, chest: 5, pvpMult: 1.5, streakBonus: 10, streakCap: 5 };

export function levelOf(xp) {
  let level = 1;
  while (xp >= (LEVEL_XP[level] ?? LEVEL_XP.at(-1) + 800 * (level - LEVEL_XP.length + 1))) level += 1;
  return level;
}
const rankOf = level => RANKS[Math.min(RANKS.length, level) - 1];
const xpForLevel = level => LEVEL_XP[level - 1] ?? LEVEL_XP.at(-1) + 800 * (level - LEVEL_XP.length);

/**
 * Kinh nghiệm một trận: thắng/hoà/thua + mỗi danh hiệu + mỗi rương; thắng liên tiếp được thưởng thêm.
 * Trả về số kinh nghiệm cộng thêm (đã cập nhật rec.xp, rec.streak, rec.bestStreak).
 */
export function grantXp(rec, { result, awards = 0, chests = 0, pvp = false }) {
  if (result === 1) rec.streak = (rec.streak || 0) + 1; else rec.streak = 0;
  rec.bestStreak = Math.max(rec.bestStreak || 0, rec.streak);
  let gain = (result === 1 ? XP.win : result === 0.5 ? XP.draw : XP.loss) + awards * XP.award + chests * XP.chest;
  if (result === 1 && rec.streak > 1) gain += XP.streakBonus * Math.min(XP.streakCap, rec.streak - 1);
  if (pvp) gain = Math.round(gain * XP.pvpMult);
  const before = levelOf(rec.xp || 0);
  rec.xp = (rec.xp || 0) + gain;
  rec.level = levelOf(rec.xp);
  rec.rank = rankOf(rec.level);
  return { xpGained: gain, xp: rec.xp, level: rec.level, rank: rec.rank, leveledUp: rec.level > before, nextLevelXp: xpForLevel(rec.level + 1), levelXp: xpForLevel(rec.level), streak: rec.streak, bestStreak: rec.bestStreak };
}

/**
 * Não Phụ tá đủ giỏi để dùng chưa: kết quả chấm (tools/duel-train.mjs ghi vào file) cho thấy Tự quyết bằng não
 * thắng kịch bản ít nhất ngang Tự quyết bằng luật đơn giản. Đặt DUEL_BRAIN=force để luôn dùng não (thử nghiệm).
 */
export function brainGoodEnough(ev) {
  if (process.env.DUEL_BRAIN === 'force') return true;
  if (process.env.DUEL_BRAIN === 'off') return false;
  if (!ev || !ev.matches) return false;
  return ev.brainWins + ev.brainDraws / 2 >= ev.rulesWins + ev.rulesDraws / 2;
}

function eloDelta(ratingA, ratingB, scoreA, kFactor) {
  const expected = 1 / (1 + 10 ** ((ratingB - ratingA) / 400));
  return Math.round(kFactor * (scoreA - expected));
}

export class DuelRooms {
  constructor(opts = {}) {
    this.dataDir = opts.dataDir || null;
    this.brainFile = opts.brainFile || (this.dataDir ? join(this.dataDir, 'duel-brain.json') : null);
    this.heroBrainFile = opts.heroBrainFile || (this.dataDir ? join(this.dataDir, 'duel-hero-brain.json') : null);
    this.heroBrainsDir = this.dataDir ? join(this.dataDir, 'duel-hero-brains') : null;
    this.villageProfileFn = typeof opts.villageProfileFn === 'function' ? opts.villageProfileFn : null;
    this.ladderFile = this.dataDir ? join(this.dataDir, 'duel-ladder.json') : null;
    this.replaysDir = this.dataDir ? join(this.dataDir, 'duel-replays') : null;
    this.matches = new Set();
    this.liveByCode = new Map(); // mã phòng trận đang chạy → match
    this.waiting = null; // { socket, user, card } trong hàng chờ chung
    this.byCode = new Map(); // mã chờ ghép → { socket, user, card }
    this.sockets = new Map(); // socket → { user, match, team, spectator, rate }
    this.nextId = 1;
    this.timers = [];
    this.brain = opts.brain ?? null;
    // Chỉ dùng não Phụ tá khi nó đã được chấm và không thua luật đơn giản (xem brainGoodEnough). Não truyền thẳng vào (test) thì dùng luôn.
    this.brainInUse = Boolean(opts.brain);
    this.brainMeta = null;
    this.baseHeroBrain = opts.baseHeroBrain ?? null;
    this.heroBrains = new Map(); // userId → { brain, meta }
    this.heroTrainJobs = new Map(); // userId → { running, mode, done, total, wins, draws, scoreSum, oppStyle, startedAt, finishedAt, error }
    this.feedbackCooldowns = new Map(); // userId → timestamp ms
    this.ladder = new Map(); // userId → { id, name, elo, wins, losses, draws, games, pvpGames, lastPlayed }
    this.replayIndex = []; // danh sách tối đa MAX_REPLAYS trận gần nhất (mới nhất trước)
    this.replayMemory = new Map(); // chỉ dùng khi không có dataDir (test trong bộ nhớ)
    if (!this.brain && this.brainFile) this.loadBrainFromDisk(this.brainFile);
    if (!this.baseHeroBrain && this.heroBrainFile) this.loadBaseHeroBrainFromDisk(this.heroBrainFile);
    if (this.dataDir) {
      this.loadLadderFromDisk();
      this.loadReplayIndexFromDisk();
    }
  }

  loadBrainFromDisk(filePath) {
    try {
      if (!existsSync(filePath)) return false;
      const raw = JSON.parse(readFileSync(filePath, 'utf8'));
      const loaded = loadDuelBrain(raw);
      if (loaded) {
        this.brain = loaded;
        this.brainMeta = { trainedMatches: raw.trainedMatches || 0, savedAt: raw.savedAt || null, eval: raw.eval || null };
        this.brainInUse = brainGoodEnough(raw.eval);
        console.log(`[duel] Đã nạp não AI Phụ tá (${raw.trainedMatches || '?'} trận luyện) từ ${filePath}. ${this.brainInUse ? 'Dùng não cho Phụ tá Tự quyết.' : 'Não chưa giỏi bằng luật đơn giản (hoặc chưa được chấm), Phụ tá Tự quyết tạm dùng luật đơn giản.'}`);
        return true;
      }
      console.warn(`[duel] Não AI ở ${filePath} không tương thích phiên bản, dùng luật mặc định.`);
    } catch (err) {
      console.warn(`[duel] Không đọc được não AI ở ${filePath}: ${err.message}`);
    }
    return false;
  }

  loadBaseHeroBrainFromDisk(filePath) {
    try {
      if (!existsSync(filePath)) return false;
      const raw = JSON.parse(readFileSync(filePath, 'utf8'));
      const loaded = loadHeroBrain(raw);
      if (loaded) {
        this.baseHeroBrain = loaded;
        console.log(`[duel] Đã nạp bản mẫu não Người quản lý (${raw.trainedMatches || '?'} trận luyện) từ ${filePath}`);
        return true;
      }
      console.warn(`[duel] Bản mẫu não Người quản lý ở ${filePath} không tương thích phiên bản.`);
    } catch (err) {
      console.warn(`[duel] Không đọc được bản mẫu não Người quản lý ở ${filePath}: ${err.message}`);
    }
    return false;
  }

  getOrCreateHeroBrain(user) {
    const key = String(user.id);
    const cached = this.heroBrains.get(key);
    if (cached) {
      cached.meta.name = user.name || cached.meta.name;
      return cached;
    }
    if (this.heroBrainsDir) {
      const file = join(this.heroBrainsDir, `${safeUserFileKey(key)}.json`);
      if (existsSync(file)) {
        try {
          const raw = JSON.parse(readFileSync(file, 'utf8'));
          const loaded = loadHeroBrain(raw);
          if (loaded) {
            const entry = {
              brain: loaded,
              meta: {
                userId: user.id,
                name: user.name || raw.name || '',
                trainedMatches: raw.trainedMatches || 0,
                liveMatches: raw.liveMatches || 0,
                liveWins: raw.liveWins || 0,
                liveLosses: raw.liveLosses || 0,
                lossesLearned: raw.lossesLearned || 0,
                helperCommands: raw.helperCommands || 0,
                imitations: raw.imitations || 0,
                feedbacks: raw.feedbacks || 0,
                trainSteps: loaded.trainSteps || raw.trainSteps || 0,
                squadTrainSteps: loaded.squadBrain?.trainSteps || raw.squadTrainSteps || 0,
                recentWinRate: raw.recentWinRate ?? null,
                lastWins: raw.lastWins || 0,
                lastMatches: raw.lastMatches || 0,
                lastLesson: raw.lastLesson || null,
                actionCounts: raw.actionCounts || {},
                villageSync: raw.villageSync || null,
                createdAt: raw.createdAt || new Date().toISOString(),
                updatedAt: raw.updatedAt || new Date().toISOString(),
              },
            };
            this.heroBrains.set(key, entry);
            return entry;
          }
        } catch (err) {
          console.warn(`[duel] Không đọc được não Quản lý của ${user.name}: ${err.message}`);
        }
      }
    }
    const brain = this.baseHeroBrain ? cloneHeroBrain(this.baseHeroBrain) : newHeroBrain();
    const nowIso = new Date().toISOString();
    const entry = {
      brain,
      meta: {
        userId: user.id,
        name: user.name || '',
        trainedMatches: 0,
        liveMatches: 0,
        liveWins: 0,
        liveLosses: 0,
        lossesLearned: 0,
        helperCommands: 0,
        imitations: 0,
        feedbacks: 0,
        trainSteps: brain.trainSteps || 0,
        squadTrainSteps: brain.squadBrain?.trainSteps || 0,
        recentWinRate: null,
        lastWins: 0,
        lastMatches: 0,
        lastLesson: null,
        actionCounts: {},
        villageSync: null,
        createdAt: nowIso,
        updatedAt: nowIso,
      },
    };
    this.heroBrains.set(key, entry);
    return entry;
  }

  saveUserHeroBrain(userId) {
    if (!this.heroBrainsDir) return false;
    const key = String(userId);
    const entry = this.heroBrains.get(key);
    if (!entry) return false;
    try {
      mkdirSync(this.heroBrainsDir, { recursive: true });
      entry.meta.trainSteps = entry.brain.trainSteps || entry.meta.trainSteps || 0;
      entry.meta.squadTrainSteps = entry.brain.squadBrain?.trainSteps || entry.meta.squadTrainSteps || 0;
      entry.meta.updatedAt = new Date().toISOString();
      const payload = saveHeroBrain(entry.brain, entry.meta);
      writeFileSync(join(this.heroBrainsDir, `${safeUserFileKey(key)}.json`), JSON.stringify(payload));
      return true;
    } catch (err) {
      console.warn(`[duel] Không lưu được não Quản lý của #${key}: ${err.message}`);
      return false;
    }
  }

  getHeroBrainInfo(user) {
    const entry = this.getOrCreateHeroBrain(user);
    const key = String(user.id);
    const job = this.heroTrainJobs.get(key) || null;
    const village = this.villageProfileFn ? this.villageProfileFn(user.id) : null;
    const m = entry.meta;
    return {
      summary: {
        trainedMatches: m.trainedMatches || 0,
        liveMatches: m.liveMatches || 0,
        liveWins: m.liveWins || 0,
        liveLosses: m.liveLosses || 0,
        lossesLearned: m.lossesLearned || 0,
        helperCommands: m.helperCommands || 0,
        imitations: m.imitations || 0,
        feedbacks: m.feedbacks || 0,
        trainSteps: entry.brain.trainSteps || m.trainSteps || 0,
        squadTrainSteps: entry.brain.squadBrain?.trainSteps || m.squadTrainSteps || 0,
        recentWinRate: m.recentWinRate,
        lastWins: m.lastWins || 0,
        lastMatches: m.lastMatches || 0,
        lastLesson: m.lastLesson || null,
        topActions: computeTopActions(m.actionCounts),
        villageSync: m.villageSync || null,
        updatedAt: m.updatedAt || null,
      },
      village,
      hasBaseTemplate: Boolean(this.baseHeroBrain),
      training: job ? {
        running: job.running,
        mode: job.mode,
        done: job.done,
        total: job.total,
        wins: job.wins,
        draws: job.draws,
        avgScore: job.done ? Math.round(job.scoreSum / job.done) : 0,
        oppStyle: job.oppStyle,
        error: job.error || null,
      } : { running: false, mode: null, done: 0, total: 0, wins: 0, draws: 0, avgScore: 0, oppStyle: null, error: null },
    };
  }

  startHeroTraining(user, opts = {}) {
    const key = String(user.id);
    const existing = this.heroTrainJobs.get(key);
    if (existing?.running) return { ok: false, message: 'Não Quản lý của bạn đang trong phiên tập rồi.', info: this.getHeroBrainInfo(user) };

    const entry = this.getOrCreateHeroBrain(user);
    const mode = opts.mode === 'sync' ? 'sync' : 'train';
    const matches = Math.max(1, Math.min(MAX_TRAIN_MATCHES, Math.round(Number(opts.matches) || 10)));
    const oppStyle = TRAIN_OPP_STYLES.includes(opts.oppStyle) ? opts.oppStyle : 'mixed';
    const focusStyle = TRAIN_FOCUS_STYLES.includes(opts.focusStyle)
      ? opts.focusStyle
      : (entry.meta.villageSync?.preferredStyle || 'balanced');
    const card = sanitizeCard(opts.card) || entry.meta.villageSync?.recommendedCard || null;
    const learnMultiplier = opts.learnMultiplier || entry.meta.villageSync?.learnMultiplier || 1;
    const demoShare = opts.demoShare ?? (mode === 'sync' ? 0.6 : entry.meta.trainedMatches < 5 ? 0.35 : 0.15);

    const job = {
      running: true,
      mode,
      done: 0,
      total: matches,
      wins: 0,
      draws: 0,
      losses: 0,
      helperCommands: 0,
      lastLesson: null,
      scoreSum: 0,
      oppStyle,
      focusStyle,
      card,
      seed: (Date.now() ^ (Math.random() * 1e9)) >>> 0,
      startedAt: Date.now(),
      finishedAt: 0,
      error: null,
      actionCounts: {},
      villageMeta: opts.villageMeta || null,
    };
    this.heroTrainJobs.set(key, job);

    const runNext = () => {
      if (!job.running) return;
      try {
        const res = trainHeroBrainOneMatch(entry.brain, {
          matchIndex: job.done,
          totalMatches: job.total,
          seed: job.seed,
          helperBrain: this.brain,
          oppStyle: job.oppStyle,
          card: job.card,
          teacherStyle: job.focusStyle,
          demoShare,
          imitateSteps: mode === 'sync' ? 50 : 35,
          learnMultiplier,
        });
        job.done += 1;
        if (res.won) job.wins += 1;
        else if (res.draw) job.draws += 1;
        else job.losses += 1;
        job.helperCommands += res.helperCommands || 0;
        if (res.lost && res.lesson) job.lastLesson = res.lesson;
        else if (!job.lastLesson && res.lesson) job.lastLesson = res.lesson;
        job.scoreSum += res.score;
        job.actionCounts = mergeTopActions(job.actionCounts, res.actionCounts);

        if (job.done < job.total) {
          setImmediate(runNext);
          return;
        }

        job.running = false;
        job.finishedAt = Date.now();
        entry.meta.trainedMatches = (entry.meta.trainedMatches || 0) + job.done;
        entry.meta.lossesLearned = (entry.meta.lossesLearned || 0) + job.losses;
        entry.meta.helperCommands = (entry.meta.helperCommands || 0) + job.helperCommands;
        entry.meta.trainSteps = entry.brain.trainSteps || 0;
        entry.meta.squadTrainSteps = entry.brain.squadBrain?.trainSteps || 0;
        entry.meta.lastWins = job.wins;
        entry.meta.lastMatches = job.done;
        entry.meta.recentWinRate = job.done ? Math.round((job.wins / job.done) * 100) / 100 : null;
        if (job.lastLesson) entry.meta.lastLesson = job.lastLesson;
        entry.meta.actionCounts = mergeTopActions(entry.meta.actionCounts, job.actionCounts);
        if (job.villageMeta) entry.meta.villageSync = job.villageMeta;
        this.saveUserHeroBrain(user.id);
        console.log(`[duel] Tập não Quản lý cho ${user.name} (${job.mode}): ${job.wins}/${job.done} thắng (${job.done} trận, tổng ${entry.meta.trainedMatches})`);
      } catch (err) {
        job.running = false;
        job.error = err.message || 'Lỗi khi luyện não.';
        console.warn(`[duel] Lỗi tập não Quản lý cho ${user.name}:`, err);
      }
    };
    setImmediate(runNext);
    return { ok: true, message: mode === 'sync' ? 'Đang truyền kinh nghiệm từ Làng thường sang não Quản lý 1v1…' : `Đang tập nhanh ${matches} trận với máy…`, info: this.getHeroBrainInfo(user) };
  }

  syncHeroBrainFromVillage(user) {
    const profile = this.villageProfileFn ? this.villageProfileFn(user.id) : null;
    if (!profile || !profile.hasProgress) {
      return {
        ok: false,
        message: 'Bạn chưa có nhân vật hoặc kinh nghiệm ở Làng thường để đồng bộ. Bạn vẫn có thể bấm "Tập nhanh với máy" để rèn não Quản lý trực tiếp!',
        info: this.getHeroBrainInfo(user),
      };
    }
    const villageMeta = {
      syncedAt: new Date().toISOString(),
      skill: profile.skill,
      skillName: profile.skillName,
      skillIcon: profile.skillIcon,
      masteryRank: profile.masteryRank,
      masteryRankName: profile.masteryRankName,
      rebirths: profile.rebirths,
      wisdomLevel: profile.wisdomLevel,
      learnMultiplier: profile.learnMultiplier,
      recommendedCard: profile.recommendedCard,
      preferredStyle: profile.preferredStyle,
    };
    const warmMatches = Math.min(12, 3 + (profile.wisdomLevel || 0) * 2);
    return this.startHeroTraining(user, {
      mode: 'sync',
      matches: warmMatches,
      oppStyle: 'mixed',
      focusStyle: profile.preferredStyle || 'balanced',
      card: profile.recommendedCard || null,
      learnMultiplier: profile.learnMultiplier || 1,
      demoShare: 0.65,
      villageMeta,
    });
  }

  resetHeroBrain(user) {
    const key = String(user.id);
    const existing = this.heroTrainJobs.get(key);
    if (existing?.running) return { ok: false, message: 'Đang tập nhanh, hãy chờ xong trước khi đặt lại.' };
    const brain = this.baseHeroBrain ? cloneHeroBrain(this.baseHeroBrain) : newHeroBrain();
    const nowIso = new Date().toISOString();
    this.heroBrains.set(key, {
      brain,
      meta: {
        userId: user.id,
        name: user.name || '',
        trainedMatches: 0,
        liveMatches: 0,
        liveWins: 0,
        liveLosses: 0,
        lossesLearned: 0,
        helperCommands: 0,
        imitations: 0,
        feedbacks: 0,
        trainSteps: brain.trainSteps || 0,
        squadTrainSteps: brain.squadBrain?.trainSteps || 0,
        recentWinRate: null,
        lastWins: 0,
        lastMatches: 0,
        lastLesson: null,
        actionCounts: {},
        villageSync: null,
        createdAt: nowIso,
        updatedAt: nowIso,
      },
    });
    this.saveUserHeroBrain(user.id);
    return { ok: true, message: 'Đã đặt lại não Người quản lý về bản mẫu ban đầu.', info: this.getHeroBrainInfo(user) };
  }

  loadLadderFromDisk() {
    if (!this.ladderFile || !existsSync(this.ladderFile)) return;
    try {
      const data = JSON.parse(readFileSync(this.ladderFile, 'utf8'));
      const list = Array.isArray(data?.players) ? data.players : Object.values(data?.players || {});
      for (const p of list) {
        if (p && p.id !== undefined) this.ladder.set(String(p.id), { ...p });
      }
    } catch (err) {
      console.warn(`[duel] Không đọc được bảng xếp hạng: ${err.message}`);
    }
  }

  saveLadderToDisk() {
    if (!this.ladderFile) return;
    try {
      mkdirSync(this.dataDir, { recursive: true });
      const payload = { updatedAt: new Date().toISOString(), players: this.getLadder() };
      writeFileSync(this.ladderFile, JSON.stringify(payload, null, 2));
    } catch (err) {
      console.warn(`[duel] Không lưu được bảng xếp hạng: ${err.message}`);
    }
  }

  loadReplayIndexFromDisk() {
    if (!this.replaysDir) return;
    const indexPath = join(this.replaysDir, 'index.json');
    if (!existsSync(indexPath)) return;
    try {
      const data = JSON.parse(readFileSync(indexPath, 'utf8'));
      if (Array.isArray(data)) this.replayIndex = data.slice(0, MAX_REPLAYS);
    } catch (err) {
      console.warn(`[duel] Không đọc được danh sách xem lại: ${err.message}`);
    }
  }

  start() {
    this.timers.push(
      setInterval(() => this.tick(), TICK_MS),
      setInterval(() => this.broadcastAll(), STATE_MS),
      setInterval(() => this.thinkBots(), BOT_THINK_MS),
    );
  }

  stop() {
    for (const t of this.timers) clearInterval(t);
    this.timers = [];
  }

  get playerCount() {
    return this.sockets.size;
  }

  genRoomCode() {
    for (let attempt = 0; attempt < 20; attempt++) {
      let code = '';
      for (let i = 0; i < 6; i++) code += CODE_CHARS[Math.floor(Math.random() * CODE_CHARS.length)];
      if (!this.liveByCode.has(code) && !this.byCode.has(code)) return code;
    }
    return `D${Date.now().toString(36).slice(-5).toUpperCase()}`;
  }

  join(socket, user, hello) {
    // Chế độ khán giả: vào xem trận đang chạy theo mã phòng.
    if (typeof hello?.watch === 'string' && hello.watch.trim()) {
      const watchCode = hello.watch.trim().toUpperCase();
      const match = CODE_RE.test(watchCode) ? this.liveByCode.get(watchCode) : null;
      if (!match) {
        this.send(socket, { t: 'error', message: `Không tìm thấy trận đang diễn ra với mã phòng "${watchCode}".` });
        return null;
      }
      this.sockets.set(socket, { user, match, team: null, spectator: true, rate: { windowStart: Date.now(), count: 0 } });
      match.spectators.add(socket);
      this.send(socket, {
        t: 'start',
        you: { team: null, spectator: true },
        code: match.code,
        map: DUEL_MAP,
        nodes: DUEL_NODES,
        rules: RULES,
        state: duelPublicState(match.state, null),
      });
      return match;
    }

    const card = sanitizeCard(hello?.card);
    const heroAuto = Boolean(hello?.heroAuto);
    const heroHelpers = hello?.heroHelpers !== undefined ? Boolean(hello.heroHelpers) : heroAuto;
    this.sockets.set(socket, { user, match: null, team: null, spectator: false, rate: { windowStart: Date.now(), count: 0 } });
    if (hello?.vsBot) {
      const style = BOT_STYLES.includes(hello.style) ? hello.style : 'balanced';
      return this.createMatch([{ socket, user, card, heroAuto, heroHelpers }, { bot: true, style }]);
    }
    const code = typeof hello?.code === 'string' && CODE_RE.test(hello.code) ? hello.code.toUpperCase() : null;
    if (code) {
      const other = this.byCode.get(code);
      if (other && other.socket !== socket && other.socket.readyState === other.socket.OPEN) {
        this.byCode.delete(code);
        return this.createMatch([other, { socket, user, card, heroAuto, heroHelpers }], code);
      }
      this.byCode.set(code, { socket, user, card, heroAuto, heroHelpers });
      return this.send(socket, { t: 'waiting', code });
    }
    const w = this.waiting;
    if (w && w.socket !== socket && w.socket.readyState === w.socket.OPEN && w.user.id !== user.id) {
      this.waiting = null;
      return this.createMatch([w, { socket, user, card, heroAuto, heroHelpers }]);
    }
    this.waiting = { socket, user, card, heroAuto, heroHelpers };
    this.send(socket, { t: 'waiting' });
  }

  createMatch(sides, preferredCode = null) {
    // Ai ở bên trái / phải là ngẫu nhiên (bản đồ đối xứng nên không ảnh hưởng thắng thua).
    if (Math.random() < 0.5) sides.reverse();
    for (const s of sides) {
      s.initialUser = s.bot ? null : s.user;
      s.initialBot = Boolean(s.bot);
      s.initialStyle = s.style || 'balanced';
    }
    const state = createDuel({
      players: sides.map(s => (s.bot ? { name: 'Máy', bot: true } : { name: s.user.name, card: s.card })),
      seed: (Math.random() * 2 ** 32) >>> 0,
    });
    const code = preferredCode && !this.liveByCode.has(preferredCode) ? preferredCode : this.genRoomCode();
    const id = this.nextId++;
    const replayId = `d${Date.now().toString(36)}_${id}`;
    const helperBrain = this.brainInUse ? this.brain : null;
    const autoCtl = createAutoController(helperBrain, { learn: false, epsilon: helperBrain ? 0.03 : 0 });
    const heroCtls = [null, null];
    sides.forEach((s, team) => {
      if (s.bot || !s.user) return;
      const entry = this.getOrCreateHeroBrain(s.user);
      const learnMultiplier = entry.meta.villageSync?.learnMultiplier || 1;
      const autoHelpers = s.heroHelpers !== undefined ? Boolean(s.heroHelpers) : Boolean(s.heroAuto);
      const ctl = createHeroController(entry.brain, {
        team,
        autoStart: Boolean(s.heroAuto),
        autoHelpers,
        learn: true,
        imitateHuman: true,
        epsilon: 0.04,
        learnMultiplier,
      });
      const hero = state.units.find(u => u.team === team && u.role === 'hero');
      if (hero) {
        hero.aiAuto = Boolean(s.heroAuto);
        hero.aiHelpers = autoHelpers;
      }
      heroCtls[team] = { ctl, user: s.user, entry };
    });
    const match = {
      id,
      code,
      state,
      sides,
      spectators: new Set(),
      autoCtl,
      heroCtls,
      finishedAt: 0,
      recorded: false,
      lastTick: performance.now(),
      replay: {
        id: replayId,
        nextAt: REPLAY_INTERVAL,
        frames: [duelPublicState(state, null)],
      },
    };
    this.matches.add(match);
    this.liveByCode.set(code, match);
    sides.forEach((s, team) => {
      if (!s.socket) return;
      const p = this.sockets.get(s.socket);
      if (p) { p.match = match; p.team = team; }
      this.send(s.socket, {
        t: 'start',
        you: { team, spectator: false },
        code,
        map: DUEL_MAP,
        nodes: DUEL_NODES,
        rules: RULES,
        state: duelPublicState(state, team),
      });
    });
    console.log(`[duel] Trận #${match.id} [${code}]: ${state.teams[0].name} (${state.teams[0].card}) vs ${state.teams[1].name} (${state.teams[1].card})`);
    return match;
  }

  deleteMatch(match) {
    this.matches.delete(match);
    if (this.liveByCode.get(match.code) === match) this.liveByCode.delete(match.code);
  }

  leave(socket) {
    const p = this.sockets.get(socket);
    this.sockets.delete(socket);
    if (this.waiting?.socket === socket) this.waiting = null;
    for (const [code, w] of this.byCode) if (w.socket === socket) this.byCode.delete(code);
    const match = p?.match;
    if (!match) return;
    if (p.spectator) {
      match.spectators.delete(socket);
      if (match.sides.every(s => !s.socket) && match.spectators.size === 0) this.deleteMatch(match);
      return;
    }
    const side = match.sides[p.team];
    side.socket = null;
    side.bot = true; // máy chơi thay, trận vẫn tiếp tục cho người còn lại
    side.style = 'balanced';
    match.state.teams[p.team].bot = true;
    if (match.heroCtls?.[p.team]) {
      match.heroCtls[p.team].ctl.setAuto(p.team, false, match.state);
      match.heroCtls[p.team].ctl.setAutoHelpers(p.team, false, match.state);
      match.heroCtls[p.team] = null;
    }
    const other = match.sides[1 - p.team];
    if (other.socket) this.send(other.socket, { t: 'opponentLeft' });
    if (match.sides.every(s => !s.socket) && match.spectators.size === 0) this.deleteMatch(match);
  }

  /** Trả về false khi cần đóng kết nối (gửi quá nhiều). */
  handleMessage(socket, text) {
    const p = this.sockets.get(socket);
    if (!p) return false;
    const now = Date.now();
    if (now - p.rate.windowStart > RATE_WINDOW_MS) p.rate = { windowStart: now, count: 0 };
    if (++p.rate.count > RATE_MAX) return false;
    let msg;
    try { msg = JSON.parse(text); } catch { return true; }
    const match = p.match;
    if (!match || match.state.finished) return true;
    if (p.spectator) {
      if (msg?.t === 'cmd') {
        const id = Number.isInteger(msg.id) ? msg.id : 0;
        this.send(socket, { t: 'ack', id, ok: false, message: 'Chế độ khán giả không thể điều khiển.' });
      }
      return true;
    }
    if (msg?.t === 'input') {
      const cmd = sanitizeDuelCommand({ type: 'input', mx: msg.mx, mz: msg.mz });
      if (!cmd) return true;
      const hc = match.heroCtls?.[p.team];
      if (hc?.ctl.isAuto(p.team)) {
        // Nếu người chơi chủ động bấm hướng đi, tự tắt AI tự lái để nhường quyền lái tay ngay.
        if (Math.hypot(cmd.mx, cmd.mz) > 0.1) {
          hc.ctl.setAuto(p.team, false, match.state);
          applyDuelCommand(match.state, p.team, cmd);
          this.send(socket, { t: 'heroAuto', enabled: false, reason: 'manual' });
        }
        return true;
      }
      applyDuelCommand(match.state, p.team, cmd);
      return true;
    }
    if (msg?.t !== 'cmd') return true;
    const id = Number.isInteger(msg.id) ? msg.id : 0;
    if (msg.cmd?.type === 'heroAuto') {
      const hc = match.heroCtls?.[p.team];
      if (!hc) return this.send(socket, { t: 'ack', id, ok: false, message: 'Không tìm thấy não Người quản lý.' }), true;
      const enabled = Boolean(msg.cmd.enabled);
      hc.ctl.setAuto(p.team, enabled, match.state);
      this.send(socket, { t: 'heroAuto', enabled });
      this.send(socket, { t: 'ack', id, ok: true, message: enabled ? '🤖 AI Quản lý đã bật tự lái — bấm Khen/Nhắc để dạy hoặc nhấn WASD để tự cầm lái.' : '🕹 Đã chuyển về tự điều khiển — AI Quản lý sẽ quan sát và học theo cách bạn chơi.' });
      return true;
    }
    if (msg.cmd?.type === 'heroHelpers') {
      const hc = match.heroCtls?.[p.team];
      if (!hc) return this.send(socket, { t: 'ack', id, ok: false, message: 'Không tìm thấy não Người quản lý.' }), true;
      const enabled = Boolean(msg.cmd.enabled);
      hc.ctl.setAutoHelpers(p.team, enabled, match.state);
      this.send(socket, { t: 'heroHelpers', enabled });
      this.send(socket, { t: 'ack', id, ok: true, message: enabled ? '👥 AI Quản lý đã tiếp quản điều phối 2 Phụ tá Mộc & Sen (bạn bấm lệnh tay bất kỳ lúc nào để tạm giữ & dạy lại).' : '🖐 Đã trả quyền chia việc 2 Phụ tá về tay bạn — AI Quản lý sẽ học theo từng lệnh bạn bấm.' });
      return true;
    }
    if (msg.cmd?.type === 'heroFeedback') {
      const hc = match.heroCtls?.[p.team];
      if (!hc) return this.send(socket, { t: 'ack', id, ok: false, message: 'Không tìm thấy não Người quản lý.' }), true;
      const fbKey = String(p.user.id);
      const lastFb = this.feedbackCooldowns.get(fbKey) || 0;
      if (now - lastFb < FEEDBACK_COOLDOWN_MS) {
        return this.send(socket, { t: 'ack', id, ok: false, message: 'Chờ 1 giây rồi mới Khen / Nhắc tiếp.' }), true;
      }
      const delta = Number(msg.cmd.delta) > 0 ? 4 : -4;
      const fb = hc.ctl.feedback(p.team, delta, match.state);
      if (fb.ok) this.feedbackCooldowns.set(fbKey, now);
      this.send(socket, { t: 'ack', id, ok: fb.ok, message: fb.message });
      return true;
    }
    const cmd = sanitizeDuelCommand(msg.cmd);
    if (!cmd || cmd.type === 'input') return this.send(socket, { t: 'ack', id, ok: false, message: 'Lệnh không hợp lệ.' }), true;
    const res = applyDuelCommand(match.state, p.team, cmd);
    if (res.ok) match.heroCtls?.[p.team]?.ctl.recordHumanCmd(match.state, p.team, cmd.type, cmd);
    this.send(socket, { t: 'ack', id, ok: res.ok, message: res.message || '' });
    return true;
  }

  ensureLadderEntry(user) {
    const key = String(user.id);
    let rec = this.ladder.get(key);
    if (!rec) {
      rec = { id: user.id, name: user.name, elo: START_ELO, wins: 0, losses: 0, draws: 0, games: 0, pvpGames: 0, lastPlayed: null };
      this.ladder.set(key, rec);
    } else {
      rec.name = user.name;
    }
    return rec;
  }

  recordMatchOutcome(match) {
    if (match.recorded) return;
    match.recorded = true;
    const s = match.state;
    const nowIso = new Date().toISOString();
    const eloChanges = [null, null];
    const progress = [null, null]; // kinh nghiệm, cấp bậc, chuỗi thắng của từng người chơi
    const awards = s.awards || [[], []];
    const grant = (rec, team, sc, pvp) => {
      progress[team] = { ...grantXp(rec, { result: sc, awards: awards[team]?.length || 0, chests: s.teams[team].stats.chests || 0, pvp }), awards: awards[team] || [] };
      rec.awardCounts ||= {};
      for (const a of awards[team] || []) rec.awardCounts[a.id] = (rec.awardCounts[a.id] || 0) + 1;
    };

    // 1. Cập nhật bảng xếp hạng Elo theo tài khoản.
    const u0 = match.sides[0].initialUser;
    const u1 = match.sides[1].initialUser;
    const scoreOf = team => (s.winner === 'draw' ? 0.5 : s.winner === team ? 1 : 0);
    const applyResult = (rec, sc, delta, isPvp) => {
      rec.elo = Math.max(100, rec.elo + delta);
      rec.games += 1;
      if (isPvp) rec.pvpGames += 1;
      if (sc === 1) rec.wins += 1;
      else if (sc === 0.5) rec.draws += 1;
      else rec.losses += 1;
      rec.lastPlayed = nowIso;
    };

    if (u0 && u1 && String(u0.id) !== String(u1.id)) {
      const r0 = this.ensureLadderEntry(u0);
      const r1 = this.ensureLadderEntry(u1);
      const s0 = scoreOf(0), s1 = scoreOf(1);
      const d0 = eloDelta(r0.elo, r1.elo, s0, 32);
      const d1 = eloDelta(r1.elo, r0.elo, s1, 32);
      applyResult(r0, s0, d0, true);
      applyResult(r1, s1, d1, true);
      grant(r0, 0, s0, true);
      grant(r1, 1, s1, true);
      eloChanges[0] = { delta: d0, elo: r0.elo };
      eloChanges[1] = { delta: d1, elo: r1.elo };
      this.saveLadderToDisk();
    } else if (u0 || u1) {
      const humanTeam = u0 ? 0 : 1;
      const botSide = match.sides[1 - humanTeam];
      const rec = this.ensureLadderEntry(u0 || u1);
      const botRating = BOT_ELO[botSide.initialStyle] || 980;
      const sc = scoreOf(humanTeam);
      const d = eloDelta(rec.elo, botRating, sc, 16);
      applyResult(rec, sc, d, false);
      grant(rec, humanTeam, sc, false);
      eloChanges[humanTeam] = { delta: d, elo: rec.elo };
      this.saveLadderToDisk();
    }

    // 2. Lưu xem lại trận (2 Hz, giữ tối đa MAX_REPLAYS trận gần nhất).
    const finalFrame = duelPublicState(s, null);
    const lastFrame = match.replay.frames.at(-1);
    if (!lastFrame || !lastFrame.finished) match.replay.frames.push(finalFrame);

    const summary = {
      id: match.replay.id,
      savedAt: nowIso,
      duration: Math.round(s.time * 10) / 10,
      winner: s.winner,
      reason: s.reason || '',
      frameCount: match.replay.frames.length,
      teams: s.teams.map(t => ({
        name: t.name,
        score: t.score,
        house: t.house,
        card: t.card,
        bot: Boolean(t.bot),
      })),
    };
    const replayPayload = {
      ...summary,
      hz: Math.round(1 / REPLAY_INTERVAL),
      map: DUEL_MAP,
      nodes: DUEL_NODES,
      rules: RULES,
      frames: match.replay.frames,
    };

    this.replayIndex.unshift(summary);
    const removed = this.replayIndex.splice(MAX_REPLAYS);

    if (this.replaysDir) {
      try {
        mkdirSync(this.replaysDir, { recursive: true });
        writeFileSync(join(this.replaysDir, `${summary.id}.json`), JSON.stringify(replayPayload));
        for (const old of removed) {
          const oldPath = join(this.replaysDir, `${old.id}.json`);
          if (existsSync(oldPath)) unlinkSync(oldPath);
        }
        writeFileSync(join(this.replaysDir, 'index.json'), JSON.stringify(this.replayIndex, null, 2));
      } catch (err) {
        console.warn(`[duel] Không lưu được file xem lại ${summary.id}: ${err.message}`);
      }
    } else {
      this.replayMemory.set(summary.id, replayPayload);
      for (const old of removed) this.replayMemory.delete(old.id);
    }

    const heroBrainLearned = [null, null];
    if (match.heroCtls) {
      match.heroCtls.forEach((hc, team) => {
        if (!hc) return;
        const review = hc.ctl.lastReview(team);
        const won = s.winner === team;
        const lost = s.winner !== null && s.winner !== 'draw' && s.winner !== team;
        hc.entry.meta.liveMatches = (hc.entry.meta.liveMatches || 0) + 1;
        if (won) hc.entry.meta.liveWins = (hc.entry.meta.liveWins || 0) + 1;
        if (lost) {
          hc.entry.meta.liveLosses = (hc.entry.meta.liveLosses || 0) + 1;
          hc.entry.meta.lossesLearned = (hc.entry.meta.lossesLearned || 0) + 1;
        }
        hc.entry.meta.helperCommands = (hc.entry.meta.helperCommands || 0) + hc.ctl.helperCommands;
        hc.entry.meta.imitations = (hc.entry.meta.imitations || 0) + hc.ctl.imitations;
        hc.entry.meta.feedbacks = (hc.entry.meta.feedbacks || 0) + hc.ctl.feedbacks;
        hc.entry.meta.trainSteps = hc.entry.brain.trainSteps || 0;
        hc.entry.meta.squadTrainSteps = hc.entry.brain.squadBrain?.trainSteps || 0;
        if (review?.lesson) hc.entry.meta.lastLesson = review.lesson;
        hc.entry.meta.actionCounts = mergeTopActions(hc.entry.meta.actionCounts, hc.ctl.actionCounts);
        this.saveUserHeroBrain(hc.user.id);
        heroBrainLearned[team] = {
          decisions: hc.ctl.decisions,
          helperCommands: hc.ctl.helperCommands,
          imitations: hc.ctl.imitations,
          feedbacks: hc.ctl.feedbacks,
          lossLessons: review?.lossLessons || 0,
          lost,
          lesson: review?.lesson || null,
          trainSteps: hc.entry.meta.trainSteps,
          squadTrainSteps: hc.entry.meta.squadTrainSteps,
        };
      });
    }

    match.finishSummary = { replayId: summary.id, eloChanges, progress, awards, heroBrainLearned };
  }

  /** Tình trạng bộ não Phụ tá, cho tab "Bộ não" ở sảnh: đã học bao nhiêu trận, chấm được bao nhiêu, đang dùng hay chưa. */
  getBrainStatus() {
    const m = this.brainMeta;
    const ev = m?.eval || null;
    let summary;
    if (!this.brain) summary = 'Chưa có bộ não Phụ tá. Phụ tá Tự quyết đang làm theo luật đơn giản.';
    else if (!ev) summary = `Bộ não đã học ${m?.trainedMatches || '?'} trận nhưng chưa được chấm, nên Phụ tá Tự quyết tạm làm theo luật đơn giản.`;
    else summary = `Bộ não đã học ${m.trainedMatches} trận. Lần chấm gần nhất: thắng ${ev.brainWins}/${ev.matches} trận, luật đơn giản thắng ${ev.rulesWins}/${ev.matches}. ${this.brainInUse ? 'Đang dùng bộ não.' : 'Chưa giỏi bằng luật đơn giản nên chưa dùng.'}`;
    return {
      helper: {
        exists: Boolean(this.brain),
        inUse: Boolean(this.brain && this.brainInUse),
        trainedMatches: m?.trainedMatches || 0,
        savedAt: m?.savedAt || null,
        eval: ev,
        history: m?.eval?.history || [],
        summary,
      },
      howItLearns: [
        'Bộ não là một mạng nơ-ron nhỏ. Cứ 4 giây nó nhìn tình hình (kho, nhà, tháp, Đền Cổ, sói, giờ, thời tiết) và chọn một việc cho mỗi Phụ tá.',
        'Mỗi lần chọn xong, nó được chấm điểm: đội mình hơn đối thủ thêm bao nhiêu Uy tín, mang về thứ kho đang thiếu thì được cộng, Phụ tá gục thì bị trừ. Hết trận thắng +10, thua −10.',
        'Giai đoạn 1 (học theo mẫu): nó xem Phụ tá làm theo luật đơn giản và bắt chước, để không phải mò từ đầu.',
        'Giai đoạn 2 (tự chơi): nó tự chọn, thỉnh thoảng thử việc lạ, và dần nghiêng về những việc từng đem lại điểm cao. Máy đấu máy hàng trăm trận, không cần người chơi.',
        'Chấm thi: cho bộ não đấu 20 trận với Phụ tá làm theo kịch bản, rồi so với luật đơn giản đấu cùng 20 trận đó. Chỉ khi bộ não thắng ít nhất ngang luật đơn giản thì trò chơi mới dùng nó.',
        'Não Người quản lý (Thủ lĩnh) là bộ não riêng của từng người chơi: nó học thêm sau mỗi trận bạn chơi, bắt chước cách bạn lái và chia việc, và học từ nút Khen / Nhắc.',
      ],
    };
  }

  getLadder() {
    return [...this.ladder.values()].sort((a, b) => (b.elo - a.elo) || (b.wins - a.wins) || (b.games - a.games));
  }

  listLive() {
    const out = [];
    for (const m of this.matches) {
      if (m.state.finished) continue;
      out.push({
        code: m.code,
        timeLeft: Math.max(0, Math.round(MATCH_SECONDS - m.state.time)),
        spectators: m.spectators.size,
        teams: m.state.teams.map(t => ({ name: t.name, score: t.score, house: t.house, card: t.card, bot: Boolean(t.bot) })),
      });
    }
    return out;
  }

  listReplays() {
    return this.replayIndex.slice(0, MAX_REPLAYS);
  }

  getReplay(id) {
    if (typeof id !== 'string' || !REPLAY_ID_RE.test(id)) return null;
    if (!this.replaysDir) return this.replayMemory.get(id) || null;
    const file = join(this.replaysDir, `${id}.json`);
    if (!existsSync(file)) return null;
    try {
      return JSON.parse(readFileSync(file, 'utf8'));
    } catch {
      return null;
    }
  }

  tick() {
    const now = performance.now();
    for (const match of this.matches) {
      const dt = Math.min((now - match.lastTick) / 1000, 0.25);
      match.lastTick = now;
      if (match.state.finished) {
        if (!match.finishedAt) {
          match.finishedAt = now;
          match.autoCtl?.finish(match.state);
          if (match.heroCtls) for (const hc of match.heroCtls) hc?.ctl.finish(match.state);
          this.recordMatchOutcome(match);
          const s = match.state;
          console.log(`[duel] Trận #${match.id} [${match.code}] xong: ${s.reason} (${s.teams[0].score}–${s.teams[1].score})`);
          this.broadcast(match);
          this.broadcastFinished(match);
        } else if (now - match.finishedAt > CLOSE_AFTER_FINISH_MS) {
          this.deleteMatch(match);
        }
        continue;
      }
      match.autoCtl?.step(match.state, dt);
      if (match.heroCtls) for (const hc of match.heroCtls) hc?.ctl.step(match.state, dt);
      stepDuel(match.state, dt);
      if (match.state.time >= match.replay.nextAt && !match.state.finished) {
        match.replay.frames.push(duelPublicState(match.state, null));
        while (match.replay.nextAt <= match.state.time) match.replay.nextAt += REPLAY_INTERVAL;
      }
    }
  }

  thinkBots() {
    const useBrain = Boolean(this.brain && this.brainInUse);
    for (const match of this.matches) {
      if (match.state.finished) continue;
      match.sides.forEach((s, team) => {
        if (s.bot) botThink(match.state, team, s.style || 'balanced', { autoHelpers: useBrain });
      });
    }
  }

  broadcast(match) {
    match.sides.forEach((s, team) => {
      if (s.socket && s.socket.readyState === s.socket.OPEN && s.socket.bufferedAmount < 256 * 1024) {
        s.socket.send(JSON.stringify({ t: 'state', state: duelPublicState(match.state, team) }));
      }
    });
    if (match.spectators.size > 0) {
      const text = JSON.stringify({ t: 'state', state: duelPublicState(match.state, null) });
      for (const ws of match.spectators) {
        if (ws.readyState === ws.OPEN && ws.bufferedAmount < 256 * 1024) ws.send(text);
      }
    }
  }

  broadcastFinished(match) {
    if (!match.finishSummary) return;
    const text = JSON.stringify({ t: 'finished', ...match.finishSummary });
    for (const s of match.sides) {
      if (s.socket && s.socket.readyState === s.socket.OPEN) s.socket.send(text);
    }
    for (const ws of match.spectators) {
      if (ws.readyState === ws.OPEN) ws.send(text);
    }
  }

  broadcastAll() {
    for (const match of this.matches) if (!match.state.finished) this.broadcast(match);
  }

  send(socket, obj) {
    if (socket.readyState === socket.OPEN) socket.send(JSON.stringify(obj));
  }
}
