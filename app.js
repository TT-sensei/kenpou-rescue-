import {
  EDU_EVENTS,
  ScreenManager,
  ChoiceQuestion,
  StorageManager,
  ProgressManager,
  AchievementManager,
  BadgeManager
} from 'https://tt-sensei.github.io/edu-components/index.js';
import { ARTICLES, AREAS, MISSIONS, JAMMONS, CHALLENGES } from './content.js';

const $ = (selector, root = document) => root.querySelector(selector);
const $$ = (selector, root = document) => [...root.querySelectorAll(selector)];
const NAVI_ROOT = 'https://tt-sensei.github.io/navi-character-/assets/web/characters';
const NAVIAN_ROOT = 'https://tt-sensei.github.io/navi-character-/assets/web/fantasy/monsters/zako';
const BADGE_ROOT = 'https://tt-sensei.github.io/edu-assets/assets/web/badges';
const CONSTITUTION_URL = 'https://laws.e-gov.go.jp/law/321CONSTITUTION';

const NAVI = {
  start: { id: 'sora', pose: 'waving', message: 'まずは相談を聞いてみよう。いっしょに考えよう！' },
  map: { id: 'riku', pose: 'pointing', message: '町のどこからでも始められるよ。気になる場所を選ぼう。' },
  hint: { id: 'kai', pose: 'hint', message: '条文の言葉に注目してみよう。ヒントを手がかりに考えよう。' },
  retry: { id: 'nami', pose: 'retry', message: 'まちがえても大丈夫。理由を見つけて、もう一度考えよう。' },
  correct: { id: 'tsuki', pose: 'correct', message: '見つけたね！条文と困りごとがつながったよ。' },
  complete: { id: 'saku', pose: 'complete', message: '相談を解決できたね。学んだことを図鑑に残そう。' }
};

const BADGES = [
  { id: 'first-step', name: 'はじめの一歩', description: 'はじめての相談を解決', image: BADGE_ROOT + '/common/first-step/badge.webp' },
  { id: 'rights-guide', name: '権利の案内人', description: '10件の相談を解決', image: BADGE_ROOT + '/social/government/badge.webp' },
  { id: 'mission-complete', name: 'まちのレスキュー隊', description: '40件すべての相談を解決', image: BADGE_ROOT + '/common/mission-complete/badge.webp' }
];
const ACHIEVEMENTS = [
  { id: 'first-rescue', name: 'はじめてのレスキュー' },
  { id: 'rights-guide', name: '権利の案内人' },
  { id: 'all-rescues', name: 'まちのレスキュー隊' }
];
const ACHIEVEMENT_BADGES = {
  'first-rescue': 'first-step',
  'rights-guide': 'rights-guide',
  'all-rescues': 'mission-complete'
};

const articleMap = new Map(ARTICLES.map((article) => [article.id, article]));
const missionMap = new Map(MISSIONS.map((mission) => [mission.id, mission]));
const areaMap = new Map(AREAS.map((area) => [area.id, area]));
const jammonMap = new Map(JAMMONS.map((jammon) => [jammon.id, jammon]));

const storage = new StorageManager('kenpou-rescue', { eventTarget: document });
const progress = new ProgressManager({
  storage,
  storageKey: 'mission-progress',
  eventTarget: document,
  ids: MISSIONS.map((mission) => mission.id),
  total: MISSIONS.length
});
const achievementManager = new AchievementManager({
  storage,
  storageKey: 'achievements',
  eventTarget: document,
  achievements: ACHIEVEMENTS
});
const badgeManager = new BadgeManager({
  storage,
  storageKey: 'badges',
  eventTarget: document,
  badges: BADGES
});
const screenManager = new ScreenManager({ eventTarget: document });
$$('.kr-screen').forEach((screen) => screenManager.register(screen));

let currentAreaId = 'life';
let randomPlayMode = false;
let randomReviewMode = false;
let randomReviewQueue = [];
let currentMission = null;
let currentPhase = 'intro';
let currentChoice = null;
let currentChallengeState = null;
let dictionaryFilter = 'すべて';
let toastTimer = null;
let stats = storage.load('stats', { attempts: 0, correct: 0, wrong: 0 });
if (!stats || typeof stats !== 'object') stats = { attempts: 0, correct: 0, wrong: 0 };

function getList(key) {
  const value = storage.load(key, []);
  return Array.isArray(value) ? value : [];
}

function saveList(key, values) {
  storage.save(key, [...new Set(values)]);
}

function addToList(key, value) {
  const values = getList(key);
  if (!values.includes(value)) values.push(value);
  saveList(key, values);
}

function naviUrl(role) {
  const item = NAVI[role] || NAVI.start;
  return NAVI_ROOT + '/' + item.id + '/fullbody/' + item.pose + '.webp';
}

function setNaviImage(image, role) {
  if (!image) return;
  const item = NAVI[role] || NAVI.start;
  image.hidden = false;
  image.alt = '';
  image.src = naviUrl(role);
  image.onerror = () => { image.hidden = true; };
  const guideText = $('#mission-guide-text');
  if (guideText && currentMission) guideText.textContent = item.message;
}

function updateGlobalProgress() {
  const count = progress.getCompletedCount();
  $('#top-progress-text').textContent = count + ' / ' + MISSIONS.length;
  $('#top-progress-fill').style.width = progress.getPercent() + '%';
}

function showToast(message, imageUrl = '') {
  const toast = $('#app-toast');
  toast.replaceChildren();
  if (imageUrl) {
    const image = document.createElement('img');
    image.src = imageUrl;
    image.alt = '';
    image.onerror = () => image.remove();
    toast.append(image);
  }
  const text = document.createElement('span');
  text.textContent = message;
  toast.append(text);
  toast.classList.add('is-visible');
  window.clearTimeout(toastTimer);
  toastTimer = window.setTimeout(() => toast.classList.remove('is-visible'), 2600);
}

function renderHome() {
  const homeMessage = $('.kr-home-message');
  if (homeMessage && !$('#home-monster-link')) {
    const shortcut = document.createElement('button');
    shortcut.type = 'button';
    shortcut.id = 'home-monster-link';
    shortcut.className = 'kr-text-button';
    shortcut.dataset.action = 'open-monsters';
    shortcut.textContent = 'ジャマモン図鑑 →';
    homeMessage.append(shortcut);
  }
  const discovered = getList('discovered-jammons');
  const readArticles = getList('read-articles');
  $('#home-solved').textContent = String(progress.getCompletedCount());
  $('#home-articles').textContent = String(readArticles.length);
  $('#home-monsters').textContent = String(discovered.length);
  updateGlobalProgress();
}

function goHome() {
  renderHome();
  screenManager.show('screen-home');
}

function goMap() {
  randomPlayMode = false;
  randomReviewMode = false;
  randomReviewQueue = [];
  renderMap();
  screenManager.show('screen-map');
}

function renderMap() {
  const grid = $('#area-grid');
  grid.replaceChildren();
  AREAS.forEach((area) => {
    const areaMissions = MISSIONS.filter((mission) => mission.area === area.id);
    const done = areaMissions.filter((mission) => progress.isCompleted(mission.id)).length;
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'kr-area-card';
    button.dataset.tint = area.tint;
    button.dataset.areaId = area.id;

    const top = document.createElement('div');
    top.className = 'kr-area-card-top';
    const symbol = document.createElement('span');
    symbol.className = 'kr-area-symbol';
    symbol.textContent = area.icon;
    const count = document.createElement('span');
    count.className = 'kr-area-count';
    count.textContent = done + ' / ' + areaMissions.length + ' 解決';
    top.append(symbol, count);

    const title = document.createElement('h3');
    title.textContent = area.title;
    const description = document.createElement('p');
    description.textContent = area.subtitle;
    const bottom = document.createElement('div');
    bottom.className = 'kr-area-card-bottom';
    const track = document.createElement('span');
    track.className = 'kr-area-mini-track';
    const fill = document.createElement('span');
    fill.style.width = (areaMissions.length ? done / areaMissions.length * 100 : 0) + '%';
    track.append(fill);
    const percent = document.createElement('strong');
    percent.textContent = Math.round(areaMissions.length ? done / areaMissions.length * 100 : 0) + '%';
    bottom.append(track, percent);
    button.append(top, title, description, bottom);
    grid.append(button);
  });
  updateGlobalProgress();
}

function openArea(areaId) {
  const area = areaMap.get(areaId);
  if (!area) return;
  currentAreaId = areaId;
  const missions = MISSIONS.filter((mission) => mission.area === areaId);
  const done = missions.filter((mission) => progress.isCompleted(mission.id)).length;
  $('#area-eyebrow').textContent = 'RESCUE AREA / ' + String(AREAS.findIndex((item) => item.id === areaId) + 1).padStart(2, '0');
  $('#area-title').textContent = area.title;
  $('#area-description').textContent = area.description;
  $('#area-progress-text').textContent = done + ' / ' + missions.length + ' 解決';
  $('#area-progress-fill').style.width = (missions.length ? done / missions.length * 100 : 0) + '%';

  const list = $('#mission-list');
  list.replaceChildren();
  missions.forEach((mission, index) => {
    const solved = progress.isCompleted(mission.id);
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'kr-mission-card' + (solved ? ' is-complete' : '');
    button.dataset.missionId = mission.id;

    const number = document.createElement('span');
    number.className = 'kr-mission-index';
    number.textContent = solved ? '✓' : String(index + 1).padStart(2, '0');

    const info = document.createElement('span');
    const title = document.createElement('h3');
    title.textContent = mission.title;
    const detail = document.createElement('p');
    detail.textContent = mission.story;
    info.append(title, detail);

    const status = document.createElement('span');
    status.className = 'kr-mission-card-status';
    status.textContent = solved ? '解決済み' : '相談を聞く →';
    button.append(number, info, status);
    list.append(button);
  });
  screenManager.show('screen-area');
  updateGlobalProgress();
}

function getMissionNumber(mission) {
  const items = MISSIONS.filter((item) => item.area === mission.area);
  return items.findIndex((item) => item.id === mission.id) + 1;
}

function openMission(missionId) {
  const mission = missionMap.get(missionId);
  if (!mission) return;
  currentMission = mission;
  currentAreaId = mission.area;
  currentPhase = 'intro';
  currentChoice = null;
  currentChallengeState = null;
  addToList('discovered-jammons', mission.jammon);
  renderMission();
  screenManager.show('screen-mission');
  renderHome();
}

function labelForArticles(ids) {
  return ids.map((id) => {
    const article = articleMap.get(String(id));
    return article ? '第' + id + '条　' + article.short : '第' + id + '条';
  }).join(' ＋ ');
}

function getCorrectLabel(mission) {
  return labelForArticles(mission.correctArticles);
}

function createArticleExplain(articleId) {
  const article = articleMap.get(String(articleId));
  if (!article) return null;
  const card = document.createElement('div');
  card.className = 'kr-article-explain';
  const number = document.createElement('small');
  number.textContent = '日本国憲法 第' + article.id + '条';
  const title = document.createElement('strong');
  title.textContent = article.title;
  const text = document.createElement('p');
  text.textContent = article.easy;
  card.append(number, title, text);
  return card;
}

function renderMission() {
  if (!currentMission) return;
  const mission = currentMission;
  const area = areaMap.get(mission.area);
  const jammon = jammonMap.get(mission.jammon);
  const number = getMissionNumber(mission);

  $('#mission-area-name').textContent = area.title;
  $('#mission-counter').textContent = '相談 ' + number + ' / ' + MISSIONS.filter((item) => item.area === mission.area).length;
  $('#mission-id').textContent = 'CASE ' + mission.id.toUpperCase();
  $('#mission-state').textContent = progress.isCompleted(mission.id) ? '解決済み' : '相談受付中';
  $('#citizen-name').textContent = mission.citizen;
  $('#citizen-avatar').textContent = mission.avatar;
  $('#mission-title').textContent = mission.title;
  $('#mission-story').textContent = mission.story;
  $('#mission-clue').textContent = mission.clue;
  const formatLabel = mission.format || '条文を見つけよう';
  const questionMeta = $('#mission-question .kr-question-meta span:last-child');
  if (questionMeta) questionMeta.textContent = formatLabel;

  if (jammon) {
    $('#jammon-image').src = NAVIAN_ROOT + '/' + jammon.image + '.webp';
    $('#jammon-image').alt = jammon.name;
    $('#jammon-image').onerror = () => { $('#jammon-image').hidden = true; };
    $('#jammon-image').hidden = false;
    $('#jammon-title').textContent = jammon.label;
    $('#jammon-description').textContent = jammon.description;
  }

  const phaseVisibility = {
    intro: ['mission-intro'],
    question: ['mission-question'],
    wrong: ['mission-question', 'mission-wrong'],
    reveal: ['mission-reveal'],
    success: ['mission-success']
  };
  ['mission-intro', 'mission-question', 'mission-wrong', 'mission-reveal', 'mission-success'].forEach((id) => {
    $('#' + id).hidden = !(phaseVisibility[currentPhase] || []).includes(id);
  });

  if (currentPhase === 'intro') {
    setNaviImage($('#mission-guide-image'), 'start');
    $('#mission-guide-text').textContent = NAVI.start.message;
  } else if (currentPhase === 'question') {
    setNaviImage($('#mission-guide-image'), 'hint');
    $('#mission-guide-text').textContent = NAVI.hint.message;
    $('#mission-question-text').textContent = mission.question;
    renderAnswerOptions(false);
  } else if (currentPhase === 'wrong') {
    setNaviImage($('#mission-guide-image'), 'retry');
    $('#mission-guide-text').textContent = NAVI.retry.message;
    $('#mission-question-text').textContent = mission.question;
    renderAnswerOptions(true);
    $('#wrong-message').textContent = CHALLENGES[mission.id] ? 'まだ正しく整理できていないところがあるよ。資料やヒントを確かめて、もう一度取り組もう。' : 'この場面に関係する条文は、ほかの選択肢にあるかもしれないよ。ヒントを確かめるか、もう一度考えてみよう。';
    $('#mission-panel').classList.remove('effect-wrong-shake');
    void $('#mission-panel').offsetWidth;
    $('#mission-panel').classList.add('effect-wrong-shake');
  } else if (currentPhase === 'reveal') {
    setNaviImage($('#mission-guide-image'), 'hint');
    $('#mission-guide-text').textContent = '答えを見て、条文の意味を確かめよう。';
    renderReveal();
  } else if (currentPhase === 'success') {
    setNaviImage($('#mission-guide-image'), 'complete');
    $('#mission-guide-text').textContent = NAVI.complete.message;
    renderSuccess();
    $('#mission-panel').classList.remove('effect-correct-pop');
    void $('#mission-panel').offsetWidth;
    $('#mission-panel').classList.add('effect-correct-pop');
  }
}

function renderAnswerOptions(disabled) {
  const grid = $('#answer-grid');
  grid.replaceChildren();
  if (!currentMission) return;
  grid.classList.toggle('is-challenge', Boolean(CHALLENGES[currentMission.id]));
  if (CHALLENGES[currentMission.id]) {
    renderChallenge(grid, disabled);
    return;
  }
  if (!currentChoice) return;
  currentChoice.getChoices().forEach((label, index) => {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'kr-answer-option';
    button.disabled = disabled;
    const key = document.createElement('span');
    key.className = 'kr-answer-key';
    key.textContent = String(index + 1);
    const text = document.createElement('span');
    text.textContent = label;
    button.append(key, text);
    button.addEventListener('click', () => {
      if (!currentChoice || currentChoice.answered || currentPhase !== 'question') return;
      stats.attempts = Number(stats.attempts || 0) + 1;
      storage.save('stats', stats);
      currentChoice.choose(label);
    });
    grid.append(button);
  });
  $('#hint-panel').hidden = true;
}

function startQuestion() {
  if (!currentMission) return;
  if (CHALLENGES[currentMission.id]) {
    currentChoice = null;
    currentChallengeState = {};
    currentPhase = 'question';
    renderMission();
    return;
  }
  currentChallengeState = null;
  const labels = currentMission.options.map((ids) => labelForArticles(ids));
  const answer = getCorrectLabel(currentMission);
  currentChoice = new ChoiceQuestion({
    type: 'choice',
    question: currentMission.question,
    choices: labels,
    answer,
    explanation: currentMission.explanation
  }, { eventTarget: document, shuffle: true });
  currentPhase = 'question';
  renderMission();
}


function renderChallenge(grid, disabled) {
  const challenge = CHALLENGES[currentMission.id];
  if (!challenge) return;
  const state = currentChallengeState || (currentChallengeState = {});
  const make = (tag, className, text) => {
    const node = document.createElement(tag);
    if (className) node.className = className;
    if (text !== undefined) node.textContent = text;
    return node;
  };
  const panel = make('div', 'kr-challenge');
  panel.append(make('p', 'kr-challenge-title', challenge.title));
  panel.append(make('p', 'kr-challenge-prompt', challenge.prompt));

  if (challenge.type === 'order') {
    if (!Array.isArray(state.order)) state.order = challenge.items.map((_, i) => i).sort(() => Math.random() - 0.5);
    if (!Array.isArray(state.selected)) state.selected = [];
    const available = make('div', 'kr-challenge-options');
    state.order.forEach((index) => {
      const item = challenge.items[index];
      if (state.selected.includes(index)) return;
      const button = make('button', 'kr-challenge-option', item);
      button.type = 'button';
      button.disabled = disabled;
      button.addEventListener('click', () => {
        state.selected.push(index);
        renderAnswerOptions(false);
      });
      available.append(button);
    });
    panel.append(make('span', 'kr-challenge-label', '順番に選ぼう'));
    panel.append(available);
    panel.append(make('span', 'kr-challenge-label', '選んだ順番（押すと取り消せるよ）'));
    const chosen = make('div', 'kr-challenge-options is-selected');
    state.selected.forEach((index, position) => {
      const button = make('button', 'kr-challenge-option is-picked', (position + 1) + '. ' + challenge.items[index]);
      button.type = 'button';
      button.disabled = disabled;
      button.addEventListener('click', () => {
        state.selected.splice(position, 1);
        renderAnswerOptions(false);
      });
      chosen.append(button);
    });
    panel.append(chosen);
  } else if (challenge.type === 'classify') {
    if (!Array.isArray(state.answers)) state.answers = challenge.rows.map(() => '');
    challenge.rows.forEach((row, index) => {
      const rowBox = make('label', 'kr-classify-row');
      rowBox.append(make('span', '', row.text));
      const select = make('select', 'kr-classify-select');
      select.disabled = disabled;
      const placeholder = make('option', '', '選んでね');
      placeholder.value = '';
      select.append(placeholder);
      challenge.categories.forEach((category) => {
        const option = make('option', '', category);
        option.value = category;
        select.append(option);
      });
      select.value = state.answers[index] || '';
      select.addEventListener('change', () => { state.answers[index] = select.value; });
      rowBox.append(select);
      panel.append(rowBox);
    });
  } else if (challenge.type === 'evidence') {
    panel.append(make('div', 'kr-evidence-material', challenge.material));
    if (state.answer === undefined) state.answer = -1;
    const choices = make('div', 'kr-challenge-options');
    challenge.options.forEach((option, index) => {
      const button = make('button', 'kr-challenge-option' + (state.answer === index ? ' is-picked' : ''), option);
      button.type = 'button';
      button.disabled = disabled;
      button.setAttribute('aria-pressed', String(state.answer === index));
      button.addEventListener('click', () => {
        state.answer = index;
        renderAnswerOptions(false);
      });
      choices.append(button);
    });
    panel.append(choices);
  } else if (challenge.type === 'multi') {
    if (!Array.isArray(state.selected)) state.selected = [];
    challenge.options.forEach((option) => {
      const label = make('label', 'kr-multi-option');
      const input = make('input');
      input.type = 'checkbox';
      input.value = option.id;
      input.checked = state.selected.includes(option.id);
      input.disabled = disabled;
      input.addEventListener('change', () => {
        state.selected = input.checked
          ? [...state.selected, option.id]
          : state.selected.filter((id) => id !== option.id);
      });
      label.append(input, make('span', '', option.label));
      panel.append(label);
    });
  }

  const submit = make('button', 'kr-primary-button kr-challenge-submit', '答えを確かめる');
  submit.type = 'button';
  submit.disabled = disabled;
  submit.addEventListener('click', submitChallenge);
  panel.append(submit);
  grid.append(panel);
}

function submitChallenge() {
  if (!currentMission || currentPhase !== 'question') return;
  const challenge = CHALLENGES[currentMission.id];
  const state = currentChallengeState || {};
  const complete = challenge.type === 'order'
    ? (state.selected || []).length === challenge.items.length
    : challenge.type === 'classify'
      ? challenge.rows.every((row, index) => Boolean(state.answers?.[index]))
      : challenge.type === 'evidence'
        ? Number.isInteger(state.answer) && state.answer >= 0 && state.answer < challenge.options.length
        : challenge.type === 'multi'
          ? (state.selected || []).length > 0
          : false;

  if (!complete) {
    showToast('まだ選んでいないところがあるよ。答えをそろえてから確かめよう。');
    return;
  }

  let correct = false;
  if (challenge.type === 'order') {
    correct = JSON.stringify(state.selected || []) === JSON.stringify(challenge.answer);
  } else if (challenge.type === 'classify') {
    correct = challenge.rows.every((row, index) => state.answers?.[index] === row.answer);
  } else if (challenge.type === 'evidence') {
    correct = state.answer === challenge.answer;
  } else if (challenge.type === 'multi') {
    const selected = [...(state.selected || [])].sort();
    const expected = [...challenge.answer].sort();
    correct = JSON.stringify(selected) === JSON.stringify(expected);
  }
  stats.attempts = Number(stats.attempts || 0) + 1;
  storage.save('stats', stats);
  if (correct) handleCorrect();
  else handleWrong();
}

function handleCorrect() {
  if (!currentMission || currentPhase !== 'question') return;
  currentPhase = 'success';
  stats.correct = Number(stats.correct || 0) + 1;
  storage.save('stats', stats);
  progress.complete(currentMission.id);
  currentMission.correctArticles.forEach((id) => addToList('read-articles', String(id)));
  const solved = progress.getCompletedCount();
  if (solved >= 1) awardAchievement('first-rescue');
  if (solved >= 10) awardAchievement('rights-guide');
  if (solved >= MISSIONS.length) awardAchievement('all-rescues');
  renderMission();
  renderHome();
}

function handleWrong() {
  if (!currentMission || currentPhase !== 'question') return;
  currentPhase = 'wrong';
  stats.wrong = Number(stats.wrong || 0) + 1;
  storage.save('stats', stats);
  const wrongIds = getList('wrong-missions').filter((id) => id !== currentMission.id);
  wrongIds.unshift(currentMission.id);
  saveList('wrong-missions', wrongIds.slice(0, 20));
  renderMission();
}

function awardAchievement(id) {
  if (!achievementManager.achieve(id)) return;
  const badgeId = ACHIEVEMENT_BADGES[id];
  if (badgeId) badgeManager.award(badgeId);
}

function appendChallengeAnswer(target) {
  const challenge = CHALLENGES[currentMission.id];
  if (!challenge) return;

  const section = document.createElement('section');
  section.className = 'kr-challenge-answer';
  const heading = document.createElement('h3');
  heading.textContent = 'この問題の正しい答え';
  section.append(heading);

  if (challenge.type === 'order') {
    const list = document.createElement('ol');
    challenge.answer.forEach((index) => {
      const item = document.createElement('li');
      item.textContent = challenge.items[index];
      list.append(item);
    });
    section.append(list);
  } else if (challenge.type === 'classify') {
    const list = document.createElement('ul');
    challenge.rows.forEach((row) => {
      const item = document.createElement('li');
      item.textContent = row.text + ' → ' + row.answer;
      list.append(item);
    });
    section.append(list);
  } else if (challenge.type === 'evidence') {
    const answer = document.createElement('p');
    answer.textContent = challenge.options[challenge.answer];
    section.append(answer);
  } else if (challenge.type === 'multi') {
    const list = document.createElement('ul');
    challenge.options.filter((option) => challenge.answer.includes(option.id)).forEach((option) => {
      const item = document.createElement('li');
      item.textContent = option.label;
      list.append(item);
    });
    section.append(list);
  }
  target.append(section);
}

function renderReveal() {
  const target = $('#reveal-content');
  target.replaceChildren();
  const intro = document.createElement('p');
  intro.textContent = '正解は「' + getCorrectLabel(currentMission) + '」。';
  target.append(intro);
  appendChallengeAnswer(target);
  currentMission.correctArticles.forEach((id) => {
    const card = createArticleExplain(id);
    if (card) target.append(card);
  });
  const note = document.createElement('p');
  const challenge = CHALLENGES[currentMission.id];
  note.textContent = currentMission.explanation + (challenge?.note ? ' ' + challenge.note : '');
  target.append(note);
  currentMission.correctArticles.forEach((id) => addToList('read-articles', String(id)));
  renderHome();
}

function renderSuccess() {
  const challenge = CHALLENGES[currentMission.id];
  $('#success-summary').textContent = currentMission.explanation + (challenge?.note ? ' ' + challenge.note : '');
  const container = $('#success-articles');
  container.replaceChildren();
  currentMission.correctArticles.forEach((id) => {
    const article = articleMap.get(String(id));
    const card = createArticleExplain(id);
    if (article && card) container.append(card);
  });
  $('#success-action').textContent = currentMission.action;
  $('#success-caution').textContent = currentMission.caution;
}

function openHint() {
  if (!currentMission || currentPhase !== 'question') return;
  $('#hint-text').textContent = currentMission.hint;
  $('#hint-panel').hidden = false;
  setNaviImage($('#mission-guide-image'), 'hint');
  $('#mission-guide-text').textContent = NAVI.hint.message;
}

function showAnswer() {
  if (!currentMission) return;
  currentPhase = 'reveal';
  renderMission();
}

function startRandomMission() {
  randomPlayMode = true;
  const remaining = MISSIONS.filter((mission) => !progress.isCompleted(mission.id));
  randomReviewMode = remaining.length === 0;
  randomReviewQueue = randomReviewMode
    ? [...MISSIONS].sort(() => Math.random() - 0.5)
    : [];
  const next = randomReviewMode
    ? randomReviewQueue.shift()
    : remaining[Math.floor(Math.random() * remaining.length)];
  if (randomReviewMode) showToast('すべての相談を解決したよ！今回は復習に挑戦しよう。');
  openMission(next.id);
}

function finishMission() {
  if (!currentMission) return;
  const areaId = currentMission.area;
  currentMission = null;
  currentChoice = null;

  if (randomPlayMode && randomReviewMode) {
    if (randomReviewQueue.length) {
      showToast('復習できたね！次の相談も見てみよう。', BADGES[0].image);
      openMission(randomReviewQueue.shift().id);
    } else {
      randomPlayMode = false;
      randomReviewMode = false;
      goHome();
      showToast('復習おつかれさま！相談をひととおり見直したね。', BADGES[0].image);
    }
    return;
  }

  if (randomPlayMode) {
    const remaining = MISSIONS.filter((mission) => !progress.isCompleted(mission.id));
    if (remaining.length) {
      const next = remaining[Math.floor(Math.random() * remaining.length)];
      showToast('相談を解決！次の相談が届いたよ。', BADGES[0].image);
      openMission(next.id);
    } else {
      randomPlayMode = false;
      goHome();
      showToast('すべての相談を解決！町のレスキュー隊だね。', BADGES[0].image);
    }
    return;
  }
  openArea(areaId);
  showToast('相談を解決！新しい知識が図鑑に登録されたよ。', BADGES[0].image);
}

function openDictionary() {
  dictionaryFilter = 'すべて';
  $('#dictionary-search').value = '';
  updateDictionaryFilterButtons();
  renderDictionary();
  screenManager.show('screen-dictionary');
}

function updateDictionaryFilterButtons() {
  $$('[data-dict-filter]').forEach((button) => {
    button.classList.toggle('is-selected', button.dataset.dictFilter === dictionaryFilter);
  });
}

function renderDictionary() {
  const search = $('#dictionary-search').value.trim().toLowerCase();
  const read = new Set(getList('read-articles').map(String));
  const grid = $('#dictionary-grid');
  grid.replaceChildren();
  const filtered = ARTICLES.filter((article) => {
    const matchesSearch = !search || ('第' + article.id + '条' + article.title + article.short + article.summary).toLowerCase().includes(search);
    const matchesFilter = dictionaryFilter === 'すべて' || article.groups.includes(dictionaryFilter);
    return matchesSearch && matchesFilter;
  });

  if (!filtered.length) {
    const empty = document.createElement('div');
    empty.className = 'kr-empty';
    empty.textContent = '見つからなかったよ。別の言葉や条文番号でさがしてみよう。';
    grid.append(empty);
    return;
  }

  filtered.forEach((article) => {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'kr-article-card';
    button.dataset.articleId = article.id;
    const top = document.createElement('div');
    top.className = 'kr-article-card-top';
    const number = document.createElement('span');
    number.className = 'kr-article-number';
    number.textContent = '第' + article.id + '条';
    const status = document.createElement('span');
    status.className = 'kr-article-status';
    status.textContent = read.has(article.id) ? '登録済み ✓' : '未読';
    top.append(number, status);
    const title = document.createElement('h3');
    title.textContent = article.title;
    const detail = document.createElement('p');
    detail.textContent = article.category;
    button.append(top, title, detail);
    grid.append(button);
  });
}

function openArticle(articleId) {
  const article = articleMap.get(String(articleId));
  if (!article) return;
  addToList('read-articles', article.id);
  const body = $('#article-dialog-body');
  body.replaceChildren();

  const number = document.createElement('div');
  number.className = 'kr-dialog-number';
  number.textContent = '日本国憲法 第' + article.id + '条';
  const title = document.createElement('h2');
  title.className = 'kr-dialog-title';
  title.textContent = article.title;
  body.append(number, title);

  appendDialogSection(body, '条文の要点', article.summary);
  appendDialogSection(body, '小学生向けの説明', article.easy);
  appendDialogSection(body, '条文の一部', article.excerpt, true);
  appendDialogSection(body, '覚えておきたいこと', article.note);

  const related = MISSIONS.filter((mission) => mission.correctArticles.includes(article.id));
  if (related.length) {
    const section = document.createElement('div');
    section.className = 'kr-dialog-section';
    const heading = document.createElement('h3');
    heading.textContent = 'この条文が関係する相談';
    section.append(heading);
    related.slice(0, 4).forEach((mission) => {
      const button = document.createElement('button');
      button.type = 'button';
      button.className = 'kr-text-button';
      button.textContent = mission.title + ' →';
      button.addEventListener('click', () => {
        $('#article-dialog').close();
        openMission(mission.id);
      });
      section.append(button);
    });
    body.append(section);
  }

  const link = document.createElement('a');
  link.className = 'kr-source-link';
  link.href = CONSTITUTION_URL;
  link.target = '_blank';
  link.rel = 'noopener noreferrer';
  link.textContent = 'e-Gov法令検索で日本国憲法の全文を確認する ↗';
  body.append(link);
  renderDictionary();
  renderHome();
  const dialog = $('#article-dialog');
  if (typeof dialog.showModal === 'function') dialog.showModal();
  else showToast('条文：' + article.title);
}

function appendDialogSection(parent, headingText, content, quote = false) {
  const section = document.createElement('section');
  section.className = 'kr-dialog-section';
  const heading = document.createElement('h3');
  heading.textContent = headingText;
  const paragraph = document.createElement('p');
  paragraph.textContent = content;
  if (quote) paragraph.classList.add('kr-constitution-quote');
  section.append(heading, paragraph);
  parent.append(section);
}

function renderMonsters() {
  const discovered = new Set(getList('discovered-jammons'));
  const grid = $('#monster-grid');
  grid.replaceChildren();
  JAMMONS.forEach((jammon) => {
    const found = discovered.has(jammon.id);
    const card = document.createElement('article');
    card.className = 'kr-monster-card' + (found ? '' : ' is-unknown');
    const image = document.createElement('img');
    image.src = NAVIAN_ROOT + '/' + jammon.image + '.webp';
    image.alt = found ? jammon.name : '';
    image.loading = 'lazy';
    image.onerror = () => { image.hidden = true; };
    const status = document.createElement('span');
    status.className = 'kr-monster-status';
    status.textContent = found ? '発見済み' : '未発見';
    const title = document.createElement('strong');
    title.textContent = found ? jammon.name : '？？？';
    const description = document.createElement('p');
    description.textContent = found ? jammon.label + '：' + jammon.description : '町の相談を調べて出会おう。';
    card.append(image, status, title, description);
    grid.append(card);
  });
}

function renderRecords() {
  const solved = progress.getCompletedCount();
  const read = getList('read-articles').length;
  const discovered = getList('discovered-jammons').length;
  const overview = $('#record-overview');
  overview.replaceChildren();
  [
    { label: '解決した相談', value: solved + ' / ' + MISSIONS.length },
    { label: '図鑑に登録した条文', value: read + ' / ' + ARTICLES.length },
    { label: '出会ったジャマモン', value: discovered + ' / ' + JAMMONS.length }
  ].forEach((item) => {
    const card = document.createElement('div');
    card.className = 'kr-record-card';
    const label = document.createElement('span');
    label.textContent = item.label;
    const value = document.createElement('strong');
    value.textContent = item.value;
    card.append(label, value);
    overview.append(card);
  });

  const badgeGrid = $('#badge-grid');
  badgeGrid.replaceChildren();
  BADGES.forEach((badge) => {
    const earned = badgeManager.has(badge.id);
    const card = document.createElement('div');
    card.className = 'kr-badge-card' + (earned ? '' : ' is-locked');
    const image = document.createElement('img');
    image.src = badge.image;
    image.alt = '';
    image.onerror = () => { image.hidden = true; };
    const text = document.createElement('div');
    const title = document.createElement('strong');
    title.textContent = earned ? badge.name : '？？？';
    const detail = document.createElement('span');
    detail.textContent = earned ? badge.description : 'まだ獲得していません';
    text.append(title, detail);
    card.append(image, text);
    badgeGrid.append(card);
  });

  const wrongList = $('#wrong-list');
  wrongList.replaceChildren();
  const wrongIds = getList('wrong-missions').filter((id) => !progress.isCompleted(id));
  if (!wrongIds.length) {
    const empty = document.createElement('div');
    empty.className = 'kr-empty';
    empty.textContent = '今のところ、やり直しが必要な相談はないよ。';
    wrongList.append(empty);
  } else {
    wrongIds.forEach((id) => {
      const mission = missionMap.get(id);
      if (!mission) return;
      const row = document.createElement('div');
      row.className = 'kr-wrong-item';
      const title = document.createElement('strong');
      title.textContent = mission.title;
      const button = document.createElement('button');
      button.type = 'button';
      button.dataset.missionId = id;
      button.textContent = 'もう一度挑戦 →';
      row.append(title, button);
      wrongList.append(row);
    });
  }
}

function openMonsters() {
  renderMonsters();
  screenManager.show('screen-monsters');
}

function openRecords() {
  renderRecords();
  screenManager.show('screen-records');
}

document.addEventListener(EDU_EVENTS.CORRECT, handleCorrect);
document.addEventListener(EDU_EVENTS.WRONG, handleWrong);
document.addEventListener(EDU_EVENTS.BADGE, (event) => {
  const badge = event.detail?.badge;
  if (badge) showToast('バッジ「' + badge.name + '」を獲得！', badge.image);
});
document.addEventListener(EDU_EVENTS.ACHIEVEMENT, (event) => {
  const achievement = event.detail?.achievement;
  if (achievement?.name) showToast('達成！ ' + achievement.name);
});
document.addEventListener(EDU_EVENTS.STORAGE_ERROR, (event) => {
  console.warn('[憲法レスキュー] 保存に関する通知:', event.detail);
});

document.addEventListener('click', (event) => {
  const filterButton = event.target.closest('[data-dict-filter]');
  if (filterButton) {
    dictionaryFilter = filterButton.dataset.dictFilter;
    updateDictionaryFilterButtons();
    renderDictionary();
    return;
  }

  const areaButton = event.target.closest('[data-area-id]');
  if (areaButton) {
    openArea(areaButton.dataset.areaId);
    return;
  }

  const missionButton = event.target.closest('[data-mission-id]');
  if (missionButton) {
    openMission(missionButton.dataset.missionId);
    return;
  }

  const articleButton = event.target.closest('[data-article-id]');
  if (articleButton) {
    openArticle(articleButton.dataset.articleId);
    return;
  }

  const actionButton = event.target.closest('[data-action]');
  if (!actionButton) return;
  const action = actionButton.dataset.action;
  if (action === 'home' || action === 'back-home') { randomPlayMode = false; randomReviewMode = false; randomReviewQueue = []; goHome(); }
  else if (action === 'start-random') startRandomMission();
  else if (action === 'open-map') goMap();
  else if (action === 'open-dictionary') openDictionary();
  else if (action === 'open-monsters') openMonsters();
  else if (action === 'open-records') openRecords();
  else if (action === 'return-area') {
    randomPlayMode = false;
    randomReviewMode = false;
    randomReviewQueue = [];
    if (currentMission) openArea(currentMission.area);
    else openArea(currentAreaId);
  }
  else if (action === 'begin-mission' || action === 'retry-question') startQuestion();
  else if (action === 'show-hint') openHint();
  else if (action === 'reveal-answer') showAnswer();
  else if (action === 'finish-mission') finishMission();
});

$('#dictionary-search').addEventListener('input', renderDictionary);
$('#article-dialog').addEventListener('click', (event) => {
  if (event.target === $('#article-dialog')) $('#article-dialog').close();
});

renderHome();
screenManager.show('screen-home');
