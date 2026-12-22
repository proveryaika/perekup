const SUPABASE_URL = "https://stypprlycipkfvjtgkix.supabase.co";
const SUPABASE_KEY = "sb_publishable_sey5f_fOqnD-DVPVDCtM4A_wz42rYKD";

let sb = null;
try {
  sb = window.supabase.createClient(SUPABASE_URL, SUPABASE_KEY);
} catch (e) {
  console.warn("Supabase fallback:", e);
}

const MODELS = [
  { name: "iPhone 11", storage: "128GB", base: 14500 },
  { name: "iPhone 12", storage: "128GB", base: 20500 },
  { name: "iPhone 13", storage: "128GB", base: 29000 },
  { name: "iPhone 13 Pro", storage: "256GB", base: 38000 },
  { name: "iPhone 14 Pro", storage: "256GB", base: 52000 },
  { name: "iPhone 15", storage: "128GB", base: 54000 },
  { name: "iPhone 15 Pro Max", storage: "256GB", base: 78000 },
  { name: "Samsung S23", storage: "256GB", base: 34000 },
  { name: "Xiaomi 13T", storage: "256GB", base: 22000 }
];

const COLORS = ["Чёрный", "Белый", "Титановый", "Синий", "Фиолетовый"];
const DESCRIPTIONS = [
  "Срочно нужны деньги на кредит, торг у капота",
  "Пользовалась девушка, всегда в чехле и стекле",
  "Нашёл в такси, пароль не знаю, на запчасти",
  "Идеал, полный комплект, любые проверки",
  "Менялся экран, в остальном пушка, летает",
  "Перекупам не звонить! Отдам только в хорошие руки"
];

let player = {
  id: getPlayerId(),
  username: "Перекуп_" + Math.floor(100 + Math.random() * 899),
  balance: 15000,
  reputation: 10,
  xp: 0,
  level: 1,
  day: 1,
  energy: 100,
  perks: { eye: 0, bargain: 0, repair: 0 }
};

let inventory = [];
let market = [];
let activeChat = null;
let inspectTarget = null;
let cloudReady = false;

function getPlayerId() {
  const tgId = window.Telegram && window.Telegram.WebApp && window.Telegram.WebApp.initDataUnsafe && window.Telegram.WebApp.initDataUnsafe.user ? window.Telegram.WebApp.initDataUnsafe.user.id : null;
  if (tgId) return "tg_" + tgId;
  let localId = localStorage.getItem("trubabuy_uid");
  if (!localId) {
    localId = "web_" + Math.random().toString(36).slice(2, 11);
    localStorage.setItem("trubabuy_uid", localId);
  }
  return localId;
}

function fmt(num) {
  return Math.round(num).toLocaleString("ru-RU") + " ₽";
}

function toast(msg) {
  const el = document.getElementById("toast");
  el.textContent = msg;
  el.classList.add("show");
  clearTimeout(el._t);
  el._t = setTimeout(() => el.classList.remove("show"), 2600);
}

function addLog(text) {
  const log = document.getElementById("event-log");
  const item = document.createElement("div");
  item.className = "log-item";
  item.textContent = "День " + player.day + ": " + text;
  log.prepend(item);
}

async function initGame() {
  if (window.Telegram && window.Telegram.WebApp) {
    window.Telegram.WebApp.ready();
    window.Telegram.WebApp.expand();
    const tgUser = window.Telegram.WebApp.initDataUnsafe ? window.Telegram.WebApp.initDataUnsafe.user : null;
    if (tgUser && tgUser.first_name) player.username = tgUser.first_name;
  }

  const savedLocal = localStorage.getItem("trubabuy_save");
  if (savedLocal) {
    try {
      const parsed = JSON.parse(savedLocal);
      player = Object.assign({}, player, parsed.player);
      inventory = parsed.inventory || [];
    } catch (e) {}
  }

  await syncFromCloud();
  refreshMarket(false);
  updateUI();
  addLog("Добро пожаловать в ТрубаБай! Ищи выгодные трубы и поднимай банк.");
}

async function syncFromCloud() {
  if (!sb) return;
  try {
    const res = await sb.from("players").select("*").eq("id", player.id).maybeSingle();
    if (res.error) throw res.error;

    if (res.data) {
      player = Object.assign({}, player, res.data);
      const invRes = await sb.from("inventory").select("*").eq("player_id", player.id);
      if (invRes.data) inventory = invRes.data;
    } else {
      await sb.from("players").insert({
        id: player.id,
        username: player.username,
        balance: player.balance,
        reputation: player.reputation,
        xp: player.xp,
        level: player.level,
        day: player.day,
        energy: player.energy,
        perks: player.perks
      });
    }
    cloudReady = true;
    document.getElementById("sb-sync").textContent = "☁️✅";
  } catch (e) {
    cloudReady = false;
    document.getElementById("sb-sync").textContent = "📴";
  }
}

async function saveState() {
  localStorage.setItem("trubabuy_save", JSON.stringify({ player: player, inventory: inventory }));
  updateUI();
  if (!sb || !cloudReady) return;
  try {
    await sb.from("players").upsert({
      id: player.id,
      username: player.username,
      balance: player.balance,
      reputation: player.reputation,
      xp: player.xp,
      level: player.level,
      day: player.day,
      energy: player.energy,
      perks: player.perks,
      updated_at: new Date().toISOString()
    });
  } catch (e) {}
}

function gainXP(amount) {
  player.xp += amount;
  const need = player.level * 100;
  if (player.xp >= need) {
    player.xp -= need;
    player.level += 1;
    toast("🎉 Новый уровень: " + player.level + "!");
    addLog("Апнул " + player.level + " уровень перекупа!");
  }
}

function updateUI() {
  document.getElementById("sb-day").textContent = "День " + player.day;
  document.getElementById("sb-energy").textContent = "⚡ " + player.energy + "%";
  document.getElementById("sb-balance").textContent = fmt(player.balance);
  document.getElementById("home-balance").textContent = fmt(player.balance);
  document.getElementById("home-rep").textContent = player.reputation;
  document.getElementById("home-level").textContent = player.level;
  document.getElementById("home-xp").textContent = player.xp;
  document.getElementById("home-inv-count").textContent = inventory.length;
  document.getElementById("player-name-input").value = player.username;

  const badge = document.getElementById("chat-badge");
  if (activeChat) badge.classList.remove("hidden");
  else badge.classList.add("hidden");
}

function openApp(name) {
  document.querySelectorAll(".screen").forEach(s => s.classList.remove("active"));
  document.getElementById("screen-" + name).classList.add("active");
  if (name === "market") renderMarket();
  if (name === "chats") renderChat();
  if (name === "inventory") renderInventory();
  if (name === "repair") renderRepair();
  if (name === "perks") renderPerks();
  if (name === "top") loadLeaderboard();
}

function goHome() {
  document.querySelectorAll(".screen").forEach(s => s.classList.remove("active"));
  document.getElementById("screen-home").classList.add("active");
  updateUI();
}

function nextDay() {
  player.day += 1;
  player.energy = 100;
  refreshMarket(false);
  addLog("Наступил новый день. Энергия 100%, лента объявлений обновилась.");
  toast("☀️ День " + player.day);
  saveState();
}

function generateListing() {
  const m = MODELS[Math.floor(Math.random() * MODELS.length)];
  const color = COLORS[Math.floor(Math.random() * COLORS.length)];
  const roll = Math.random();

  let battery = Math.floor(72 + Math.random() * 28);
  let screen_status = "ok";
  let face_id = true;
  let icloud_lock = false;
  let desc = DESCRIPTIONS[Math.floor(Math.random() * DESCRIPTIONS.length)];

  if (roll < 0.12) {
    icloud_lock = true;
    desc = "Нашёл на лавочке, висит на активации iCloud, на запчасти";
  } else if (roll < 0.32) {
    screen_status = "cracked";
  } else if (roll < 0.50) {
    screen_status = "china";
  }

  if (Math.random() < 0.18 && m.name.indexOf("iPhone") === 0) {
    face_id = false;
  }

  let realValue = m.base;
  if (battery < 80) realValue -= Math.round(m.base * 0.1);
  if (screen_status === "cracked") realValue -= Math.round(m.base * 0.28);
  if (screen_status === "china") realValue -= Math.round(m.base * 0.16);
  if (!face_id) realValue -= Math.round(m.base * 0.22);
  if (icloud_lock) realValue = Math.round(m.base * 0.22);

  const priceFactor = 0.72 + Math.random() * 0.45;
  const askPrice = Math.max(2500, Math.round((realValue * priceFactor) / 100) * 100);
  const minPrice = Math.round((askPrice * (0.78 - player.perks.bargain * 0.03)) / 100) * 100;

  return {
    id: "lot_" + Math.random().toString(36).slice(2, 9),
    model: m.name,
    storage: m.storage,
    color: color,
    base_price: m.base,
    market_price: realValue,
    ask_price: askPrice,
    min_price: minPrice,
    battery: battery,
    screen_status: screen_status,
    face_id: face_id,
    icloud_lock: icloud_lock,
    desc: desc
  };
}
function refreshMarket(spendEnergy) {
  if (spendEnergy) {
    if (player.energy < 10) return toast("Мало энергии! Поспи до следующего дня.");
    player.energy -= 10;
    saveState();
  }
  market = Array.from({ length: 6 }, generateListing);
  renderMarket();
}

function renderMarket() {
  const box = document.getElementById("market-list");
  box.innerHTML = "";
  const eyeLvl = player.perks.eye;

  market.forEach(lot => {
    const card = document.createElement("div");
    card.className = "card";

    let tagsHtml = '<span class="tag">' + lot.color + '</span><span class="tag">' + lot.storage + '</span>';
    if (eyeLvl >= 1) {
      tagsHtml += '<span class="tag ' + (lot.battery < 80 ? "warn" : "good") + '">АКБ ' + lot.battery + '%</span>';
      if (lot.screen_status === "china") tagsHtml += '<span class="tag warn">Китай дисплей</span>';
      if (lot.screen_status === "cracked") tagsHtml += '<span class="tag bad">Разбит экран</span>';
    } else {
      tagsHtml += '<span class="tag">Состояние: по фото не ясно</span>';
    }

    if (eyeLvl >= 2) {
      tagsHtml += '<span class="tag good">Рынок: ~' + fmt(lot.market_price) + '</span>';
    }

    card.innerHTML =
      '<div class="card-row">' +
        '<div class="phone-title">' + lot.model + ' (' + lot.storage + ')</div>' +
        '<div class="price-tag">' + fmt(lot.ask_price) + '</div>' +
      '</div>' +
      '<div class="seller-note">«' + lot.desc + '»</div>' +
      '<div class="tags">' + tagsHtml + '</div>' +
      '<div class="btn-row">' +
        '<button class="btn gray" onclick="startChat(\'' + lot.id + '\')">💬 Торговаться</button>' +
        '<button class="btn green" onclick="goInspect(\'' + lot.id + '\', ' + lot.ask_price + ')">🤝 На встречу</button>' +
      '</div>';
    box.appendChild(card);
  });
}

function startChat(lotId) {
  const lot = market.find(x => x.id === lotId);
  if (!lot) return;
  activeChat = {
    lot: lot,
    currentOffer: lot.ask_price,
    patience: 3,
    closed: false,
    messages: [
      { from: "them", text: "Привет! Продаю " + lot.model + " за " + fmt(lot.ask_price) + ". Без глупых вопросов." }
    ]
  };
  openApp("chats");
}

function renderChat() {
  const view = document.getElementById("chat-view");
  if (!activeChat) {
    view.innerHTML = '<div class="card">Активных диалогов нет. Выбери объявление в «ТрубаВито».</div>';
    return;
  }

  const lot = activeChat.lot;
  const currentOffer = activeChat.currentOffer;
  const patience = activeChat.patience;
  const closed = activeChat.closed;
  const softDrop = Math.round((currentOffer * 0.9) / 100) * 100;
  const hardDrop = Math.round((currentOffer * 0.78) / 100) * 100;

  let msgsHtml = activeChat.messages.map(m => '<div class="msg ' + m.from + '">' + m.text + '</div>').join("");

  let controlsHtml = closed
    ? '<button class="btn gray" onclick="activeChat=null; openApp(\'market\')">Вернуться в ленту</button>'
    : '<div class="btn-row" style="margin-bottom:8px;">' +
        '<button class="btn gray" onclick="bargain(' + softDrop + ', 1)">Предложить ' + fmt(softDrop) + '</button>' +
        '<button class="btn orange" onclick="bargain(' + hardDrop + ', 2)">Жёстко: ' + fmt(hardDrop) + '</button>' +
      '</div>' +
      '<button class="btn green" onclick="goInspect(\'' + lot.id + '\', ' + currentOffer + ')">🤝 Забрать за ' + fmt(currentOffer) + '</button>';

  view.innerHTML =
    '<div class="card">' +
      '<div class="card-row"><b>' + lot.model + '</b><span class="price-tag">' + fmt(currentOffer) + '</span></div>' +
      '<div class="seller-note">Терпение продавца: ' + "❤️".repeat(Math.max(0, patience)) + '</div>' +
    '</div>' +
    '<div class="chat-box">' + msgsHtml + '</div>' + controlsHtml;
}

function bargain(offer, risk) {
  if (!activeChat || activeChat.closed) return;
  const lot = activeChat.lot;
  activeChat.messages.push({ from: "me", text: "Брат, заберу прямо сейчас за " + fmt(offer) + ", наличка на руках." });

  const bonus = player.perks.bargain * 600;
  if (offer >= lot.min_price - bonus) {
    activeChat.currentOffer = offer;
    activeChat.messages.push({ from: "them", text: "Ладно, по рукам за " + fmt(offer) + ". Выезжай на встречу." });
    gainXP(10);
  } else {
    activeChat.patience -= risk;
    if (activeChat.patience <= 0) {
      activeChat.closed = true;
      activeChat.messages.push({ from: "them", text: "Иди лесом с такими ценами, перекуп! Я в блок." });
      market = market.filter(x => x.id !== lot.id);
    } else {
      const counter = Math.round(((activeChat.currentOffer + lot.min_price) / 2) / 100) * 100;
      activeChat.currentOffer = counter;
      activeChat.messages.push({ from: "them", text: "Мало! Минимум " + fmt(counter) + " отдам, дешевле самому пригодится." });
    }
  }
  renderChat();
}

function goInspect(lotId, agreedPrice) {
  const lot = market.find(x => x.id === lotId);
  if (!lot) return;
  if (player.energy < 15) return toast("Не хватает энергии (нужно 15⚡)!");

  player.energy -= 15;
  inspectTarget = { lot: lot, agreedPrice: agreedPrice, checked: false };
  saveState();
  openApp("inspect");
  renderInspect();
}
async function loadLeaderboard() {
  const box = document.getElementById("top-list");
  if (!sb || !cloudReady) {
    box.innerHTML = '<div class="card">Облако Supabase пока не подключено. Выполни SQL-скрипт в Supabase, и здесь появится общий топ игроков!</div>';
    return;
  }

  box.innerHTML = '<div class="card">Загрузка рейтинга...</div>';
  const res = await sb.from("players").select("username, balance, level").order("balance", { ascending: false }).limit(15);

  if (res.error || !res.data) {
    box.innerHTML = '<div class="card">Не удалось загрузить топ.</div>';
    return;
  }

  box.innerHTML = res.data.map(function(u, i) {
    return '<div class="card card-row">' +
      '<div><b>#' + (i + 1) + ' ' + u.username + '</b> <span class="tag">Ур. ' + u.level + '</span></div>' +
      '<div class="price-tag">' + fmt(u.balance) + '</div>' +
    '</div>';
  }).join("");
}

initGame();
