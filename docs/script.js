const EMOJI_MAP = {
  rock: "✊",
  paper: "✋",
  scissors: "✌️",
};

const CHOICES = ["rock", "paper", "scissors"];
const RULE_DESCRIPTIONS = {
  "rock-scissors": "Rock crushes Scissors",
  "paper-rock": "Paper covers Rock",
  "scissors-paper": "Scissors cuts Paper",
};

const USERS_KEY = "rps_web_users_v1";
const SESSION_KEY = "rps_web_current_user_v1";

// Views
const loginView = document.getElementById("loginView");
const dashboardView = document.getElementById("dashboardView");
const playView = document.getElementById("playView");

// Auth elements
const tabLogin = document.getElementById("tabLogin");
const tabRegister = document.getElementById("tabRegister");
const authForm = document.getElementById("authForm");
const usernameInput = document.getElementById("usernameInput");
const passwordInput = document.getElementById("passwordInput");
const authError = document.getElementById("authError");
const authSubmitBtn = document.getElementById("authSubmitBtn");

// Dashboard elements
const dashUsernameEl = document.getElementById("dashUsername");
const dashStatusBadge = document.getElementById("dashStatusBadge");
const dashWinsEl = document.getElementById("dashWins");
const dashTiesEl = document.getElementById("dashTies");
const dashLossesEl = document.getElementById("dashLosses");
const dashWinRateEl = document.getElementById("dashWinRate");
const dashStartGameBtn = document.getElementById("dashStartGameBtn");
const logoutFromDashBtn = document.getElementById("logoutFromDashBtn");

// Play arena elements
const playUsernameEl = document.getElementById("playUsername");
const backToDashBtn = document.getElementById("backToDashBtn");
const startGameBtn = document.getElementById("startGameBtn");
const stopGameBtn = document.getElementById("stopGameBtn");
const resetBtn = document.getElementById("resetBtn");
const logoutFromPlayBtn = document.getElementById("logoutFromPlayBtn");

const playerScoreEl = document.getElementById("playerScore");
const tiesScoreEl = document.getElementById("tiesScore");
const computerScoreEl = document.getElementById("computerScore");
const winRateEl = document.getElementById("winRate");
const streakCountEl = document.getElementById("streakCount");
const roundBadgeEl = document.getElementById("roundBadge");
const gameStatusPill = document.getElementById("gameStatusPill");

const playerCardEl = document.getElementById("playerCard");
const computerCardEl = document.getElementById("computerCard");
const playerEmojiEl = document.getElementById("playerEmoji");
const computerEmojiEl = document.getElementById("computerEmoji");
const playerChoiceLabelEl = document.getElementById("playerChoiceLabel");
const computerChoiceLabelEl = document.getElementById("computerChoiceLabel");
const resultBannerEl = document.getElementById("resultBanner");
const historyListEl = document.getElementById("historyList");
const choiceButtons = document.querySelectorAll(".choice-btn");

let authMode = "login";
let currentUsername = null;

function createEmptyState() {
  return {
    is_running: false,
    player_score: 0,
    computer_score: 0,
    ties: 0,
    round_number: 0,
    streak: 0,
    history: [],
  };
}

function loadUsers() {
  try {
    return JSON.parse(localStorage.getItem(USERS_KEY) || "{}");
  } catch {
    return {};
  }
}

function saveUsers(users) {
  localStorage.setItem(USERS_KEY, JSON.stringify(users));
}

function getCurrentState() {
  const users = loadUsers();
  return users[currentUsername]?.state || createEmptyState();
}

function saveCurrentState(state) {
  const users = loadUsers();
  if (!users[currentUsername]) return;
  users[currentUsername].state = state;
  saveUsers(users);
}

function computeWinRate(state) {
  const decided = state.player_score + state.computer_score;
  return decided > 0 ? Math.round((state.player_score / decided) * 100) : 0;
}

function showView(viewName) {
  loginView.classList.add("hidden");
  dashboardView.classList.add("hidden");
  playView.classList.add("hidden");

  if (viewName === "login") loginView.classList.remove("hidden");
  else if (viewName === "dashboard") dashboardView.classList.remove("hidden");
  else if (viewName === "play") playView.classList.remove("hidden");
}

function capitalize(word) {
  return word.charAt(0).toUpperCase() + word.slice(1);
}

function syncGameRunningUI(isRunning) {
  startGameBtn.disabled = isRunning;
  stopGameBtn.disabled = !isRunning;
  choiceButtons.forEach((btn) => {
    btn.disabled = !isRunning;
  });

  gameStatusPill.textContent = isRunning ? "Running" : "Stopped";
  gameStatusPill.className = `status-pill ${isRunning ? "running" : "stopped"}`;

  dashStatusBadge.textContent = isRunning ? "Game Active" : "Game Stopped";
  dashStatusBadge.className = `status-pill ${isRunning ? "running" : "stopped"}`;
}

function updateUI(username, state) {
  const winRate = computeWinRate(state);

  dashUsernameEl.textContent = username;
  dashWinsEl.textContent = state.player_score;
  dashTiesEl.textContent = state.ties;
  dashLossesEl.textContent = state.computer_score;
  dashWinRateEl.textContent = `${winRate}%`;

  playUsernameEl.textContent = username;
  playerScoreEl.textContent = state.player_score;
  tiesScoreEl.textContent = state.ties;
  computerScoreEl.textContent = state.computer_score;
  winRateEl.textContent = `${winRate}%`;
  streakCountEl.textContent = state.streak;
  roundBadgeEl.textContent = `Round ${state.round_number}`;

  syncGameRunningUI(state.is_running);
  renderHistory(state.history);
}

function renderHistory(history) {
  if (!history || history.length === 0) {
    historyListEl.innerHTML = '<li class="history-empty">No rounds played yet. Start the match!</li>';
    return;
  }

  historyListEl.innerHTML = history
    .slice(0, 10)
    .map(
      (item) => `
      <li class="history-item">
        <span><strong>#${item.round}</strong> · You ${EMOJI_MAP[item.player]} vs Computer ${EMOJI_MAP[item.computer]}</span>
        <span class="pill ${item.outcome}">${item.outcome}</span>
      </li>`
    )
    .join("");
}

function applyOutcomeStyles(outcome) {
  playerCardEl.classList.remove("winner", "loser", "tie", "shake");
  computerCardEl.classList.remove("winner", "loser", "tie", "shake");
  resultBannerEl.classList.remove("win", "lose", "tie", "neutral");

  void playerCardEl.offsetWidth;
  playerCardEl.classList.add("shake");
  computerCardEl.classList.add("shake");

  if (outcome === "win") {
    playerCardEl.classList.add("winner");
    computerCardEl.classList.add("loser");
    resultBannerEl.classList.add("win");
  } else if (outcome === "lose") {
    playerCardEl.classList.add("loser");
    computerCardEl.classList.add("winner");
    resultBannerEl.classList.add("lose");
  } else {
    playerCardEl.classList.add("tie");
    computerCardEl.classList.add("tie");
    resultBannerEl.classList.add("tie");
  }
}

function determineWinner(playerChoice, computerChoice) {
  if (playerChoice === computerChoice) {
    return ["tie", `Both chose ${capitalize(playerChoice)} — It's a Tie!`];
  } else if (
    (playerChoice === "rock" && computerChoice === "scissors") ||
    (playerChoice === "paper" && computerChoice === "rock") ||
    (playerChoice === "scissors" && computerChoice === "paper")
  ) {
    const reason = RULE_DESCRIPTIONS[`${playerChoice}-${computerChoice}`];
    return ["win", `${reason} — You Win!`];
  } else {
    const reason = RULE_DESCRIPTIONS[`${computerChoice}-${playerChoice}`];
    return ["lose", `${reason} — Computer Wins!`];
  }
}

// Auth tabs
tabLogin.addEventListener("click", () => {
  authMode = "login";
  tabLogin.classList.add("active");
  tabRegister.classList.remove("active");
  authSubmitBtn.textContent = "Login";
  passwordInput.autocomplete = "current-password";
  authError.classList.add("hidden");
});

tabRegister.addEventListener("click", () => {
  authMode = "register";
  tabRegister.classList.add("active");
  tabLogin.classList.remove("active");
  authSubmitBtn.textContent = "Create Account";
  passwordInput.autocomplete = "new-password";
  authError.classList.add("hidden");
});

authForm.addEventListener("submit", (e) => {
  e.preventDefault();
  authError.classList.add("hidden");

  const username = usernameInput.value.trim();
  const password = passwordInput.value;
  const users = loadUsers();

  if (authMode === "register") {
    if (username.length < 2 || password.length < 3) {
      authError.textContent = "Username (min 2 chars) and password (min 3 chars) required.";
      authError.classList.remove("hidden");
      return;
    }
    if (users[username]) {
      authError.textContent = "Username already exists.";
      authError.classList.remove("hidden");
      return;
    }
    users[username] = { password, state: createEmptyState() };
    saveUsers(users);
  } else {
    if (!users[username] || users[username].password !== password) {
      authError.textContent = "Invalid username or password.";
      authError.classList.remove("hidden");
      return;
    }
  }

  currentUsername = username;
  localStorage.setItem(SESSION_KEY, username);
  updateUI(username, users[username].state);
  showView("dashboard");
});

function startGame(goToPlay = false) {
  const state = getCurrentState();
  state.is_running = true;
  saveCurrentState(state);
  updateUI(currentUsername, state);
  resultBannerEl.className = "result-banner neutral";
  resultBannerEl.innerHTML = 'Game started! Choose Rock, Paper, or Scissors (or press <strong>R</strong>, <strong>P</strong>, <strong>S</strong>)';
  if (goToPlay) showView("play");
}

function stopGame() {
  const state = getCurrentState();
  state.is_running = false;
  saveCurrentState(state);
  updateUI(currentUsername, state);
  resultBannerEl.className = "result-banner tie";
  resultBannerEl.textContent = "Game stopped. Click Start to resume playing.";
}

function playMove(choice) {
  const state = getCurrentState();
  if (!state.is_running) return;

  const computerChoice = CHOICES[Math.floor(Math.random() * CHOICES.length)];
  const [outcome, message] = determineWinner(choice, computerChoice);

  state.round_number += 1;
  if (outcome === "win") {
    state.player_score += 1;
    state.streak += 1;
  } else if (outcome === "lose") {
    state.computer_score += 1;
    state.streak = 0;
  } else {
    state.ties += 1;
  }

  const roundRecord = {
    round: state.round_number,
    player: choice,
    computer: computerChoice,
    outcome,
    message,
  };
  state.history.unshift(roundRecord);
  state.history = state.history.slice(0, 20);
  saveCurrentState(state);

  playerEmojiEl.textContent = EMOJI_MAP[choice];
  computerEmojiEl.textContent = EMOJI_MAP[computerChoice];
  playerChoiceLabelEl.textContent = capitalize(choice);
  computerChoiceLabelEl.textContent = capitalize(computerChoice);
  resultBannerEl.textContent = message;

  applyOutcomeStyles(outcome);
  updateUI(currentUsername, state);
}

function resetGame() {
  const state = getCurrentState();
  const isRunning = state.is_running;
  const fresh = createEmptyState();
  fresh.is_running = isRunning;
  saveCurrentState(fresh);

  playerCardEl.className = "fighter-card";
  computerCardEl.className = "fighter-card";
  playerEmojiEl.textContent = "❔";
  computerEmojiEl.textContent = "💻";
  playerChoiceLabelEl.textContent = "Make your move";
  computerChoiceLabelEl.textContent = "Waiting...";
  resultBannerEl.className = "result-banner neutral";
  resultBannerEl.textContent = "Score reset!";

  updateUI(currentUsername, fresh);
}

function logout() {
  currentUsername = null;
  localStorage.removeItem(SESSION_KEY);
  passwordInput.value = "";
  showView("login");
}

dashStartGameBtn.addEventListener("click", () => startGame(true));
startGameBtn.addEventListener("click", () => startGame(false));
stopGameBtn.addEventListener("click", stopGame);
backToDashBtn.addEventListener("click", () => showView("dashboard"));
resetBtn.addEventListener("click", resetGame);
logoutFromDashBtn.addEventListener("click", logout);
logoutFromPlayBtn.addEventListener("click", logout);

choiceButtons.forEach((btn) => {
  btn.addEventListener("click", () => playMove(btn.dataset.choice));
});

document.addEventListener("keydown", (event) => {
  if (playView.classList.contains("hidden")) return;
  const key = event.key.toLowerCase();
  if (key === "r") playMove("rock");
  else if (key === "p") playMove("paper");
  else if (key === "s") playMove("scissors");
  else if (key === "escape") resetGame();
});

// Restore session on load
const savedUser = localStorage.getItem(SESSION_KEY);
const users = loadUsers();
if (savedUser && users[savedUser]) {
  currentUsername = savedUser;
  updateUI(savedUser, users[savedUser].state);
  showView("dashboard");
} else {
  showView("login");
}
