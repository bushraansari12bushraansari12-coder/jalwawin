// ============================================
//   JalwaWin – Color Trading Game
//   script.js
// ============================================

/* ---- FIREBASE CONFIG ---- */
const firebaseConfig = {
  apiKey: "AIzaSyB-iiyeXmnfzItqCSe5hnTIOoxCrD41Xj4",
  authDomain: "fwin-dbda8.firebaseapp.com",
  projectId: "fwin-dbda8",
  storageBucket: "fwin-dbda8.firebasestorage.app",
  messagingSenderId: "950281680445",
  appId: "1:950281680445:web:cf0ac1a1b9680490e55c54"
};

// Initialize Firebase
firebase.initializeApp(firebaseConfig);
const auth = firebase.auth();
const db   = firebase.database();

/* ================================================
   GLOBAL STATE
   ================================================ */
let currentUser  = null;
let userBalance  = 500;   // demo starting balance
let currentBet   = null;  // { type, value }
let betAmount    = 10;
let gameResults  = [];    // wingo history
let myBets       = [];    // user bets
let allBetHistory= [];    // full history
let transactions = [];    // wallet txns

// Timer
let timerInterval   = null;
let timerSeconds    = 60;
let currentMode     = '1m';
let periodCounter   = 1;
let periodBase      = '';
let gameActive      = true;
let pendingBet      = null;  // bet waiting for result

// Stats
let statsWins  = 0;
let statsLoss  = 0;
let statsBets  = 0;
let statsProfit= 0;

// Mines game
let minesActive   = false;
let minesBoard    = [];
let minesBetPlaced= 0;
let minesMultiplier= 1.00;
let minesRevealed = 0;
let minesCount    = 3;
let minesSafeCount= 0;

// Aviator game
let aviatorActive   = false;
let aviatorMulti    = 1.00;
let aviatorInterval = null;
let aviatorBetAmt   = 0;
let aviatorRunning  = false;
let aviatorHistory  = [];

// K3 Dice
let k3Timer     = null;
let k3Seconds   = 120;
let k3Period    = 1;
let k3PendingBet= null;

/* ================================================
   LOGIN SYSTEM
   ================================================ */
let otpSent = false;

function handleLogin() {
  const phone = document.getElementById('phoneInput').value.trim();
  const otpGroup = document.getElementById('otpGroup');
  const btnText  = document.getElementById('loginBtnText');

  if (!otpSent) {
    // Validate phone
    if (phone.length < 10) {
      showToast('❌ Enter a valid 10-digit number');
      return;
    }
    // Show OTP input (demo mode)
    otpGroup.style.display = 'flex';
    btnText.textContent = 'Verify OTP';
    otpSent = true;
    showToast('✅ OTP Sent: 1234 (Demo)');
  } else {
    const otp = document.getElementById('otpInput').value.trim();
    if (otp === '1234' || otp === '') {
      loginSuccess('91' + phone, 'Player_' + phone.slice(-4));
    } else {
      showToast('❌ Wrong OTP! Use 1234');
    }
  }
}

function loginSuccess(uid, name) {
  currentUser = { uid, name, phone: uid };

  // Try Firebase auth (will work if Firebase is configured)
  try {
    db.ref('users/' + uid).once('value').then(snap => {
      if (snap.exists()) {
        const data = snap.val();
        userBalance = data.balance || 500;
        statsWins   = data.statsWins  || 0;
        statsLoss   = data.statsLoss  || 0;
        statsBets   = data.statsBets  || 0;
        statsProfit = data.statsProfit|| 0;
      } else {
        // New user
        db.ref('users/' + uid).set({
          name, uid,
          balance: 500,
          statsWins:0, statsLoss:0, statsBets:0, statsProfit:0,
          joinedAt: Date.now()
        });
      }
      initApp();
    }).catch(() => initApp());
  } catch(e) {
    initApp();
  }
}

function initApp() {
  document.getElementById('loginScreen').classList.remove('active');
  document.getElementById('appScreen').classList.add('active');
  updateUI();
  startWingoTimer();
  startK3Timer();
  initMinesGrid();
  initAviatorCanvas();
  loadGameHistory();
  setupPeriod();
}

function handleLogout() {
  currentUser = null;
  otpSent = false;
  document.getElementById('loginBtnText').textContent = 'Send OTP';
  document.getElementById('otpGroup').style.display = 'none';
  document.getElementById('phoneInput').value = '';
  document.getElementById('otpInput').value = '';
  document.getElementById('appScreen').classList.remove('active');
  document.getElementById('loginScreen').classList.add('active');
  clearInterval(timerInterval);
  clearInterval(k3Timer);
}

/* ================================================
   UI HELPERS
   ================================================ */
function showScreen(screenId) {
  document.querySelectorAll('.screen').forEach(s => s.classList.remove('active'));
  document.getElementById(screenId).classList.add('active');
}

function navigateTo(tabId) {
  document.querySelectorAll('.tab-content').forEach(t => t.classList.remove('active'));
  document.getElementById(tabId).classList.add('active');

  // Update bottom nav
  const navMap = {
    homeTab:'navHome', wingoTab:'navWingo', trxTab:'navWingo',
    k3Tab:'navWingo', '5dTab':'navWingo', aviatorTab:'navWingo',
    minesTab:'navWingo', walletTab:'navWallet',
    historyTab:'navHistory', referTab:'navRefer'
  };
  document.querySelectorAll('.nav-btn').forEach(b => b.classList.remove('active'));
  const navEl = document.getElementById(navMap[tabId]);
  if (navEl) navEl.classList.add('active');

  // Special tab inits
  if (tabId === 'walletTab') renderTransactions();
  if (tabId === 'historyTab') renderFullHistory();
}

function toggleSidebar() {
  const sidebar = document.getElementById('sidebar');
  const overlay = document.getElementById('sidebarOverlay');
  sidebar.classList.toggle('open');
  overlay.classList.toggle('show');
}

function updateUI() {
  const fmt = '₹' + userBalance.toFixed(2);
  document.getElementById('balanceDisplay').textContent = fmt;
  document.getElementById('headerBalance').textContent  = fmt;
  document.getElementById('walletBalance').textContent  = fmt;
  document.getElementById('statWins').textContent   = statsWins;
  document.getElementById('statLoss').textContent   = statsLoss;
  document.getElementById('statBets').textContent   = statsBets;
  document.getElementById('statProfit').textContent = '₹' + statsProfit.toFixed(0);
  if (currentUser) {
    document.getElementById('sidebarName').textContent = currentUser.name;
    document.getElementById('sidebarUID').textContent  = 'UID: ' + currentUser.uid.slice(-8);
    document.getElementById('referCode').textContent   = 'JALWA' + currentUser.uid.slice(-4).toUpperCase();
  }
}

function showToast(msg) {
  const toast = document.getElementById('toast');
  toast.textContent = msg;
  toast.className = 'toast show';
  setTimeout(() => { toast.className = 'toast'; }, 2600);
}

/* ================================================
   PERIOD / TIMER SETUP
   ================================================ */
function setupPeriod() {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth()+1).padStart(2,'0');
  const d = String(now.getDate()).padStart(2,'0');
  periodBase = `${y}${m}${d}1000`;
}

function getPeriodId() {
  return periodBase + String(periodCounter).padStart(5,'0');
}

/* ================================================
   WINGO GAME
   ================================================ */
const WINGO_DURATIONS = { '30s':30, '1m':60, '3m':180, '5m':300 };

function setMode(mode, btn) {
  currentMode = mode;
  document.querySelectorAll('.mode-btn').forEach(b => b.classList.remove('active'));
  btn.classList.add('active');
  timerSeconds = WINGO_DURATIONS[mode];
  clearInterval(timerInterval);
  startWingoTimer();
}

function startWingoTimer() {
  timerSeconds = WINGO_DURATIONS[currentMode] || 60;
  gameActive = true;
  clearInterval(timerInterval);

  timerInterval = setInterval(() => {
    updateTimerDisplay(timerSeconds, 't1','t2','t3','t4');
    timerSeconds--;

    if (timerSeconds < 0) {
      timerSeconds = WINGO_DURATIONS[currentMode] || 60;
      periodCounter++;
      resolveWingoRound();
    }
  }, 1000);
}

function updateTimerDisplay(sec, a, b, c, d) {
  const mins = Math.floor(sec / 60);
  const secs = sec % 60;
  const m1 = Math.floor(mins/10);
  const m2 = mins % 10;
  const s1 = Math.floor(secs/10);
  const s2 = secs % 10;
  document.getElementById(a).textContent = m1;
  document.getElementById(b).textContent = m2;
  document.getElementById(c).textContent = s1;
  document.getElementById(d).textContent = s2;
}

function getColorForNum(n) {
  if ([1,3,7,9].includes(n)) return 'Green';
  if ([2,4,6,8].includes(n)) return 'Red';
  return 'Violet'; // 0,5
}

function isBigSmall(n) {
  return n >= 5 ? 'Big' : 'Small';
}

function getColorClass(color) {
  if (color === 'Green')  return 'num-green';
  if (color === 'Red')    return 'num-red';
  if (color === 'Violet') return 'num-violet';
  return '';
}
function getDotClass(color) {
  if (color === 'Green')  return 'dot-green';
  if (color === 'Red')    return 'dot-red';
  if (color === 'Violet') return 'dot-violet';
  return '';
}
function getDotChar(color) {
  if (color === 'Green')  return '●';
  if (color === 'Red')    return '●';
  if (color === 'Violet') return '●';
  return '—';
}

function resolveWingoRound() {
  const resultNum   = Math.floor(Math.random() * 10);
  const resultColor = getColorForNum(resultNum);
  const bigSmall    = isBigSmall(resultNum);
  const periodId    = getPeriodId();

  // Update last result display
  document.getElementById('lastResultNum').textContent  = resultNum;
  const dot = document.getElementById('lastResultDot');
  dot.style.background = resultColor.toLowerCase() === 'violet' ? '#8b5cf6'
                        : resultColor.toLowerCase() === 'green'  ? '#22c55e' : '#ef4444';
  dot.style.display = 'inline-block';
  document.getElementById('lastResultColor').textContent = resultColor;
  document.getElementById('periodId').textContent = periodId;

  // Add to game history
  gameResults.unshift({ periodId, number: resultNum, bigSmall, color: resultColor });
  if (gameResults.length > 50) gameResults.pop();
  renderGameHistory();

  // Save to Firebase
  try {
    db.ref('wingo_results').push({
      periodId, number: resultNum, bigSmall, color: resultColor,
      timestamp: Date.now()
    });
  } catch(e) {}

  // Resolve pending bet
  if (pendingBet) {
    resolveBet(pendingBet, resultNum, resultColor, bigSmall, periodId);
    pendingBet = null;
  }
}

function resolveBet(bet, num, color, bigSmall, periodId) {
  const { type, value, amount } = bet;
  let won = false;
  let multiplier = 1;

  if (type === 'color') {
    won = value === color;
    multiplier = (value === 'Violet') ? 4.5 : 1.8;
  } else if (type === 'number') {
    won = parseInt(value) === num;
    multiplier = 9;
  } else if (type === 'bigsmall') {
    won = value === bigSmall;
    multiplier = 2;
  }

  let profit = 0;
  if (won) {
    profit = Math.floor(amount * multiplier) - amount;
    userBalance += amount * multiplier;
    statsWins++;
    statsProfit += profit;
    showResultPopup(num, color, true, profit);
  } else {
    profit = -amount;
    statsLoss++;
    statsProfit -= amount;
    showResultPopup(num, color, false, amount);
  }
  statsBets++;

  // Add to my bets
  const betLabel = type === 'color' ? value :
                   type === 'number' ? `No. ${value}` : value;
  myBets.unshift({
    periodId, bet: betLabel, amount,
    result: num, win: won,
    profit: won ? '+₹' + profit : '-₹' + amount
  });
  if (myBets.length > 50) myBets.pop();

  // Full history
  allBetHistory.unshift({
    game:'WinGo', bet:betLabel, amount,
    resultNum: num, win: won,
    pnl: won ? profit : -amount,
    periodId
  });

  // Save to Firebase
  try {
    db.ref('users/' + currentUser.uid).update({
      balance: userBalance,
      statsWins, statsLoss, statsBets, statsProfit
    });
    db.ref('bets/' + currentUser.uid).push({
      game:'WinGo', bet:betLabel, amount, result:num,
      win: won, profit: won ? profit : -amount,
      periodId, timestamp: Date.now()
    });
  } catch(e) {}

  updateUI();
  renderMyBetHistory();
}

function renderGameHistory() {
  const tbody = document.getElementById('historyBody');
  if (!gameResults.length) return;
  tbody.innerHTML = gameResults.slice(0,20).map(r => `
    <tr>
      <td style="font-size:11px;color:#64748b">${r.periodId.slice(-5)}</td>
      <td class="${getColorClass(r.color)}">${r.number}</td>
      <td>${r.bigSmall}</td>
      <td class="${getDotClass(r.color)}">${getDotChar(r.color)}</td>
    </tr>
  `).join('');
}

function renderMyBetHistory() {
  const tbody = document.getElementById('myBetBody');
  if (!myBets.length) {
    tbody.innerHTML = '<tr><td colspan="4" class="empty-row">No bets yet</td></tr>';
    return;
  }
  tbody.innerHTML = myBets.slice(0,20).map(b => `
    <tr>
      <td style="font-size:11px;color:#64748b">${b.periodId.slice(-5)}</td>
      <td>${b.bet}</td>
      <td>₹${b.amount}</td>
      <td class="${b.win ? 'win-badge' : 'loss-badge'}">${b.profit}</td>
    </tr>
  `).join('');
}

function loadGameHistory() {
  try {
    db.ref('wingo_results').limitToLast(20).once('value').then(snap => {
      const data = snap.val();
      if (data) {
        const arr = Object.values(data).reverse();
        arr.forEach(r => gameResults.push(r));
        renderGameHistory();
      }
    });
  } catch(e) {}
}

function switchHistoryTab(tabId, btn) {
  document.querySelectorAll('.h-tab').forEach(t => t.classList.remove('active'));
  btn.classList.add('active');
  document.getElementById('gameHistory').style.display = tabId === 'gameHistory' ? 'block' : 'none';
  document.getElementById('myHistory').style.display   = tabId === 'myHistory'   ? 'block' : 'none';
}

/* ================================================
   BETTING SYSTEM
   ================================================ */
function selectBet(value) {
  if (!currentUser) { showToast('Please login first'); return; }

  // Determine type
  let type;
  if (['Green','Red','Violet'].includes(value)) type = 'color';
  else if (['Big','Small'].includes(value))      type = 'bigsmall';
  else                                            type = 'number';

  currentBet = { type, value };

  const labelMap = {
    Green:'🟢 Green', Red:'🔴 Red', Violet:'🟣 Violet',
    Big:'⬆️ Big (5-9)', Small:'⬇️ Small (0-4)'
  };
  const label = labelMap[value] || `Number ${value}`;
  document.getElementById('betSelectionLabel').textContent = label;
  document.getElementById('betAmtDisplay').textContent = '₹' + betAmount;

  // Show modal
  document.getElementById('betModal').classList.add('show');
  document.getElementById('modalOverlay').classList.add('show');
}

function closeBetModal() {
  document.getElementById('betModal').classList.remove('show');
  document.getElementById('modalOverlay').classList.remove('show');
}

function changeBetAmt(delta) {
  betAmount = Math.max(10, betAmount + delta);
  document.getElementById('betAmtDisplay').textContent = '₹' + betAmount;
}

function setBetAmt(amt) {
  betAmount = amt;
  document.getElementById('betAmtDisplay').textContent = '₹' + betAmount;
}

function confirmBet() {
  if (!currentUser) { showToast('Please login'); closeBetModal(); return; }
  if (betAmount > userBalance) {
    showToast('❌ Insufficient balance! Deposit first.');
    closeBetModal();
    return;
  }
  if (timerSeconds < 5) {
    showToast('⏰ Too late! Wait for next round');
    closeBetModal();
    return;
  }
  if (pendingBet) {
    showToast('⚠️ Already bet on this round');
    closeBetModal();
    return;
  }

  // Deduct balance
  userBalance -= betAmount;
  updateUI();

  // Add transaction
  addTransaction('Bet – ' + currentBet.value, -betAmount);

  // Store pending bet
  pendingBet = {
    type: currentBet.type,
    value: currentBet.value,
    amount: betAmount
  };

  showToast(`✅ Bet of ₹${betAmount} on ${currentBet.value} placed!`);
  closeBetModal();
}

/* ================================================
   RESULT POPUP
   ================================================ */
function showResultPopup(num, color, won, amount) {
  const popup = document.getElementById('resultPopup');
  document.getElementById('resultNum').textContent = num;
  document.getElementById('resultColorText').textContent = color;
  document.getElementById('resultColorText').style.color =
    color === 'Green'  ? '#22c55e' :
    color === 'Red'    ? '#ef4444' : '#8b5cf6';

  if (won) {
    document.getElementById('resultIcon').textContent  = '🎉';
    document.getElementById('resultTitle').textContent = 'You Won!';
    document.getElementById('resultMsg').textContent   = `+₹${amount}`;
    document.getElementById('resultMsg').style.color   = '#22c55e';
  } else {
    document.getElementById('resultIcon').textContent  = '😔';
    document.getElementById('resultTitle').textContent = 'Better Luck!';
    document.getElementById('resultMsg').textContent   = `-₹${amount}`;
    document.getElementById('resultMsg').style.color   = '#ef4444';
  }
  popup.classList.add('show');

  // Auto close after 4s
  setTimeout(closeResultPopup, 4000);
}

function closeResultPopup() {
  document.getElementById('resultPopup').classList.remove('show');
}

/* ================================================
   K3 DICE GAME
   ================================================ */
function startK3Timer() {
  k3Seconds = 120;
  clearInterval(k3Timer);
  k3Timer = setInterval(() => {
    updateTimerDisplay(k3Seconds, 'k3t1','k3t2','k3t3','k3t4');
    k3Seconds--;
    document.getElementById('k3PeriodId').textContent =
      periodBase + '2' + String(k3Period).padStart(4,'0');

    if (k3Seconds < 0) {
      k3Seconds = 120;
      k3Period++;
      rollDice();
    }
  }, 1000);
}

function rollDice() {
  const d1 = Math.floor(Math.random()*6)+1;
  const d2 = Math.floor(Math.random()*6)+1;
  const d3 = Math.floor(Math.random()*6)+1;
  const sum = d1+d2+d3;
  const faces = ['⚀','⚁','⚂','⚃','⚄','⚅'];

  document.getElementById('diceResult').innerHTML =
    `<span class="die">${faces[d1-1]}</span>
     <span class="die">${faces[d2-1]}</span>
     <span class="die">${faces[d3-1]}</span>`;

  // Resolve pending dice bet
  if (k3PendingBet) {
    const { type, amount } = k3PendingBet;
    let won = false;
    if (type === 'Big'  && sum >= 11) won = true;
    if (type === 'Small'&& sum <= 10) won = true;
    if (type === 'Odd'  && sum % 2 !== 0) won = true;
    if (type === 'Even' && sum % 2 === 0) won = true;

    if (won) {
      userBalance += amount * 2;
      statsWins++;
      statsProfit += amount;
      showToast(`🎲 Sum ${sum} — You Won ₹${amount}!`);
    } else {
      statsLoss++;
      statsProfit -= amount;
      showToast(`🎲 Sum ${sum} — You Lost ₹${amount}`);
    }
    statsBets++;
    k3PendingBet = null;
    updateUI();
  }

  // Update history display
  const list = document.getElementById('diceResultList');
  const chip = document.createElement('div');
  chip.className = 'dice-chip';
  chip.textContent = `${d1}+${d2}+${d3}=${sum} (${sum>=11?'Big':'Small'})`;
  list.prepend(chip);
  if (list.children.length > 10) list.lastChild.remove();
}

function placeDiceBet(type) {
  if (!currentUser) { showToast('Login first'); return; }
  const amt = 50;
  if (amt > userBalance) { showToast('❌ Insufficient balance!'); return; }
  if (k3PendingBet)      { showToast('⚠️ Bet already placed'); return; }
  if (k3Seconds < 5)     { showToast('⏰ Too late! Next round'); return; }

  userBalance -= amt;
  k3PendingBet = { type, amount: amt };
  addTransaction('K3 Bet – ' + type, -amt);
  updateUI();
  showToast(`✅ ₹${amt} bet on ${type}`);
}

/* ================================================
   AVIATOR GAME
   ================================================ */
let aviatorCanvas, aviatorCtx;

function initAviatorCanvas() {
  aviatorCanvas = document.getElementById('aviatorCanvas');
  if (!aviatorCanvas) return;
  aviatorCtx = aviatorCanvas.getContext('2d');
  drawAviatorBg();
}

function drawAviatorBg() {
  if (!aviatorCtx) return;
  const ctx = aviatorCtx;
  const w = aviatorCanvas.width, h = aviatorCanvas.height;
  ctx.clearRect(0,0,w,h);
  ctx.fillStyle = '#0a0e1a';
  ctx.fillRect(0,0,w,h);

  // Grid lines
  ctx.strokeStyle = 'rgba(0,229,255,0.05)';
  ctx.lineWidth = 1;
  for (let i=0;i<w;i+=40) { ctx.beginPath(); ctx.moveTo(i,0); ctx.lineTo(i,h); ctx.stroke(); }
  for (let j=0;j<h;j+=30) { ctx.beginPath(); ctx.moveTo(0,j); ctx.lineTo(w,j); ctx.stroke(); }
}

function startAviator() {
  const amt = parseInt(document.getElementById('aviBetAmt').value) || 10;
  if (amt > userBalance) { showToast('❌ Insufficient balance!'); return; }
  if (aviatorRunning)    { showToast('Game in progress!');        return; }

  userBalance -= amt;
  aviatorBetAmt  = amt;
  aviatorMulti   = 1.00;
  aviatorRunning = true;

  document.getElementById('aviMultiplier').textContent = '1.00x';
  document.getElementById('aviMultiplier').style.color = '#f59e0b';
  document.getElementById('aviBetBtn').disabled     = true;
  document.getElementById('aviCashoutBtn').disabled = false;
  document.getElementById('aviStatus').textContent  = '✈️ Plane is flying... Cash out before crash!';
  addTransaction('Aviator Bet', -amt);
  updateUI();

  // Random crash point between 1.1x and 10x
  const crashAt = +(1.1 + Math.random() * 9).toFixed(2);

  let points = [];
  const w = aviatorCanvas.width;
  const h = aviatorCanvas.height;

  aviatorInterval = setInterval(() => {
    aviatorMulti = +(aviatorMulti + 0.03 + aviatorMulti * 0.002).toFixed(2);
    document.getElementById('aviMultiplier').textContent = aviatorMulti.toFixed(2) + 'x';

    // Draw curve
    drawAviatorBg();
    const progress = Math.min((aviatorMulti - 1) / (crashAt - 1), 1);
    const px = progress * (w - 30);
    const py = h - 20 - (h - 40) * Math.pow(progress, 0.7);
    points.push({x: px, y: py});

    // Draw path
    aviatorCtx.beginPath();
    aviatorCtx.strokeStyle = '#22c55e';
    aviatorCtx.lineWidth = 2;
    aviatorCtx.shadowBlur = 6;
    aviatorCtx.shadowColor = '#22c55e';
    points.forEach((p, i) => {
      if (i === 0) aviatorCtx.moveTo(p.x, p.y);
      else         aviatorCtx.lineTo(p.x, p.y);
    });
    aviatorCtx.stroke();
    aviatorCtx.shadowBlur = 0;

    // Plane emoji position
    document.getElementById('aviPlane').style.transform = `translateY(-${Math.min(aviatorMulti * 5, 30)}px)`;

    if (aviatorMulti >= crashAt) {
      crashAviator(crashAt);
    }
  }, 100);
}

function cashoutAviator() {
  if (!aviatorRunning) return;
  clearInterval(aviatorInterval);
  aviatorRunning = false;

  const winAmt = Math.floor(aviatorBetAmt * aviatorMulti);
  userBalance += winAmt;
  statsWins++;
  statsProfit += winAmt - aviatorBetAmt;
  statsBets++;

  addTransaction('Aviator Win @' + aviatorMulti.toFixed(2) + 'x', winAmt);
  updateUI();

  document.getElementById('aviCashoutBtn').disabled = true;
  document.getElementById('aviBetBtn').disabled     = false;
  document.getElementById('aviStatus').textContent  = `🎉 Cashed out at ${aviatorMulti.toFixed(2)}x! Won ₹${winAmt}`;
  document.getElementById('aviMultiplier').style.color = '#22c55e';

  addAviatorChip(aviatorMulti.toFixed(2) + 'x', 'win');
  allBetHistory.unshift({ game:'Aviator', bet:'Fly', amount:aviatorBetAmt, resultNum:'', win:true, pnl: winAmt - aviatorBetAmt });
}

function crashAviator(crashAt) {
  clearInterval(aviatorInterval);
  aviatorRunning = false;

  statsLoss++;
  statsProfit -= aviatorBetAmt;
  statsBets++;
  updateUI();

  document.getElementById('aviCashoutBtn').disabled   = true;
  document.getElementById('aviBetBtn').disabled       = false;
  document.getElementById('aviMultiplier').textContent= '💥 ' + crashAt + 'x';
  document.getElementById('aviMultiplier').style.color= '#ef4444';
  document.getElementById('aviStatus').textContent    = `💥 Crashed at ${crashAt}x! You lost ₹${aviatorBetAmt}`;
  document.getElementById('aviPlane').textContent     = '💥';

  setTimeout(() => { document.getElementById('aviPlane').textContent = '✈️'; }, 1500);
  addAviatorChip(crashAt.toFixed(2) + 'x', 'lose');
  allBetHistory.unshift({ game:'Aviator', bet:'Fly', amount:aviatorBetAmt, resultNum:'', win:false, pnl:-aviatorBetAmt });
}

function addAviatorChip(label, cls) {
  const div = document.createElement('div');
  div.className = 'avi-chip ' + cls;
  div.textContent = label;
  const hist = document.getElementById('aviHistory');
  hist.prepend(div);
  if (hist.children.length > 10) hist.lastChild.remove();
}

/* ================================================
   MINES GAME
   ================================================ */
function initMinesGrid() {
  const grid = document.getElementById('minesGrid');
  if (!grid) return;
  grid.innerHTML = '';
  for (let i = 0; i < 25; i++) {
    const cell = document.createElement('div');
    cell.className = 'mine-cell';
    cell.textContent = '?';
    cell.dataset.index = i;
    cell.onclick = () => revealCell(i);
    grid.appendChild(cell);
  }
}

function startMines() {
  const amt = parseInt(document.getElementById('minesBetAmt').value) || 10;
  minesCount = parseInt(document.getElementById('minesCountSelect').value) || 3;

  if (amt > userBalance) { showToast('❌ Insufficient balance!'); return; }

  minesBetPlaced  = amt;
  minesMultiplier = 1.00;
  minesRevealed   = 0;
  minesSafeCount  = 25 - minesCount;
  minesActive     = true;

  // Place mines randomly
  minesBoard = Array(25).fill('safe');
  let placed = 0;
  while (placed < minesCount) {
    const idx = Math.floor(Math.random() * 25);
    if (minesBoard[idx] !== 'mine') {
      minesBoard[idx] = 'mine';
      placed++;
    }
  }

  userBalance -= amt;
  addTransaction('Mines Bet', -amt);
  updateUI();

  initMinesGrid();
  document.getElementById('minesCashoutBtn').disabled = false;
  document.getElementById('minesBet').textContent     = '₹' + amt;
  document.getElementById('minesMulti').textContent   = '1.00x';
  document.getElementById('minesCount').textContent   = minesCount;
  document.getElementById('minesStatus').textContent  = 'Click tiles to reveal! Avoid mines!';
  document.getElementById('cashoutAmt').textContent   = '₹' + amt.toFixed(0);
  showToast('💣 Game started! Mines: ' + minesCount);
}

function revealCell(idx) {
  if (!minesActive) { showToast('Start a game first!'); return; }
  const cells = document.querySelectorAll('.mine-cell');
  const cell  = cells[idx];
  if (cell.classList.contains('revealed')) return;

  cell.classList.add('revealed');

  if (minesBoard[idx] === 'mine') {
    cell.textContent = '💣';
    cell.classList.add('bomb');
    minesActive = false;
    document.getElementById('minesCashoutBtn').disabled = true;

    // Reveal all mines
    minesBoard.forEach((v, i) => {
      if (v === 'mine') {
        cells[i].textContent = '💣';
        cells[i].classList.add('bomb', 'revealed');
      }
    });

    statsLoss++;
    statsProfit -= minesBetPlaced;
    statsBets++;
    updateUI();
    document.getElementById('minesStatus').textContent = '💥 Boom! You hit a mine!';
    showToast('💥 Game Over! Mine hit!');
    allBetHistory.unshift({ game:'Mines', bet:`${minesCount} mines`, amount:minesBetPlaced, resultNum:'💣', win:false, pnl:-minesBetPlaced });
  } else {
    cell.textContent = '💎';
    cell.classList.add('safe');
    minesRevealed++;

    const safePct   = (25 - minesCount);
    const progress  = minesRevealed / safePct;
    minesMultiplier = +(1 + progress * (minesCount * 1.5)).toFixed(2);
    const cashoutAmt= Math.floor(minesBetPlaced * minesMultiplier);

    document.getElementById('minesMulti').textContent   = minesMultiplier.toFixed(2) + 'x';
    document.getElementById('cashoutAmt').textContent   = '₹' + cashoutAmt;
    document.getElementById('minesStatus').textContent  = `💎 Safe! ${minesRevealed} gems found. Multi: ${minesMultiplier.toFixed(2)}x`;

    if (minesRevealed >= safePct) {
      // All safe tiles revealed
      cashoutMines();
    }
  }
}

function cashoutMines() {
  if (!minesActive) return;
  minesActive = false;
  const cashoutAmt = Math.floor(minesBetPlaced * minesMultiplier);
  userBalance += cashoutAmt;
  statsWins++;
  statsProfit += cashoutAmt - minesBetPlaced;
  statsBets++;
  updateUI();
  addTransaction('Mines Win @' + minesMultiplier.toFixed(2) + 'x', cashoutAmt);
  document.getElementById('minesCashoutBtn').disabled = true;
  document.getElementById('minesStatus').textContent  = `🎉 Cashed out! Won ₹${cashoutAmt}`;
  showToast(`🎉 Won ₹${cashoutAmt} at ${minesMultiplier.toFixed(2)}x!`);
  allBetHistory.unshift({ game:'Mines', bet:`${minesCount} mines`, amount:minesBetPlaced, resultNum:'💎', win:true, pnl:cashoutAmt-minesBetPlaced });
  renderFullHistory();
}

/* ================================================
   WALLET
   ================================================ */
function addTransaction(type, amount) {
  const now = new Date();
  transactions.unshift({
    type,
    amount,
    time: now.toLocaleTimeString('en-IN', { hour:'2-digit', minute:'2-digit' })
  });
  if (transactions.length > 50) transactions.pop();

  // Firebase
  try {
    if (currentUser) {
      db.ref('transactions/' + currentUser.uid).push({
        type, amount, timestamp: Date.now()
      });
    }
  } catch(e) {}
}

function quickDeposit(amount) {
  userBalance += amount;
  addTransaction('Deposit', amount);
  updateUI();
  renderTransactions();
  showToast(`✅ ₹${amount} added to wallet! (Demo)`);

  // Firebase
  try {
    if (currentUser) {
      db.ref('users/' + currentUser.uid).update({ balance: userBalance });
    }
  } catch(e) {}
}

function depositCustom() {
  const amt = parseInt(document.getElementById('depositAmt').value);
  if (!amt || amt < 100) { showToast('❌ Minimum deposit ₹100'); return; }
  quickDeposit(amt);
  document.getElementById('depositAmt').value = '';
}

function withdrawReq() {
  const amt = parseInt(document.getElementById('withdrawAmt').value);
  if (!amt || amt < 200) { showToast('❌ Minimum withdrawal ₹200'); return; }
  if (amt > userBalance) { showToast('❌ Insufficient balance!'); return; }
  showToast('📤 Withdrawal request submitted! (Demo)');
  document.getElementById('withdrawAmt').value = '';
}

function renderTransactions() {
  const list = document.getElementById('txnList');
  if (!transactions.length) {
    list.innerHTML = '<div class="empty-txn">No transactions yet</div>';
    return;
  }
  list.innerHTML = transactions.map(t => `
    <div class="txn-item">
      <span class="txn-icon">${t.amount > 0 ? '⬆️' : '⬇️'}</span>
      <div class="txn-info">
        <div class="txn-type">${t.type}</div>
        <div class="txn-time">${t.time}</div>
      </div>
      <div class="txn-amt ${t.amount > 0 ? 'plus' : 'minus'}">
        ${t.amount > 0 ? '+' : ''}₹${Math.abs(t.amount).toFixed(0)}
      </div>
    </div>
  `).join('');
}

/* ================================================
   FULL HISTORY
   ================================================ */
function renderFullHistory() {
  const list = document.getElementById('fullHistoryList');
  if (!allBetHistory.length) {
    list.innerHTML = '<p style="color:#aaa;text-align:center;padding:30px">No bet history yet</p>';
    return;
  }
  list.innerHTML = allBetHistory.map(b => `
    <div class="bet-history-item">
      <div class="bhi-left">
        <div class="bhi-game">${b.game}</div>
        <div class="bhi-bet">Bet: ${b.bet} • ₹${b.amount}</div>
        ${b.periodId ? `<div class="bhi-period">${b.periodId.slice(-8)}</div>` : ''}
      </div>
      <div class="bhi-right">
        <div class="bhi-result">${b.resultNum !== undefined ? b.resultNum : '—'}</div>
        <div class="bhi-pnl ${b.win ? 'win' : 'lose'}">${b.win ? '+₹'+b.pnl : '-₹'+Math.abs(b.pnl)}</div>
      </div>
    </div>
  `).join('');
}

/* ================================================
   REFER
   ================================================ */
function copyReferCode() {
  const code = document.getElementById('referCode').textContent;
  navigator.clipboard.writeText(code).then(() => {
    showToast('✅ Referral code copied!');
  }).catch(() => {
    showToast('Code: ' + code);
  });
}

function shareRefer() {
  const code = document.getElementById('referCode').textContent;
  const msg  = `🎰 Play JalwaWin Color Trading Game!\nUse my code ${code} and earn bonus!\nPlay here: ${window.location.href}`;
  if (navigator.share) {
    navigator.share({ title:'JalwaWin', text:msg }).catch(() => {});
  } else {
    navigator.clipboard.writeText(msg);
    showToast('✅ Share text copied!');
  }
}

/* ================================================
   INIT ON PAGE LOAD
   ================================================ */
window.onload = function() {
  setupPeriod();
  // Check if user already logged in (demo: auto-show login)
  document.getElementById('loginScreen').classList.add('active');
};
