/* 사이트 방문·내려받기 집계 (모든 프로그램 공통)
 * ─────────────────────────────────────────────────────────────
 * 숫자는 Supabase(상담신청-플래너 프로젝트)의 site_stats_daily 표에
 * '어느 사이트가 · 어느 날 · 몇 번' 만 쌓입니다. IP·쿠키·기기 지문은 저장하지 않습니다.
 *
 * 쓰는 법 (각 사이트 HTML에 한 줄):
 *   <script src="/site-stats.js" data-site="judge"
 *           data-kinds="pdf:PDF 다운로드,apk:APK 다운로드"></script>
 *
 * 화면에 숫자를 넣을 곳:
 *   <div data-site-stats></div>            → 꼬리말용 한 줄
 *   <div data-site-stats="box"></div>      → 관리 화면용 크림색 요약 상자(캡처와 같은 모양)
 *   <div data-site-stats="box" data-visit="off"></div>  → 관리 화면(방문은 세지 않음)
 *
 * 내려받기 단추에 붙이기:
 *   <a href="..." data-stats-hit="pdf">PDF 받기</a>   (누르면 1회로 셈)
 *   또는  SiteStats.hit('pdf')
 *
 * 신청 건수처럼 실제 기록이 있는 숫자는 이 스크립트가 아니라 그 사이트의
 * 관리 데이터에서 세어 SiteStats.renderExtra({apply: 12}) 로 넘깁니다.
 */
(function () {
  'use strict';

  var SB_URL = 'https://emgsfdnnuzbyoknpthmi.supabase.co';
  var SB_KEY = 'sb_publishable_dz0a1MCu6fh5H7N1RyllEw_um8ZZuYh';

  var me = document.currentScript;
  var SITE = (me && me.getAttribute('data-site')) || '';
  if (!SITE) {
    var host = location.hostname.replace(/^www\./, '').split('.')[0] || 'site';
    SITE = host.replace(/[^a-z0-9-]/gi, '').toLowerCase().slice(0, 32) || 'site';
  }
  SITE = SITE.toLowerCase().replace(/[^a-z0-9-]/g, '').slice(0, 32);

  // 종류 목록: "pdf:PDF 다운로드,apk:APK 다운로드" — 뒤에 :단위 를 붙이면 단위가 바뀝니다.
  var KINDS = [];
  (function () {
    var raw = (me && me.getAttribute('data-kinds')) || '';
    raw.split(',').forEach(function (part) {
      part = part.trim();
      if (!part) return;
      var bits = part.split(':');
      var code = (bits[0] || '').trim().toLowerCase();
      if (!/^[a-z0-9_]{2,24}$/.test(code)) return;
      var label = (bits[1] || code).trim();
      var unit = (bits[2] || '회').trim();
      KINDS.push({ code: code, label: label, unit: unit });
    });
  })();

  function kstDay() {
    return new Date(Date.now() + 9 * 3600 * 1000).toISOString().slice(0, 10);
  }

  function rpc(name, body) {
    return fetch(SB_URL + '/rest/v1/rpc/' + name, {
      method: 'POST',
      headers: {
        apikey: SB_KEY,
        Authorization: 'Bearer ' + SB_KEY,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(body || {}),
      keepalive: true,
      cache: 'no-store',
    }).then(function (r) {
      if (!r.ok) throw new Error('stats ' + r.status);
      var text = '';
      return r.text().then(function (t) {
        text = t;
        return text ? JSON.parse(text) : null;
      });
    });
  }

  var state = null;     // 마지막으로 받아 둔 숫자
  var extra = {};       // 신청 건수처럼 바깥에서 넘긴 숫자
  var waiting = [];     // 숫자가 아직 없을 때 그릴 곳

  function hit(kind) {
    if (!/^[a-z0-9_]{2,24}$/.test(kind)) return Promise.resolve();
    return rpc('site_stat_hit', { p_site: SITE, p_kind: kind }).catch(function () {});
  }

  function num(v) {
    return (Number(v) || 0).toLocaleString('ko-KR');
  }

  function load() {
    return rpc('site_stats', { p_site: SITE }).then(function (data) {
      if (!data) return null;
      state = {
        today: data.today || {},
        total: data.total || {},
      };
      paint();
      return state;
    }).catch(function () { return null; });
  }

  function esc(s) {
    return String(s).replace(/[&<>"]/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c];
    });
  }

  function paint() {
    if (!state) return;
    var boxes = document.querySelectorAll('[data-site-stats]');
    for (var i = 0; i < boxes.length; i++) {
      var el = boxes[i];
      var box = el.getAttribute('data-site-stats') === 'box';
      var parts = [];
      parts.push(pair('오늘 방문', state.today.visit, '명'));
      parts.push(pair('누적 방문', state.total.visit, '명'));
      for (var k = 0; k < KINDS.length; k++) {
        var kind = KINDS[k];
        parts.push(pair(kind.label, state.total[kind.code], kind.unit));
      }
      for (var key in extra) {
        if (!Object.prototype.hasOwnProperty.call(extra, key)) continue;
        parts.push(pair(key, extra[key], '건'));
      }
      el.className = box ? 'site-stats site-stats-box' : 'site-stats site-stats-line';
      el.innerHTML = parts.join('');
      el.hidden = false;
    }
  }

  function pair(label, value, unit) {
    return '<span class="site-stats-pair"><span class="site-stats-label">' + esc(label) +
      '</span> <b class="site-stats-num">' + num(value) + '</b>' + esc(unit || '') + '</span>';
  }

  function injectStyle() {
    if (document.getElementById('site-stats-style')) return;
    var css = '' +
      '.site-stats{font-variant-numeric:tabular-nums}' +
      '.site-stats-line{display:flex;flex-wrap:wrap;gap:4px 14px;align-items:baseline;font-size:13.5px;line-height:1.6;color:#4a5468}' +
      '.site-stats-line .site-stats-num{color:#14213D;font-weight:700}' +
      '.site-stats-box{display:grid;grid-template-columns:repeat(auto-fit,minmax(150px,1fr));gap:10px 26px;' +
      'background:#F5EFE1;border:1px solid #E6DCC7;border-radius:14px;padding:16px 20px;font-size:15px;color:#4a5468}' +
      '.site-stats-box .site-stats-pair{white-space:nowrap}' +
      '.site-stats-box .site-stats-num{color:#14213D;font-weight:700;font-size:17px;margin:0 1px}' +
      '@media (max-width:520px){.site-stats-box{grid-template-columns:1fr 1fr;gap:8px 14px;padding:14px 16px;font-size:14px}' +
      '.site-stats-box .site-stats-num{font-size:16px}}';
    var st = document.createElement('style');
    st.id = 'site-stats-style';
    st.appendChild(document.createTextNode(css));
    document.head.appendChild(st);
  }

  function autoVisit() {
    var target = document.querySelector('[data-site-stats]');
    if (target && target.getAttribute('data-visit') === 'off') return;
    var key = 'site_stats_seen_' + SITE;
    var day = kstDay();
    var seen = '';
    try { seen = localStorage.getItem(key) || ''; } catch (e) { seen = ''; }
    if (seen === day) return;
    hit('visit');
    try { localStorage.setItem(key, day); } catch (e) { /* 저장 못 해도 숫자는 보여 준다 */ }
  }

  function bindClicks() {
    document.addEventListener('click', function (e) {
      var el = e.target && e.target.closest ? e.target.closest('[data-stats-hit]') : null;
      if (!el) return;
      hit(el.getAttribute('data-stats-hit'));
    }, true);
  }

  function boot() {
    injectStyle();
    autoVisit();
    bindClicks();
    load();
  }

  window.SiteStats = {
    site: SITE,
    hit: hit,
    load: load,
    // 신청 건수처럼 다른 곳에서 센 숫자를 요약 상자에 함께 보여 줄 때
    renderExtra: function (more) {
      extra = more || {};
      paint();
    },
    refresh: function () { return load(); },
  };

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', boot);
  } else {
    boot();
  }
})();
