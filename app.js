// CSV Cleaner by SWC
// All operations run locally in the browser

const els = {
  fileInput: document.getElementById('fileInput'),
  dropzone: document.getElementById('dropzone'),
  table: document.getElementById('table'),
  rowsCount: document.getElementById('rowsCount'),
  colsCount: document.getElementById('colsCount'),
  btnExport: document.getElementById('btnExport'),
  downloadLink: document.getElementById('downloadLink'),
  trimSpaces: document.getElementById('trimSpaces'),
  collapseSpaces: document.getElementById('collapseSpaces'),
  lowercaseEmails: document.getElementById('lowercaseEmails'),
  normalisePhones: document.getElementById('normalisePhones'),
  removeEmoji: document.getElementById('removeEmoji'),
  stripNonAscii: document.getElementById('stripNonAscii'),
  removeEmptyRows: document.getElementById('removeEmptyRows'),
  dedupeSelect: document.getElementById('dedupeSelect'),
  btnReset: document.getElementById('btnReset'),
};

let csvData = { headers: [], rows: [] };

// Minimal CSV parser supporting quoted fields and commas inside quotes
function parseCSV(text) {
  const rows = [];
  let row = [];
  let cur = '';
  let inQuotes = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (c === '"') {
      if (inQuotes && text[i+1] === '"') {
        cur += '"';
        i++;
      } else {
        inQuotes = !inQuotes;
      }
    } else if (c === ',' && !inQuotes) {
      row.push(cur);
      cur = '';
    } else if ((c === '\n' || c === '\r') && !inQuotes) {
      if (c === '\r' && text[i+1] === '\n') i++;
      row.push(cur);
      rows.push(row);
      row = [];
      cur = '';
    } else {
      cur += c;
    }
  }
  if (cur.length || row.length) {
    row.push(cur);
    rows.push(row);
  }
  return rows;
}

function toCSV(arr) {
  const escape = v => {
    if (v == null) return '';
    const s = String(v);
    if (/[",\n\r]/.test(s)) {
      return '"' + s.replace(/"/g, '""') + '"';
    }
    return s;
  };
  return arr.map(r => r.map(escape).join(',')).join('\r\n');
}

// Cleaning utilities
const isEmail = v => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v);
const onlyDigits = v => v.replace(/\D+/g, '');
const removeEmoji = v => v.replace(/[\p{Emoji_Presentation}\p{Extended_Pictographic}]/gu, '');
const stripNonAscii = v => v.replace(/[^\x00-\x7F]+/g, '');

function normalisePhone(val) {
  // Heuristic normaliser
  let digits = onlyDigits(val);
  if (digits.length === 0) return val;
  // If starts with 65 and length 10 or 11, keep
  if (digits.startsWith('65')) {
    if (digits.length === 10) return '+65 ' + digits.slice(2,6) + ' ' + digits.slice(6);
    if (digits.length === 11) return '+65 ' + digits.slice(2,6) + ' ' + digits.slice(6,8) + ' ' + digits.slice(8);
    return '+65 ' + digits.slice(2);
  }
  // If 8 digits assume SG local
  if (digits.length === 8) return '+65 ' + digits.slice(0,4) + ' ' + digits.slice(4);
  // If looks like E164
  if (digits.length > 8) return '+' + digits;
  return digits;
}

function cleanCell(val, header) {
  if (val == null) return '';
  let v = String(val);

  if (els.trimSpaces.checked) v = v.trim();
  if (els.collapseSpaces.checked) v = v.replace(/\s+/g, ' ');
  if (els.stripNonAscii.checked) v = stripNonAscii(v);
  if (els.removeEmoji.checked) v = removeEmoji(v);

  if (els.lowercaseEmails.checked && isEmail(v)) v = v.toLowerCase();
  if (els.normalisePhones.checked) {
    // If header suggests phone
    const isPhoneHeader = /(?:^|[\W_])(?:phone|mobile|tel|telephone|cell|contact(?:[ _-]*(?:number|no))?)(?:$|[\W_])/i.test(header || '');
    const looksPhone = /^\+?[\d\s()-]+$/.test(v) && v.replace(/\D/g, "").length >= 7;
    if (isPhoneHeader && looksPhone) v = normalisePhone(v);
  }

  return v;
}

function cleanData(headers, rows) {
  const cleaned = rows.map(r => r.map((v, idx) => cleanCell(v, headers[idx])));
  let filtered = cleaned;

  if (els.removeEmptyRows.checked) {
    filtered = filtered.filter(r => r.some(v => String(v).trim().length > 0));
  }

  // Deduplication
  const selected = Array.from(els.dedupeSelect.selectedOptions).map(o => o.value);
  if (selected.length > 0) {
    const idxs = selected.map(name => headers.indexOf(name)).filter(i => i >= 0);
    const seen = new Set();
    const out = [];
    for (const row of filtered) {
      const key = idxs.map(i => String(row[i]).toLowerCase()).join('|');
      if (!seen.has(key)) {
        seen.add(key);
        out.push(row);
      }
    }
    filtered = out;
  }

  return filtered;
}

function renderTable(headers, rows) {
  els.table.innerHTML = '';
  const thead = document.createElement('thead');
  const trh = document.createElement('tr');
  headers.forEach(h => {
    const th = document.createElement('th');
    th.textContent = h;
    trh.appendChild(th);
  });
  thead.appendChild(trh);
  els.table.appendChild(thead);

  const tbody = document.createElement('tbody');
  const maxRows = 500; // render cap for performance
  rows.slice(0, maxRows).forEach(r => {
    const tr = document.createElement('tr');
    r.forEach(c => {
      const td = document.createElement('td');
      td.textContent = c;
      tr.appendChild(td);
    });
    tbody.appendChild(tr);
  });
  els.table.appendChild(tbody);

  els.rowsCount.textContent = rows.length + ' rows';
  els.colsCount.textContent = headers.length + ' columns';
}

function refresh() {
  if (csvData.headers.length === 0) return;
  const cleanedRows = cleanData(csvData.headers, csvData.rows);
  renderTable(csvData.headers, cleanedRows);
  els.btnExport.disabled = cleanedRows.length === 0;
}

function populateDedupeSelect(headers) {
  els.dedupeSelect.innerHTML = '';
  headers.forEach(h => {
    const opt = document.createElement('option');
    opt.value = h;
    opt.textContent = h;
    els.dedupeSelect.appendChild(opt);
  });
}

function handleCSVText(text) {
  const rows = parseCSV(text);
  if (rows.length === 0) return;
  const headers = rows[0];
  const body = rows.slice(1);
  csvData = { headers, rows: body };
  populateDedupeSelect(headers);
  refresh();
}

function onFile(file) {
  const reader = new FileReader();
  reader.onload = e => handleCSVText(e.target.result);
  reader.readAsText(file);
}

els.fileInput.addEventListener('change', e => {
  const f = e.target.files[0];
  if (f) onFile(f);
});

els.dropzone.addEventListener('dragover', e => {
  e.preventDefault();
  e.dataTransfer.dropEffect = 'copy';
});
els.dropzone.addEventListener('drop', e => {
  e.preventDefault();
  const f = e.dataTransfer.files[0];
  if (f) onFile(f);
});
els.dropzone.addEventListener('click', () => els.fileInput.click());

// Controls
[
  els.trimSpaces, els.collapseSpaces, els.lowercaseEmails, els.normalisePhones,
  els.removeEmoji, els.stripNonAscii, els.removeEmptyRows, els.dedupeSelect
].forEach(el => el.addEventListener('input', refresh));

els.btnExport.addEventListener('click', () => {
  const cleanedRows = cleanData(csvData.headers, csvData.rows);
  const outArr = [csvData.headers, ...cleanedRows];
  const csvString = toCSV(outArr);
  const blob = new Blob([csvString], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  els.downloadLink.href = url;
  els.downloadLink.download = 'cleaned.csv';
  els.downloadLink.click();
  setTimeout(() => URL.revokeObjectURL(url), 30000);
});

els.btnReset.addEventListener('click', () => {
  csvData = { headers: [], rows: [] };
  els.table.innerHTML = '';
  els.rowsCount.textContent = '0 rows';
  els.colsCount.textContent = '0 columns';
  els.btnExport.disabled = true;
  els.fileInput.value = '';
  els.dedupeSelect.innerHTML = '';
});

