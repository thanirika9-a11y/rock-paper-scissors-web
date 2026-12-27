const EMOJI_MAP = {
  rock: "✊",
  paper: "✋",
  scissors: "✌️",
};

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
let isBusy = false;
let currentState = null;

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
  currentState = state;

  // Dashboard updates
  dashUsernameEl.textContent = username;
  dashWinsEl.textContent = state.player_score;
  dashTiesEl.textContent = state.ties;
  dashLossesEl.textContent = state.computer_score;
  dashWinRateEl.textContent = `${state.win_rate}%`;

  // Play arena updates
  playUsernameEl.textContent = username;
  playerScoreEl.textContent = state.player_score;
  tiesScoreEl.textContent = state.ties;
  computerScoreEl.textContent = state.computer_score;
  winRateEl.textContent = `${state.win_rate}%`;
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

// Auth tab switching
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

authForm.addEventListener("submit", async (e) => {
  e.preventDefault();
  authError.classList.add("hidden");

  const defaultLabel = authMode === "login" ? "Login" : "Create Account";
  authSubmitBtn.disabled = true;
  authSubmitBtn.textContent = authMode === "login" ? "Logging in..." : "Creating account...";

  try {
    if (window.location.protocol === "file:") {
      authError.innerHTML = 'You opened <code>index.html</code> as a file. Please open <a href="http://127.0.0.1:8000" style="color:#5eead4;text-decoration:underline;">http://127.0.0.1:8000</a> in your browser.';
      authError.classList.remove("hidden");
      return;
    }

    const endpoint = authMode === "login" ? "/api/login" : "/api/register";
    const res = await fetch(endpoint, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        username: usernameInput.value.trim(),
        password: passwordInput.value,
      }),
    });

    const data = await res.json();
    if (!res.ok) {
      authError.textContent = data.error || "Authentication failed.";
      authError.classList.remove("hidden");
      return;
    }

    updateUI(data.username, data.state);
    showView("dashboard");
  } catch (err) {
    authError.textContent = "Unable to reach server. Make sure python app.py is running at http://127.0.0.1:8000.";
    authError.classList.remove("hidden");
  } finally {
    authSubmitBtn.disabled = false;
    authSubmitBtn.textContent = defaultLabel;
  }
});

async function startGame(goToPlay = false) {
  const res = await fetch("/api/game/start", { method: "POST" });
  const data = await res.json();
  if (res.ok) {
    updateUI(playUsernameEl.textContent, data.state);
    resultBannerEl.className = "result-banner neutral";
    resultBannerEl.innerHTML = 'Game started! Choose Rock, Paper, or Scissors (or press <strong>R</strong>, <strong>P</strong>, <strong>S</strong>)';
    if (goToPlay) showView("play");
  }
}

async function stopGame() {
  const res = await fetch("/api/game/stop", { method: "POST" });
  const data = await res.json();
  if (res.ok) {
    updateUI(playUsernameEl.textContent, data.state);
    resultBannerEl.className = "result-banner tie";
    resultBannerEl.textContent = "Game stopped. Click Start to resume playing.";
  }
}

async function playMove(choice) {
  if (isBusy || !currentState?.is_running) return;
  isBusy = true;

  try {
    const response = await fetch("/api/play", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ choice }),
    });

    const data = await response.json();
    if (!response.ok) throw new Error(data.error || "Failed to play round.");

    const { round, state } = data;
    playerEmojiEl.textContent = EMOJI_MAP[round.player];
    computerEmojiEl.textContent = EMOJI_MAP[round.computer];
    playerChoiceLabelEl.textContent = capitalize(round.player);
    computerChoiceLabelEl.textContent = capitalize(round.computer);
    resultBannerEl.textContent = round.message;

    applyOutcomeStyles(round.outcome);
    updateUI(playUsernameEl.textContent, state);
  } catch (err) {
    resultBannerEl.className = "result-banner lose";
    resultBannerEl.textContent = err.message;
  } finally {
    isBusy = false;
  }
}

async function resetGame() {
  const response = await fetch("/api/reset", { method: "POST" });
  const data = await response.json();
  if (!response.ok) return;

  playerCardEl.className = "fighter-card";
  computerCardEl.className = "fighter-card";
  playerEmojiEl.textContent = "❔";
  computerEmojiEl.textContent = "💻";
  playerChoiceLabelEl.textContent = "Make your move";
  computerChoiceLabelEl.textContent = "Waiting...";
  resultBannerEl.className = "result-banner neutral";
  resultBannerEl.textContent = "Score reset!";

  updateUI(playUsernameEl.textContent, data.state);
}

async function logout() {
  await fetch("/api/logout", { method: "POST" });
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

// Check existing session on load
fetch("/api/me")
  .then((res) => (res.ok ? res.json() : Promise.reject()))
  .then((data) => {
    updateUI(data.username, data.state);
    showView("dashboard");
  })
  .catch(() => showView("login"));
