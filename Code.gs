/**
 * CHẤM PHIẾU VTL – KẾT NỐI GOOGLE SHEET
 * Lưu danh sách lớp và điểm từ app Chấm Phiếu VTL (thầy Vũ Tiến Lực) vào Google Sheet này.
 *
 * CÀI ĐẶT (làm 1 lần):
 * 1. Tạo một Google Sheet mới (ví dụ "Sổ điểm Toán").
 * 2. Tiện ích mở rộng → Apps Script → xóa hết code mẫu → dán toàn bộ file này → bấm Lưu.
 * 3. (Nên làm) Đặt mật khẩu ở dòng MAT_KHAU bên dưới, rồi Lưu.
 * 4. Triển khai → Tùy chọn triển khai mới → bánh răng chọn "Ứng dụng web":
 *      - Thực thi dưới dạng: Tôi
 *      - Người có quyền truy cập: Bất kỳ ai
 *    → Triển khai → Cấp quyền truy cập (chọn tài khoản, Nâng cao → Đi tới… → Cho phép).
 * 5. Sao chép "URL ứng dụng web" (đuôi /exec), dán vào app ở bước "Lớp & danh sách",
 *    nhập mật khẩu giống hệt MAT_KHAU, bấm "Kiểm tra kết nối".
 * 6. Gửi điểm qua Gmail: trong Apps Script chọn hàm capQuyenGuiMail ở thanh trên → bấm Chạy → cho phép gửi email.
 *    (Gmail thường gửi được khoảng 100 thư/ngày; tài khoản trường Google Workspace nhiều hơn.)
 * 7. Lưu đề kiểm tra lên Google Drive: chọn hàm capQuyenDrive → bấm Chạy → cho phép truy cập Drive.
 *    Đề lưu vào thư mục KHO_DE bên dưới (đổi được trong Cài đặt của app), mỗi bài một thư mục con.
 * Sửa code sau này: Triển khai → Quản lý triển khai → bút chì → Phiên bản: Mới → Triển khai (URL giữ nguyên).
 *
 * CẤU TRÚC SHEET:
 *  - "Lớp 10A3": STT | SBD | Họ và tên | <tên bài 1> | <tên bài 2> | …  (sổ điểm, mỗi bài một cột)
 *  - "10A3 · <tên bài>": bảng chi tiết của từng bài (điểm từng phần, xếp loại, nhận xét, bài làm).
 *  - "_dongbo": dữ liệu đồng bộ giữa nhiều máy (app tự quản lý, không cần sửa).
 */
const MAT_KHAU = ''; // ví dụ: 'toan10a3'. Để trống = không cần mật khẩu.

const KHO_DE = '1Td7QOFedJ40ApUwkI0bZfFa97k_vaQbz'; // thư mục Google Drive chứa đề kiểm tra

const PREFIX = 'Lớp ';
const HEAD_BG = '#e8ecf9';

function doGet() {
  return out_({ ok: true, app: 'cham-phieu-ai', msg: 'Kết nối hoạt động. Dán URL này vào app Chấm Phiếu VTL.' });
}

function doPost(e) {
  const lock = LockService.getScriptLock();
  lock.waitLock(25000);
  try {
    const b = JSON.parse((e && e.postData && e.postData.contents) || '{}');
    if (MAT_KHAU && b.token !== MAT_KHAU) return out_({ ok: false, error: 'Sai mật khẩu kết nối' });
    switch (b.action) {
      case 'ping': return out_({ ok: true, ver: 4, name: SpreadsheetApp.getActive().getName(), url: SpreadsheetApp.getActive().getUrl(), classes: listClasses_() });
      case 'getAll': return out_({ ok: true, classes: getAll_() });
      case 'saveRoster': return out_(saveRoster_(b.lop, b.students || []));
      case 'saveScores': return out_(saveScores_(b));
      case 'syncPush': return out_(syncPush_(b));
      case 'syncPull': return out_(syncPull_(b));
      case 'sendMail': return out_(sendMail_(b));
      case 'mailQuota': return out_({ ok: true, remain: MailApp.getRemainingDailyQuota() });
      case 'deSave': return out_(deSave_(b));
      case 'deList': return out_(deList_(b));
      case 'deGet': return out_(deGet_(b));
      default: return out_({ ok: false, error: 'Lệnh không hợp lệ: ' + b.action });
    }
  } catch (err) {
    return out_({ ok: false, error: String((err && err.message) || err) });
  } finally {
    lock.releaseLock();
  }
}

function out_(o) {
  return ContentService.createTextOutput(JSON.stringify(o)).setMimeType(ContentService.MimeType.JSON);
}
function clean_(s) { return String(s || '').replace(/[\[\]\*\?\/\\:]/g, '-').trim().slice(0, 95); }
function norm_(s) { return String(s || '').replace(/\D/g, '').replace(/^0+(?=\d)/, ''); }
function sheetName_(lop) { return clean_(PREFIX + String(lop).trim()); }
function isClassSheet_(sh) {
  if (sh.getLastColumn() < 3) return false;
  const h = sh.getRange(1, 1, 1, 3).getDisplayValues()[0];
  return h[0] === 'STT' && h[1] === 'SBD' && h[2] === 'Họ và tên';
}
function listClasses_() {
  return SpreadsheetApp.getActive().getSheets().filter(isClassSheet_)
    .map(s => s.getName().indexOf(PREFIX) === 0 ? s.getName().slice(PREFIX.length) : s.getName());
}
function classSheet_(lop) {
  const ss = SpreadsheetApp.getActive();
  let sh = ss.getSheetByName(sheetName_(lop));
  if (!sh) {
    sh = ss.insertSheet(sheetName_(lop));
    sh.getRange(1, 1, 1, 3).setValues([['STT', 'SBD', 'Họ và tên']]).setFontWeight('bold').setBackground(HEAD_BG);
    sh.setFrozenRows(1); sh.setFrozenColumns(3); sh.setColumnWidth(3, 210);
  }
  sh.getRange('B:B').setNumberFormat('@');
  return sh;
}
function readStudents_(sh) {
  const n = sh.getLastRow() - 1;
  if (n < 1) return [];
  return sh.getRange(2, 1, n, 3).getDisplayValues()
    .filter(r => r[1] || r[2])
    .map(r => ({ stt: r[0], sbd: r[1], ten: r[2] }));
}
function getAll_() {
  const o = {};
  SpreadsheetApp.getActive().getSheets().filter(isClassSheet_).forEach(s => {
    const name = s.getName().indexOf(PREFIX) === 0 ? s.getName().slice(PREFIX.length) : s.getName();
    o[name] = readStudents_(s);
  });
  return o;
}

/** Thêm học sinh mới, cập nhật STT/họ tên theo SBD; giữ nguyên các cột điểm. Trả về map SBD → số dòng. */
function upsertStudents_(sh, students, overwriteNames) {
  const n = Math.max(0, sh.getLastRow() - 1);
  const data = n ? sh.getRange(2, 1, n, 3).getValues() : [];
  const idx = {};
  data.forEach((r, i) => { const k = norm_(r[1]); if (k) idx[k] = i; });
  let added = 0, updated = 0;
  const extra = [];
  students.forEach(st => {
    const k = norm_(st.sbd);
    if (!k && !st.ten) return;
    if (k && idx[k] !== undefined) {
      const r = data[idx[k]];
      if (overwriteNames) { if (st.stt !== undefined && st.stt !== '') r[0] = st.stt; if (st.ten) r[2] = st.ten; updated++; }
    } else {
      extra.push([st.stt || '', String(st.sbd || ''), st.ten || '']);
      if (k) idx[k] = data.length + extra.length - 1;
      added++;
    }
  });
  if (n) sh.getRange(2, 1, n, 3).setValues(data);
  if (extra.length) sh.getRange(n + 2, 1, extra.length, 3).setValues(extra);
  const rows = {};
  Object.keys(idx).forEach(k => { rows[k] = idx[k] + 2; });
  return { rows, added, updated };
}

function saveRoster_(lop, students) {
  if (!lop) return { ok: false, error: 'Thiếu tên lớp' };
  const sh = classSheet_(lop);
  const r = upsertStudents_(sh, students, true);
  return { ok: true, sheet: sh.getName(), added: r.added, updated: r.updated, url: SpreadsheetApp.getActive().getUrl() + '#gid=' + sh.getSheetId() };
}

/**
 * b = { lop, bai, students: [{stt, sbd, ten, total}], header: [...], rows: [[...]] }
 */
function saveScores_(b) {
  const ss = SpreadsheetApp.getActive();
  const lop = String(b.lop || 'Chưa xếp lớp').trim();
  const bai = clean_(b.bai || 'Bài kiểm tra');
  const students = b.students || [];
  const sh = classSheet_(lop);

  // 1) Sổ điểm của lớp: mỗi bài một cột
  const u = upsertStudents_(sh, students, false);
  const lastCol = Math.max(3, sh.getLastColumn());
  const head = sh.getRange(1, 1, 1, lastCol).getDisplayValues()[0];
  let col = head.indexOf(bai) + 1;
  if (!col) {
    col = lastCol + 1;
    sh.getRange(1, col).setValue(bai).setFontWeight('bold').setBackground(HEAD_BG).setWrap(true);
    sh.setColumnWidth(col, 110);
  }
  const nRows = sh.getLastRow() - 1;
  let saved = 0;
  if (nRows > 0) {
    const colRange = sh.getRange(2, col, nRows, 1);
    const vals = colRange.getValues();
    students.forEach(st => {
      const r = u.rows[norm_(st.sbd)];
      if (r && st.total !== '' && st.total !== null && st.total !== undefined) { vals[r - 2][0] = st.total; saved++; }
    });
    colRange.setValues(vals);
  }

  // 2) Sheet chi tiết của bài
  let detail = '';
  if (Array.isArray(b.header) && b.header.length) {
    detail = clean_(lop + ' · ' + bai);
    let ds = ss.getSheetByName(detail);
    if (!ds) ds = ss.insertSheet(detail); else ds.clear();
    const w = b.header.length;
    const rows = [b.header].concat((b.rows || []).map(r => { const a = r.slice(0, w); while (a.length < w) a.push(''); return a; }));
    ds.getRange(1, 1, rows.length, w).setValues(rows);
    ds.getRange(1, 1, 1, w).setFontWeight('bold').setBackground(HEAD_BG);
    ds.setFrozenRows(1);
    const nx = b.header.indexOf('Nhận xét');
    if (nx >= 0) { ds.setColumnWidth(nx + 1, 380); ds.getRange(2, nx + 1, Math.max(1, rows.length - 1), 1).setWrap(true); }
  }
  return { ok: true, sheet: sh.getName(), detail: detail, saved: saved, added: u.added, url: ss.getUrl() + '#gid=' + sh.getSheetId() };
}

/* ---------- Đồng bộ nhiều máy ----------
 * Mỗi dòng của sheet "_dongbo": phiên | mã phiếu | ts (giờ máy gửi) | srv (thứ tự máy chủ) | đã xóa | dữ liệu | ảnh
 * Máy gửi: syncPush { session, recs: [{ sid, ts, del, json, img }] }
 * Máy nhận (mỗi 10 giây): syncPull { session, since } → các dòng có srv > since
 */
const SYNC_SHEET = '_dongbo';
function syncSheet_() {
  const ss = SpreadsheetApp.getActive();
  let sh = ss.getSheetByName(SYNC_SHEET);
  if (!sh) {
    sh = ss.insertSheet(SYNC_SHEET);
    sh.getRange(1, 1, 1, 7).setValues([['phien', 'ma_phieu', 'ts', 'srv', 'da_xoa', 'du_lieu', 'anh']]).setFontWeight('bold');
    sh.setFrozenRows(1);
    try { sh.hideSheet(); } catch (e) {}
  }
  return sh;
}
function nextSrv_() {
  const p = PropertiesService.getScriptProperties();
  const v = Math.max(Date.now(), Number(p.getProperty('srv') || 0) + 1);
  p.setProperty('srv', String(v));
  return v;
}
function syncPush_(b) {
  const ses = String(b.session || '').trim();
  if (!ses) return { ok: false, error: 'Thiếu mã phiên' };
  const recs = b.recs || [];
  const sh = syncSheet_();
  const n = Math.max(0, sh.getLastRow() - 1);
  const keys = n ? sh.getRange(2, 1, n, 3).getValues() : [];
  const idx = {};
  keys.forEach((r, i) => { idx[r[0] + '|' + r[1]] = { row: i + 2, ts: Number(r[2]) || 0 }; });
  const add = [];
  let srv = 0, saved = 0;
  recs.forEach(r => {
    const k = ses + '|' + r.sid, cur = idx[k], ts = Number(r.ts) || 0;
    if (cur && cur.ts > ts) return;                           // bản trên máy chủ mới hơn
    srv = nextSrv_();
    const row = [ses, String(r.sid), ts, srv, r.del ? 1 : 0, r.del ? '' : String(r.json || '').slice(0, 49000), r.del ? '' : String(r.img || '').slice(0, 49000)];
    if (cur) sh.getRange(cur.row, 1, 1, 7).setValues([row]);
    else { add.push(row); idx[k] = { row: -1, ts: ts }; }
    saved++;
  });
  if (add.length) sh.getRange(sh.getLastRow() + 1, 1, add.length, 7).setValues(add);
  return { ok: true, saved: saved, srv: srv };
}
function syncPull_(b) {
  const ses = String(b.session || '').trim(), since = Number(b.since) || 0;
  const sh = syncSheet_();
  const n = Math.max(0, sh.getLastRow() - 1);
  if (!n) return { ok: true, recs: [], srv: since };
  const meta = sh.getRange(2, 1, n, 5).getValues();
  const hit = [];
  let max = since;
  meta.forEach((r, i) => { if (r[0] === ses && Number(r[3]) > since) { hit.push(i); if (Number(r[3]) > max) max = Number(r[3]); } });
  if (!hit.length) return { ok: true, recs: [], srv: max };
  const body = hit.length > 15 ? sh.getRange(2, 6, n, 2).getValues() : null;
  const recs = hit.map(i => {
    const r = meta[i], bb = body ? body[i] : sh.getRange(i + 2, 6, 1, 2).getValues()[0];
    return { sid: String(r[1]), ts: Number(r[2]) || 0, srv: Number(r[3]) || 0, del: Number(r[4]) === 1, json: bb[0], img: bb[1] };
  });
  return { ok: true, recs: recs, srv: max };
}

/** Chạy hàm này một lần trong Apps Script (nút Chạy) để cho phép gửi email. */
function capQuyenGuiMail() {
  Logger.log('Còn ' + MailApp.getRemainingDailyQuota() + ' lượt gửi email hôm nay.');
}

/** b = { to, subject, body, name, pdf (base64), pdfName } */
function sendMail_(b) {
  const to = String(b.to || '').split(/[,;\s]+/).filter(function (x) { return /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(x); }).join(',');
  if (!to) return { ok: false, error: 'Thiếu địa chỉ email' };
  if (MailApp.getRemainingDailyQuota() < 1) return { ok: false, error: 'Tài khoản Google đã hết lượt gửi email hôm nay (quota)' };
  const opt = { name: String(b.name || 'Giáo viên').slice(0, 60) };
  if (b.pdf) opt.attachments = [Utilities.newBlob(Utilities.base64Decode(b.pdf), 'application/pdf', String(b.pdfName || 'ket-qua.pdf'))];
  MailApp.sendEmail(to, String(b.subject || 'Kết quả bài kiểm tra').slice(0, 250), String(b.body || ''), opt);
  return { ok: true, remain: MailApp.getRemainingDailyQuota() };
}

/* ---------- Kho đề kiểm tra trên Google Drive ---------- */
/** Chạy hàm này một lần trong Apps Script (nút Chạy) để cho phép lưu đề lên Drive. */
function capQuyenDrive() {
  Logger.log('Kho đề: ' + DriveApp.getFolderById(KHO_DE).getName());
}
function khoRoot_(id) { return DriveApp.getFolderById(String(id || KHO_DE)); }
function deFolder_(root, bai) {   // mỗi bài một thư mục con, nhận ra bằng mô tả "cpa:<mã bài>"
  const tag = 'cpa:' + bai.id, it = root.getFolders();
  while (it.hasNext()) { const f = it.next(); if (f.getDescription() === tag) return f; }
  const f = root.createFolder(clean_([bai.ngay, bai.ten, bai.lop ? 'Lớp ' + bai.lop : ''].filter(String).join(' · ')));
  f.setDescription(tag);
  return f;
}
function deFiles_(f) {
  const out = [], it = f.getFiles();
  while (it.hasNext()) {
    const x = it.next(), d = x.getDescription() || '';
    if (d.indexOf('de:') === 0) out.push({ code: d.slice(3), id: x.getId(), name: x.getName(), url: x.getUrl(), size: x.getSize(), mime: x.getMimeType() });
  }
  return out;
}
/** b = { folder, bai: {id, ten, lop, ngay, kieu}, key: {...}, files: [{code, name, mime, b64}] } */
function deSave_(b) {
  if (!b.bai || !b.bai.id) return { ok: false, error: 'Thiếu thông tin bài' };
  const root = khoRoot_(b.folder), f = deFolder_(root, b.bai);
  (b.files || []).forEach(function (x) {
    const old = f.getFiles();
    while (old.hasNext()) { const o = old.next(); if (o.getDescription() === 'de:' + x.code) o.setTrashed(true); }
    const blob = Utilities.newBlob(Utilities.base64Decode(x.b64), x.mime || 'application/octet-stream', clean_('Mã ' + x.code + ' - ' + x.name));
    f.createFile(blob).setDescription('de:' + x.code);
  });
  const meta = JSON.stringify({ app: 'cham-phieu-ai', v: 1, bai: b.bai, key: b.key || {}, savedAt: new Date().toISOString() });
  const js = f.getFilesByName('dap-an.json');
  if (js.hasNext()) js.next().setContent(meta); else f.createFile('dap-an.json', meta, 'application/json');
  return { ok: true, folder: { id: f.getId(), url: f.getUrl(), name: f.getName() }, files: deFiles_(f) };
}
function deList_(b) {
  const root = khoRoot_(b.folder), out = [], it = root.getFolders();
  while (it.hasNext()) {
    const f = it.next();
    if ((f.getDescription() || '').indexOf('cpa:') !== 0) continue;
    const js = f.getFilesByName('dap-an.json');
    if (!js.hasNext()) continue;
    let m; try { m = JSON.parse(js.next().getBlob().getDataAsString()); } catch (e) { continue; }
    out.push({ folder: { id: f.getId(), url: f.getUrl(), name: f.getName() }, bai: m.bai, key: m.key, savedAt: m.savedAt, files: deFiles_(f) });
  }
  out.sort(function (a, c) { return String(c.savedAt).localeCompare(String(a.savedAt)); });
  return { ok: true, root: { name: root.getName(), url: root.getUrl() }, items: out };
}
function deGet_(b) {
  const f = DriveApp.getFileById(String(b.id || ''));
  if ((f.getDescription() || '').indexOf('de:') !== 0) return { ok: false, error: 'File này không thuộc kho đề' };
  if (f.getSize() > 25 * 1024 * 1024) return { ok: false, error: 'File lớn hơn 25 MB, thầy bấm Mở để tải trên Drive' };
  return { ok: true, name: f.getName(), mime: f.getMimeType(), b64: Utilities.base64Encode(f.getBlob().getBytes()) };
}
