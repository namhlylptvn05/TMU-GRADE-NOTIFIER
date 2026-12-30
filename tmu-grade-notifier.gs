/*
 * CẤU HÌNH - các giá trị liên quan đến tính bảo mật bên dưới đã được ẩn. Sẽ thay thế khi áp dụng thực tế.
 * Tài khoản, mật khẩu, apikey KHÔNG ghi vào mã: lưu trong Thuộc tính tập lệnh
 * (TMU_USER, TMU_PASS, TMU_APIKEY).
 */
const BASE = 'https://DIA_CHI_API/api';                 // thay đổi dựa trên thực tế
const MA_CHUONG_TRINH = 'MA_CHUONG_TRINH';              // thay đổi dựa trên thực tế
const CLIENT_ID = 'MA_CLIENT';                          // thay đổi dựa trên thực tế
const LOGIN_PATH = '/DUONG_DAN_DANG_NHAP';              // thay đổi dựa trên thực tế
const MARKS_PATH = '/DUONG_DAN_BANG_DIEM';              // thay đổi dựa trên thực tế
const DETAIL_PATH = '/DUONG_DAN_DIEM_THANH_PHAN';       // thay đổi dựa trên thực tế
const MARKS_URL = BASE + MARKS_PATH + '?ctdt=' + MA_CHUONG_TRINH + '&&loai=SV';
const PROPS = () => PropertiesService.getScriptProperties();

/*HÀM CHẠY*/
function kiemTraKetNoi() {
  const records = findRecords(api(MARKS_URL));
  const withId = records.filter(r => detailId(r));
  Logger.log('Đọc được %s môn, %s môn có mã xem chi tiết.', records.length, withId.length);
  if (withId.length) Logger.log('Chi tiết 1 môn: %s dòng', api(detailUrl(detailId(withId[withId.length - 1]))).length);
  sendMail('Thử thông báo', 'Kết nối thành công. Đọc được ' + records.length + ' môn.');
}
function batDau() {
  ScriptApp.getProjectTriggers().forEach(t => ScriptApp.deleteTrigger(t));
  PROPS().deleteProperty('FAILS');
  kiemTraDiem();
  ScriptApp.newTrigger('kiemTraDiem').timeBased().everyMinutes(15).create();
}
function dung() {
  ScriptApp.getProjectTriggers().forEach(t => ScriptApp.deleteTrigger(t));
}

/*XỬ LÝ CHÍNH*/
function kiemTraDiem() {
  const lock = LockService.getScriptLock();
  if (!lock.tryLock(1000)) return;
  try {
    const old = loadState();
    const now = snapshot(findRecords(api(MARKS_URL)), old);
    if (!old) {
      sendMail('Đã bật theo dõi điểm', 'Đang theo dõi ' + Object.keys(now.c).length + ' môn.');
    } else {
      const msg = compare(old, now);
      if (msg.length) sendMail('Có cập nhật điểm', msg.join('\n\n'));
    }
    saveState(now); // chỉ lưu sau khi gửi thư thành công
    PROPS().deleteProperty('FAILS');
  } catch (e) {
    const n = Number(PROPS().getProperty('FAILS') || 0) + 1;
    PROPS().setProperty('FAILS', String(n));
    if (String(e).indexOf('SAI_DANG_NHAP') >= 0) {
      dung();
      sendMail('Đã DỪNG theo dõi: đăng nhập thất bại', 'Kiểm tra TMU_USER, TMU_PASS rồi chạy lại batDau.');
    } else if (n === 4) {
      sendMail('Theo dõi điểm đang lỗi', 'Lỗi 4 lần liên tiếp: ' + e);
    }
    throw e;
  } finally {
    lock.releaseLock();
  }
}

/*GỌI MÁY CHỦ TRƯỜNG*/
function baseHeaders() {
  return { apikey: PROPS().getProperty('TMU_APIKEY'), clientid: CLIENT_ID };
}
function login() {
  const res = UrlFetchApp.fetch(BASE + LOGIN_PATH, {
    method: 'post', contentType: 'application/json', headers: baseHeaders(), muteHttpExceptions: true,
    payload: JSON.stringify({ username: PROPS().getProperty('TMU_USER'), password: PROPS().getProperty('TMU_PASS') })
  });
  const code = res.getResponseCode();
  if (code === 400 || code === 401) throw new Error('SAI_DANG_NHAP ' + code);
  if (code !== 200) throw new Error('Đăng nhập lỗi ' + code);
  const token = JSON.parse(res.getContentText()).Token;
  if (!token) throw new Error('SAI_DANG_NHAP: không nhận được token');
  CacheService.getScriptCache().put('TOKEN', token, 3600);
  return token;
}
function api(url, retried) {
  const token = CacheService.getScriptCache().get('TOKEN') || login();
  const headers = baseHeaders();
  headers.Authorization = 'Bearer ' + token;
  const res = UrlFetchApp.fetch(url, { headers: headers, muteHttpExceptions: true });
  const code = res.getResponseCode();
  if (code === 401 && !retried) {
    CacheService.getScriptCache().remove('TOKEN');
    return api(url, true);
  }
  if (code !== 200) throw new Error('Lỗi ' + code + ' khi đọc ' + url.split('?')[0]);
  return JSON.parse(res.getContentText());
}

/*ĐỌC DỮ LIỆU*/
function findRecords(node, out) {
  out = out || [];
  if (node && typeof node === 'object') {
    if (node.CurriculumID !== undefined && node.CurriculumName !== undefined) out.push(node);
    else Object.keys(node).forEach(k => findRecords(node[k], out));
  }
  return out;
}
const blank = v => v === null || v === undefined || v === '';
const termOf = r => (r.YearStudy || r.NamHoc) + ' ' + (r.TermID || r.HocKy);
function detailId(r) {
  const ok = v => typeof v === 'string' && /^\d{3}_[^_]+_\w+$/.test(v);
  return ok(r.ScheduleStudyUnitID) ? r.ScheduleStudyUnitID : Object.keys(r).map(k => r[k]).filter(ok)[0];
}
const detailUrl = id => BASE + DETAIL_PATH + '?id=' + encodeURIComponent(id);
function num(v) {
  if (blank(v)) return null;
  const n = parseFloat(String(v).replace(',', '.'));
  return isNaN(n) ? null : n;
}

function snapshot(records, old) {
  if (!records.length) throw new Error('Không đọc được môn nào');
  const latest = records.map(termOf).sort().pop();
  const s = { c: {}, t: {} };
  records.forEach(r => {
    const term = termOf(r), key = term + '|' + r.CurriculumID;
    const prev = old && old.c[key];
    const c = { n: r.CurriculumName, term: term, tc: num(r.Credits), d10: r.DiemTK_10, d4: r.DiemTK_4,
      chu: r.DiemTK_Chu, pass: String(r.IsPass), p: prev ? prev.p : {} };
    // Chỉ tải điểm thành phần của kỳ mới nhất, môn chưa có điểm tổng kết và môn vừa có điểm
    const id = detailId(r);
    if (id && (term === latest || blank(r.DiemTK_10) || (prev && blank(prev.d10)))) {
      c.p = {};
      api(detailUrl(id)).forEach(d => {
        const marks = [d.FirstMark, d.SecondMark, d.ThirdMark, d.FourthMark, d.FifthMark].filter(m => !blank(m));
        if (marks.length) c.p[d.AssignmentName] = marks.join(' / ');
      });
    }
    s.c[key] = c;
    s.t[term] = { 'Tín chỉ đạt học kỳ': r.Dat_HK, 'Điểm TB học kỳ': r.TB_HK, 'Điểm TB học kỳ (hệ 4)': r.TB_HK_4,
      'Tín chỉ tích lũy': r.Dat_TL_HK, 'Điểm TB tích lũy': r.TB_TL_HK, 'Điểm rèn luyện': r.DiemRenLuyenHK };
  });
  return s;
}

/*SO SÁNH VÀ DỰ ĐOÁN*/
function compare(old, now) {
  const msg = [], newPass = {};
  Object.keys(now.c).forEach(k => {
    const a = old.c[k] || { p: {} }, b = now.c[k], lines = [];
    Object.keys(b.p).forEach(name => {
      if (a.p[name] !== b.p[name]) lines.push(name + ': ' + b.p[name] + (a.p[name] ? ' (trước: ' + a.p[name] + ')' : ''));
    });
    if (!blank(b.d10) && String(a.d10) !== String(b.d10)) lines.push('Tổng kết: ' + b.d10 + ' | hệ 4: ' + b.d4 + ' | ' + b.chu);
    const passedNow = b.pass !== String(a.pass) && /^(true|1)$/i.test(b.pass);
    if (passedNow) newPass[b.term] = (newPass[b.term] || 0) + (b.tc || 0);
    if (lines.length) msg.push('[ĐIỂM THẬT] ' + b.n + ' (' + b.term + ')\n' + lines.join('\n'));
  });

  Object.keys(now.t).forEach(term => {
    const a = old.t[term] || {}, b = now.t[term];
    const changed = Object.keys(b).filter(f => !blank(b[f]) && String(a[f]) !== String(b[f]));
    if (!changed.length) return;
    let text = '[CHỈ SỐ ' + term + ']\n' + changed.map(f => f + ': ' + (blank(a[f]) ? '–' : a[f]) + ' → ' + b[f]).join('\n');

    const oldTc = num(a['Tín chỉ đạt học kỳ']) || 0, newTc = num(b['Tín chỉ đạt học kỳ']) || 0;
    const remain = newTc - oldTc - (newPass[term] || 0);
    if (remain > 0) {
      const cand = Object.keys(now.c).map(k => now.c[k]).filter(c => c.term === term && blank(c.d10) && c.tc);
      const sets = subsets(cand, remain);
      if (sets.length) {
        text += '\n[DỰ ĐOÁN] Thêm ' + remain + ' tín đạt, có thể là:\n' +
          sets.slice(0, 10).map(x => '- ' + x.map(c => c.n).join(' + ')).join('\n') +
          (sets.length > 10 ? '\n- ... và ' + (sets.length - 10) + ' khả năng khác' : '');
      } else text += '\n[DỰ ĐOÁN] Thêm ' + remain + ' tín nhưng không khớp môn nào.';
      const g1 = num(b['Điểm TB học kỳ (hệ 4)']), g0 = oldTc ? num(a['Điểm TB học kỳ (hệ 4)']) : 0;
      if (g1 !== null && g0 !== null && !newPass[term]) {
        const avg = (g1 * newTc - g0 * oldTc) / remain;
        if (avg >= 0 && avg <= 4.05) text += '\n[DỰ ĐOÁN] Điểm hệ 4 trung bình của phần mới: khoảng ' + avg.toFixed(1);
      }
    }
    msg.push(text);
  });
  return msg;
}
function subsets(list, target) {
  const out = [];
  (function go(i, sum, picked) {
    if (sum === target) return out.push(picked);
    for (let j = i; j < list.length; j++)
      if (sum + list[j].tc <= target) go(j + 1, sum + list[j].tc, picked.concat(list[j]));
  })(0, 0, []);
  return out;
}

/*LƯU TRỮ VÀ GỬI THƯ*/
function saveState(s) {
  const text = JSON.stringify(s), size = 2500, n = Math.ceil(text.length / size), data = { S_N: String(n) };
  for (let i = 0; i < n; i++) data['S_' + i] = text.substr(i * size, size);
  PROPS().setProperties(data);
}
function loadState() {
  const all = PROPS().getProperties();
  if (!all.S_N) return null;
  let text = '';
  for (let i = 0; i < Number(all.S_N); i++) text += all['S_' + i];
  return JSON.parse(text);
}
function sendMail(subject, body) {
  const to = PROPS().getProperty('MAIL_TO') || Session.getEffectiveUser().getEmail();
  MailApp.sendEmail(to, '[TMU] ' + subject, body);
}
