const STORAGE_KEY = 'minimal_investment_tracker_v1';

// Helper: Format YYYY-MM-DD in local time
function toDateStr(date) {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function parseDateStr(str) {
  const [y, m, d] = str.split('-').map(Number);
  return new Date(y, m - 1, d);
}

function formatThaiDateShort(str) {
  const d = parseDateStr(str);
  const days = ['อา', 'จ', 'อ', 'พ', 'พฤ', 'ศ', 'ส'];
  const months = ['ม.ค.', 'ก.พ.', 'มี.ค.', 'เม.ย.', 'พ.ค.', 'มิ.ย.', 'ก.ค.', 'ส.ค.', 'ก.ย.', 'ต.ค.', 'พ.ย.', 'ธ.ค.'];
  return `${days[d.getDay()]} ${d.getDate()} ${months[d.getMonth()]}`;
}

function formatThaiMonth(year, monthIdx) {
  const months = [
    'มกราคม', 'กุมภาพันธ์', 'มีนาคม', 'เมษายน', 'พฤษภาคม', 'มิถุนายน',
    'กรกฎาคม', 'สิงหาคม', 'กันยายน', 'ตุลาคม', 'พฤศจิกายน', 'ธันวาคม'
  ];
  return `${months[monthIdx]} ${year + 543}`;
}

function formatMoney(num) {
  return Number(num || 0).toLocaleString('th-TH');
}

// Get Monday of the week for a given date (Mon = 1 ... Sun = 0 -> treated as 7)
function getMonday(date) {
  const d = new Date(date.getFullYear(), date.getMonth(), date.getDate());
  const day = d.getDay();
  const diff = day === 0 ? -6 : 1 - day;
  d.setDate(d.getDate() + diff);
  return d;
}

function getWeekDays(mondayDate) {
  const days = [];
  for (let i = 0; i < 7; i++) {
    const d = new Date(mondayDate);
    d.setDate(mondayDate.getDate() + i);
    days.push(toDateStr(d));
  }
  return days;
}

// Default Demo Data matching user's scenario
function getDefaultData() {
  const today = new Date();
  const mon = getMonday(today);
  const monStr = toDateStr(mon);
  const tue = new Date(mon); tue.setDate(mon.getDate() + 1);
  const wed = new Date(mon); wed.setDate(mon.getDate() + 2);

  return {
    funds: [
      { id: 'f1', name: 'ลงทุน A', zone: 'เขตรังสิต', principal: 1500, dailyProfit: 30, offDays: [] },
      { id: 'f2', name: 'ลงทุน B', zone: 'เขตรังสิต', principal: 7000, dailyProfit: 200, offDays: [6, 0] },
      { id: 'f3', name: 'พญาไท', zone: 'เขตพญาไท', principal: 5000, dailyProfit: 160, offDays: [] }
    ],
    records: [
      { id: 'r1', date: monStr, fundId: 'f1', status: 'paid', amount: 30, reason: '' },
      { id: 'r2', date: monStr, fundId: 'f2', status: 'paid', amount: 200, reason: '' },
      { id: 'r3', date: toDateStr(tue), fundId: 'f1', status: 'paid', amount: 30, reason: '' },
      { id: 'r4', date: toDateStr(wed), fundId: 'f1', status: 'missed', amount: 0, reason: 'ไม่มีคนเก็บ' }
    ]
  };
}

// State
let state = loadState();
let selectedFundId = state.funds[0]?.id || null;
let selectedStatus = 'paid';
let selectedReason = 'ไม่มีคนเก็บ';
let selectedOffDays = [];
let editingFundId = null;
let currentWeekMonday = getMonday(new Date());
let currentMonth = { year: new Date().getFullYear(), month: new Date().getMonth() };
let reportScope = 'week';

function loadState() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) return JSON.parse(raw);
  } catch (e) {
    console.error('Failed to load state', e);
  }
  const def = getDefaultData();
  localStorage.setItem(STORAGE_KEY, JSON.stringify(def));
  return def;
}

function saveState() {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  fetch('/api/data', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(state)
  }).catch(() => {});
}

async function syncFromServer() {
  try {
    const res = await fetch('/api/data');
    if (res.ok) {
      const serverData = await res.json();
      if (serverData && Array.isArray(serverData.funds) && Array.isArray(serverData.records)) {
        state = serverData;
        selectedFundId = state.funds[0]?.id || null;
        localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
        renderAll();
        if (selectedFundId) {
          const f = state.funds.find(x => x.id === selectedFundId);
          if (f && selectedStatus === 'paid') entryAmountEl.value = f.dailyProfit;
        }
      }
    }
  } catch {
    // Fallback to localStorage if server is not running
  }
}

function showToast(msg) {
  const el = document.getElementById('toast');
  el.textContent = msg;
  el.classList.remove('hidden');
  clearTimeout(showToast._t);
  showToast._t = setTimeout(() => el.classList.add('hidden'), 2400);
}

// DOM Elements
const entryDateEl = document.getElementById('entry-date');
const entryAmountEl = document.getElementById('entry-amount');
const customReasonEl = document.getElementById('entry-custom-reason');

// Init
function init() {
  entryDateEl.value = toDateStr(new Date());
  bindEvents();
  renderAll();
  if (selectedFundId) {
    const f = state.funds.find(x => x.id === selectedFundId);
    if (f) entryAmountEl.value = f.dailyProfit;
  }
  syncFromServer();
}

function bindEvents() {
  // Tabs
  document.querySelectorAll('.tab').forEach(btn => {
    btn.addEventListener('click', () => {
      document.querySelectorAll('.tab').forEach(b => b.classList.remove('active'));
      document.querySelectorAll('.tab-panel').forEach(p => p.classList.remove('active'));
      btn.classList.add('active');
      document.getElementById(`tab-${btn.dataset.tab}`).classList.add('active');
      renderAll();
    });
  });

  // Date quick buttons
  document.getElementById('btn-date-today').addEventListener('click', () => {
    entryDateEl.value = toDateStr(new Date());
    renderDailyLog();
  });
  document.getElementById('btn-date-yesterday').addEventListener('click', () => {
    const d = new Date();
    d.setDate(d.getDate() - 1);
    entryDateEl.value = toDateStr(d);
    renderDailyLog();
  });
  entryDateEl.addEventListener('change', renderDailyLog);

  // Status segmented control
  document.querySelectorAll('[data-status]').forEach(btn => {
    btn.addEventListener('click', () => {
      selectedStatus = btn.dataset.status;
      document.querySelectorAll('[data-status]').forEach(b => b.classList.remove('active'));
      btn.classList.add('active');
      document.getElementById('paid-fields').classList.toggle('hidden', selectedStatus !== 'paid');
      document.getElementById('missed-fields').classList.toggle('hidden', selectedStatus !== 'missed');
    });
  });

  // Reason chips
  document.querySelectorAll('#reason-selector .chip-select').forEach(btn => {
    btn.addEventListener('click', () => {
      document.querySelectorAll('#reason-selector .chip-select').forEach(b => b.classList.remove('active'));
      btn.classList.add('active');
      selectedReason = btn.dataset.reason;
      customReasonEl.classList.toggle('hidden', selectedReason !== 'other');
      if (selectedReason === 'other') customReasonEl.focus();
    });
  });
  // Activate first reason by default
  document.querySelector('#reason-selector .chip-select')?.classList.add('active');

  // Quick entry submit
  document.getElementById('quick-entry-form').addEventListener('submit', e => {
    e.preventDefault();
    if (!selectedFundId) {
      showToast('กรุณาเลือกทุนก่อน');
      return;
    }
    const date = entryDateEl.value;
    if (!date) {
      showToast('กรุณาเลือกวันที่');
      return;
    }

    let amount = 0;
    let reason = '';
    if (selectedStatus === 'paid') {
      amount = parseFloat(entryAmountEl.value);
      if (isNaN(amount) || amount < 0) {
        showToast('กรุณากรอกยอดเงินที่ถูกต้อง');
        return;
      }
    } else {
      reason = selectedReason === 'other' ? (customReasonEl.value.trim() || 'อื่นๆ') : selectedReason;
    }

    state.records.unshift({
      id: 'r_' + Date.now(),
      date,
      fundId: selectedFundId,
      status: selectedStatus,
      amount,
      reason
    });
    saveState();
    renderAll();
    showToast('บันทึกเรียบร้อย');
  });

  // Weekly navigation
  document.getElementById('btn-prev-week').addEventListener('click', () => {
    currentWeekMonday.setDate(currentWeekMonday.getDate() - 7);
    renderWeekly();
  });
  document.getElementById('btn-next-week').addEventListener('click', () => {
    currentWeekMonday.setDate(currentWeekMonday.getDate() + 7);
    renderWeekly();
  });

  // Monthly navigation
  document.getElementById('btn-prev-month').addEventListener('click', () => {
    currentMonth.month--;
    if (currentMonth.month < 0) {
      currentMonth.month = 11;
      currentMonth.year--;
    }
    renderMonthly();
  });
  document.getElementById('btn-next-month').addEventListener('click', () => {
    currentMonth.month++;
    if (currentMonth.month > 11) {
      currentMonth.month = 0;
      currentMonth.year++;
    }
    renderMonthly();
  });

  // Off days selector
  document.querySelectorAll('#off-days-selector .chip-select').forEach(btn => {
    btn.addEventListener('click', () => {
      const day = Number(btn.dataset.day);
      btn.classList.toggle('active');
      if (selectedOffDays.includes(day)) {
        selectedOffDays = selectedOffDays.filter(d => d !== day);
      } else {
        selectedOffDays.push(day);
      }
    });
  });

  // Add fund
  document.getElementById('add-fund-form').addEventListener('submit', e => {
    e.preventDefault();
    const name = document.getElementById('fund-name').value.trim();
    const zone = document.getElementById('fund-zone').value.trim();
    const principal = parseFloat(document.getElementById('fund-principal').value) || 0;
    const dailyProfit = parseFloat(document.getElementById('fund-daily').value) || 0;
    if (!name) return;

    if (editingFundId) {
      const idx = state.funds.findIndex(f => f.id === editingFundId);
      if (idx !== -1) {
        state.funds[idx] = {
          ...state.funds[idx],
          name,
          zone,
          principal,
          dailyProfit,
          offDays: [...selectedOffDays]
        };
      }
      resetFundForm();
      saveState();
      renderAll();
      showToast(`อัปเดตทุน "${name}" แล้ว`);
      return;
    }

    const newFund = {
      id: 'f_' + Date.now(),
      name,
      zone,
      principal,
      dailyProfit,
      offDays: [...selectedOffDays]
    };
    state.funds.push(newFund);
    selectedFundId = newFund.id;
    saveState();

    resetFundForm();
    renderAll();
    showToast(`เพิ่มทุน "${name}" แล้ว`);
  });

  document.getElementById('btn-cancel-edit-fund').addEventListener('click', () => {
    resetFundForm();
  });

  // Report Modal
  const reportModal = document.getElementById('report-modal');
  document.getElementById('btn-open-report').addEventListener('click', () => {
    updateReportText();
    reportModal.classList.remove('hidden');
  });
  document.getElementById('btn-copy-week-inline').addEventListener('click', () => {
    reportScope = 'week';
    updateReportText();
    navigator.clipboard.writeText(document.getElementById('report-text').value);
    showToast('คัดลอกสรุปรายสัปดาห์แล้ว');
  });
  document.getElementById('btn-close-report').addEventListener('click', () => reportModal.classList.add('hidden'));
  reportModal.querySelector('.modal-backdrop').addEventListener('click', () => reportModal.classList.add('hidden'));

  document.querySelectorAll('[data-report-scope]').forEach(btn => {
    btn.addEventListener('click', () => {
      reportScope = btn.dataset.reportScope;
      document.querySelectorAll('[data-report-scope]').forEach(b => b.classList.remove('active'));
      btn.classList.add('active');
      updateReportText();
    });
  });

  document.getElementById('btn-copy-report').addEventListener('click', () => {
    const text = document.getElementById('report-text').value;
    navigator.clipboard.writeText(text).then(() => {
      showToast('คัดลอกข้อความเรียบร้อย');
    });
  });

  // Settings Modal
  const settingsModal = document.getElementById('settings-modal');
  document.getElementById('btn-open-settings').addEventListener('click', () => settingsModal.classList.remove('hidden'));
  document.getElementById('btn-close-settings').addEventListener('click', () => settingsModal.classList.add('hidden'));
  settingsModal.querySelector('.modal-backdrop').addEventListener('click', () => settingsModal.classList.add('hidden'));

  document.getElementById('btn-export-json').addEventListener('click', () => {
    const blob = new Blob([JSON.stringify(state, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `investment-backup-${toDateStr(new Date())}.json`;
    a.click();
    URL.revokeObjectURL(url);
  });

  document.getElementById('input-import-json').addEventListener('change', e => {
    const file = e.target.files[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = ev => {
      try {
        const parsed = JSON.parse(ev.target.result);
        if (parsed.funds && parsed.records) {
          state = parsed;
          selectedFundId = state.funds[0]?.id || null;
          saveState();
          renderAll();
          settingsModal.classList.add('hidden');
          showToast('นำเข้าข้อมูลสำเร็จ');
        }
      } catch {
        showToast('ไฟล์ไม่ถูกต้อง');
      }
    };
    reader.readAsText(file);
  });

  document.getElementById('btn-reset-demo').addEventListener('click', () => {
    state = getDefaultData();
    selectedFundId = state.funds[0]?.id || null;
    saveState();
    renderAll();
    settingsModal.classList.add('hidden');
    showToast('รีเซ็ตเป็นข้อมูลตัวอย่างแล้ว');
  });
}

function renderAll() {
  renderFundSelector();
  renderDailyLog();
  renderWeekly();
  renderMonthly();
  renderFundsList();
}

function renderFundSelector() {
  const container = document.getElementById('fund-selector');
  if (state.funds.length === 0) {
    container.innerHTML = '<span class="text-muted">ยังไม่มีทุน กรุณาเพิ่มทุนในแท็บ "จัดการทุน"</span>';
    return;
  }
  container.innerHTML = state.funds.map(f => `
    <button type="button" class="chip-select ${f.id === selectedFundId ? 'active' : ''}" data-fund-id="${f.id}">
      ${f.name}${f.zone ? ` (${f.zone})` : ''} · ${formatMoney(f.dailyProfit)}.-
    </button>
  `).join('');

  container.querySelectorAll('[data-fund-id]').forEach(btn => {
    btn.addEventListener('click', () => {
      selectedFundId = btn.dataset.fundId;
      const fund = state.funds.find(x => x.id === selectedFundId);
      if (fund && selectedStatus === 'paid') {
        entryAmountEl.value = fund.dailyProfit;
      }
      renderFundSelector();
    });
  });
}

function renderDailyLog() {
  const dateStr = entryDateEl.value;
  document.getElementById('daily-log-title').textContent = `รายการวันที่ ${formatThaiDateShort(dateStr)}`;
  const logs = state.records.filter(r => r.date === dateStr);
  const total = logs.reduce((sum, r) => sum + (r.status === 'paid' ? r.amount : 0), 0);
  document.getElementById('daily-log-total').textContent = `รวม ${formatMoney(total)}.-`;

  const listEl = document.getElementById('daily-log-list');
  if (logs.length === 0) {
    listEl.innerHTML = '<div class="empty-state">ยังไม่มีรายการบันทึกในวันนี้</div>';
    return;
  }

  listEl.innerHTML = logs.map(r => {
    const fund = state.funds.find(f => f.id === r.fundId);
    const title = fund ? `${fund.name}${fund.zone ? ` (${fund.zone})` : ''}` : 'ทุนที่ถูกลบ';
    return `
      <div class="log-item">
        <div class="item-main">
          <span class="item-title">${title}</span>
          <span class="item-sub">${r.status === 'paid' ? 'เก็บยอดแล้ว' : `ไม่เก็บ: ${r.reason}`}</span>
        </div>
        <div class="item-right">
          ${r.status === 'paid'
            ? `<span class="amount-paid">+${formatMoney(r.amount)}.-</span>`
            : `<span class="amount-missed">ไม่เก็บ</span>`
          }
          <button class="btn-icon" onclick="deleteRecord('${r.id}')" title="ลบรายการ">✕</button>
        </div>
      </div>
    `;
  }).join('');
}

window.deleteRecord = function (id) {
  state.records = state.records.filter(r => r.id !== id);
  saveState();
  renderAll();
  showToast('ลบรายการแล้ว');
};

function getExpectedWeeklyForFund(fund) {
  const activeDays = 7 - (fund.offDays ? fund.offDays.length : 0);
  return fund.dailyProfit * activeDays;
}

function renderWeekly() {
  const weekDays = getWeekDays(currentWeekMonday);
  const startLabel = formatThaiDateShort(weekDays[0]);
  const endLabel = formatThaiDateShort(weekDays[6]);
  document.getElementById('week-range-label').textContent = `${startLabel} – ${endLabel}`;

  const weekRecords = state.records.filter(r => weekDays.includes(r.date));
  const totalProfit = weekRecords.reduce((s, r) => s + (r.status === 'paid' ? r.amount : 0), 0);
  const totalExpected = state.funds.reduce((s, f) => s + getExpectedWeeklyForFund(f), 0);
  const missedCount = weekRecords.filter(r => r.status === 'missed').length;

  document.getElementById('week-total-profit').textContent = `${formatMoney(totalProfit)}.-`;
  document.getElementById('week-expected-profit').textContent = `${formatMoney(totalExpected)}.-`;
  document.getElementById('week-missed-count').textContent = `${missedCount} ครั้ง`;

  const breakdownEl = document.getElementById('weekly-fund-breakdown');
  if (state.funds.length === 0) {
    breakdownEl.innerHTML = '<div class="empty-state">ยังไม่มีข้อมูลทุน</div>';
    return;
  }

  breakdownEl.innerHTML = state.funds.map(f => {
    const fRecs = weekRecords.filter(r => r.fundId === f.id);
    const earned = fRecs.reduce((s, r) => s + (r.status === 'paid' ? r.amount : 0), 0);
    const expected = getExpectedWeeklyForFund(f);
    const missed = fRecs.filter(r => r.status === 'missed');
    const missedText = missed.length > 0
      ? `ไม่เก็บ ${missed.length} วัน (${missed.map(m => `${formatThaiDateShort(m.date)}: ${m.reason}`).join(', ')})`
      : 'ไม่มีรายการขาด';

    return `
      <div class="breakdown-item">
        <div class="item-main">
          <span class="item-title">${f.name}${f.zone ? ` (${f.zone})` : ''}</span>
          <span class="item-sub">ทุน ${formatMoney(f.principal)}.- · เป้าสัปดาห์ ${formatMoney(expected)}.-</span>
          <span class="item-sub">${missedText}</span>
        </div>
        <div class="item-right">
          <span class="amount-paid">${formatMoney(earned)}.-</span>
        </div>
      </div>
    `;
  }).join('');
}

function renderMonthly() {
  const { year, month } = currentMonth;
  document.getElementById('month-label').textContent = formatThaiMonth(year, month);
  const prefix = `${year}-${String(month + 1).padStart(2, '0')}`;
  const monthRecords = state.records.filter(r => r.date.startsWith(prefix));

  const totalProfit = monthRecords.reduce((s, r) => s + (r.status === 'paid' ? r.amount : 0), 0);
  const paidCount = monthRecords.filter(r => r.status === 'paid').length;
  const missedCount = monthRecords.filter(r => r.status === 'missed').length;

  document.getElementById('month-total-profit').textContent = `${formatMoney(totalProfit)}.-`;
  document.getElementById('month-paid-count').textContent = `${paidCount} ครั้ง`;
  document.getElementById('month-missed-count').textContent = `${missedCount} ครั้ง`;

  const breakdownEl = document.getElementById('monthly-fund-breakdown');
  if (state.funds.length === 0) {
    breakdownEl.innerHTML = '<div class="empty-state">ยังไม่มีข้อมูลทุน</div>';
    return;
  }

  breakdownEl.innerHTML = state.funds.map(f => {
    const fRecs = monthRecords.filter(r => r.fundId === f.id);
    const earned = fRecs.reduce((s, r) => s + (r.status === 'paid' ? r.amount : 0), 0);
    const roi = f.principal > 0 ? ((earned / f.principal) * 100).toFixed(1) : '0.0';
    return `
      <div class="breakdown-item">
        <div class="item-main">
          <span class="item-title">${f.name}${f.zone ? ` (${f.zone})` : ''}</span>
          <span class="item-sub">เงินลงทุน ${formatMoney(f.principal)}.- · กำไรเดือนนี้ ${roi}%</span>
        </div>
        <div class="item-right">
          <span class="amount-paid">${formatMoney(earned)}.-</span>
        </div>
      </div>
    `;
  }).join('');
}

function renderFundsList() {
  const listEl = document.getElementById('funds-list');
  if (state.funds.length === 0) {
    listEl.innerHTML = '<div class="empty-state">ยังไม่มีทุนที่บันทึกไว้</div>';
    return;
  }

  const dayNames = ['อา', 'จ', 'อ', 'พ', 'พฤ', 'ศ', 'ส'];
  listEl.innerHTML = state.funds.map(f => {
    const offText = f.offDays && f.offDays.length > 0
      ? ` · หยุด ${f.offDays.map(d => dayNames[d]).join(', ')}`
      : '';
    return `
      <div class="fund-item">
        <div class="item-main">
          <span class="item-title">${f.name}${f.zone ? ` (${f.zone})` : ''}</span>
          <span class="item-sub">ลงทุน ${formatMoney(f.principal)}.- · กำไรวันละ ${formatMoney(f.dailyProfit)}.-${offText}</span>
        </div>
        <div class="item-right">
          <button class="btn-icon" onclick="editFund('${f.id}')" title="แก้ไขทุน">✏️</button>
          <button class="btn-icon" onclick="deleteFund('${f.id}')" title="ลบทุน">✕</button>
        </div>
      </div>
    `;
  }).join('');
}

function resetFundForm() {
  editingFundId = null;
  document.getElementById('add-fund-form').reset();
  selectedOffDays = [];
  document.querySelectorAll('#off-days-selector .chip-select').forEach(b => b.classList.remove('active'));
  document.getElementById('fund-form-title').textContent = 'เพิ่มการลงทุนใหม่';
  document.getElementById('btn-save-fund').textContent = '+ เพิ่มทุน';
  document.getElementById('btn-cancel-edit-fund').classList.add('hidden');
}

window.editFund = function (id) {
  const fund = state.funds.find(f => f.id === id);
  if (!fund) return;
  editingFundId = id;
  document.getElementById('fund-name').value = fund.name;
  document.getElementById('fund-zone').value = fund.zone || '';
  document.getElementById('fund-principal').value = fund.principal;
  document.getElementById('fund-daily').value = fund.dailyProfit;

  selectedOffDays = [...(fund.offDays || [])];
  document.querySelectorAll('#off-days-selector .chip-select').forEach(b => {
    b.classList.toggle('active', selectedOffDays.includes(Number(b.dataset.day)));
  });

  document.getElementById('fund-form-title').textContent = `แก้ไขทุน: ${fund.name}`;
  document.getElementById('btn-save-fund').textContent = 'บันทึกการแก้ไข';
  document.getElementById('btn-cancel-edit-fund').classList.remove('hidden');
  document.getElementById('add-fund-form').scrollIntoView({ behavior: 'smooth', block: 'center' });
};

window.deleteFund = function (id) {
  state.funds = state.funds.filter(f => f.id !== id);
  if (selectedFundId === id) {
    selectedFundId = state.funds[0]?.id || null;
  }
  saveState();
  renderAll();
  showToast('ลบทุนแล้ว');
};

function updateReportText() {
  const textarea = document.getElementById('report-text');
  if (reportScope === 'week') {
    const weekDays = getWeekDays(currentWeekMonday);
    const weekRecords = state.records.filter(r => weekDays.includes(r.date));
    const total = weekRecords.reduce((s, r) => s + (r.status === 'paid' ? r.amount : 0), 0);

    let lines = [`📊 สรุปยอดสัปดาห์ (${formatThaiDateShort(weekDays[0])} - ${formatThaiDateShort(weekDays[6])})`];
    state.funds.forEach(f => {
      const fRecs = weekRecords.filter(r => r.fundId === f.id);
      const earned = fRecs.reduce((s, r) => s + (r.status === 'paid' ? r.amount : 0), 0);
      const expected = getExpectedWeeklyForFund(f);
      const missed = fRecs.filter(r => r.status === 'missed');

      if (missed.length === 0) {
        lines.push(`• ${f.name}${f.zone ? ` (${f.zone})` : ''}: ได้ยอด ${formatMoney(earned)}.- (เป้า ${formatMoney(expected)}.-)`);
      } else {
        const reasons = missed.map(m => `${formatThaiDateShort(m.date)} (${m.reason})`).join(', ');
        lines.push(`• ${f.name}${f.zone ? ` (${f.zone})` : ''}: ได้ยอดไม่ครบ ${formatMoney(earned)}.- (เป้า ${formatMoney(expected)}.-) — ไม่เก็บเนื่องจาก ${reasons}`);
      }
    });
    lines.push(`\nรวมกำไรสุทธิสัปดาห์นี้: ${formatMoney(total)}.-`);
    textarea.value = lines.join('\n');
  } else {
    const { year, month } = currentMonth;
    const prefix = `${year}-${String(month + 1).padStart(2, '0')}`;
    const monthRecords = state.records.filter(r => r.date.startsWith(prefix));
    const total = monthRecords.reduce((s, r) => s + (r.status === 'paid' ? r.amount : 0), 0);

    let lines = [`📊 สรุปยอดประจำเดือน ${formatThaiMonth(year, month)}`];
    state.funds.forEach(f => {
      const fRecs = monthRecords.filter(r => r.fundId === f.id);
      const earned = fRecs.reduce((s, r) => s + (r.status === 'paid' ? r.amount : 0), 0);
      lines.push(`• ${f.name}${f.zone ? ` (${f.zone})` : ''}: ได้ยอด ${formatMoney(earned)}.- (ทุน ${formatMoney(f.principal)}.-)`);
    });
    lines.push(`\nรวมกำไรสุทธิเดือนนี้: ${formatMoney(total)}.-`);
    textarea.value = lines.join('\n');
  }
}

init();
