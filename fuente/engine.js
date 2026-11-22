(function () {
  'use strict';
  var $ = function (s) { return document.querySelector(s); };
  var esc = function (s) { return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;'); };

  /* ---------- texto con formato mínimo: `código`, **negrita**, *cursiva*, [enlace](url) ---------- */
  function md(s) {
    var codes = [];
    s = s.replace(/`([^`]+)`/g, function (_, c) { codes.push(c); return '\u0000' + (codes.length - 1) + '\u0000'; });
    s = esc(s);
    s = s.replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>');
    s = s.replace(/(^|[^*\w])\*([^*\s][^*]*?)\*(?!\w)/g, '$1<em>$2</em>');
    s = s.replace(/\[([^\]]+)\]\(#([\w-]+)\)/g, '<a href="#$2">$1</a>');
    s = s.replace(/\[([^\]]+)\]\((https?:[^)\s]+)\)/g, '<a href="$2" target="_blank" rel="noopener">$1</a>');
    s = s.replace(/\u0000(\d+)\u0000/g, function (_, i) { return '<code>' + esc(codes[i]) + '</code>'; });
    return s;
  }

  /* ---------- resaltado de sintaxis Java ---------- */
  var KW = new Set(('abstract boolean break byte case catch char class continue default do double else enum extends final finally float for if implements import instanceof int interface long new package private protected public record return short static super switch this throw throws try void while var null true false').split(' '));
  function hl(src) {
    var re = /(\/\/[^\n]*|\/\*[\s\S]*?\*\/)|("(?:\\.|[^"\\\n])*"|'(?:\\.|[^'\\\n])*')|(@[A-Za-z]+)|\b(\d+(?:\.\d+)?[LlFfDd]?)\b|\b([A-Za-z_]\w*)\b/g;
    var out = '', last = 0, m;
    while ((m = re.exec(src))) {
      out += esc(src.slice(last, m.index));
      if (m[1]) out += '<span class="c">' + esc(m[1]) + '</span>';
      else if (m[2]) out += '<span class="s">' + esc(m[2]) + '</span>';
      else if (m[3]) out += '<span class="a">' + esc(m[3]) + '</span>';
      else if (m[4]) out += '<span class="n">' + esc(m[4]) + '</span>';
      else if (KW.has(m[5])) out += '<span class="k">' + m[5] + '</span>';
      else if (/^[A-Z]/.test(m[5])) out += '<span class="t">' + m[5] + '</span>';
      else out += m[5];
      last = re.lastIndex;
    }
    return out + esc(src.slice(last));
  }

  /* ---------- lectura del temario (formato de texto de la etiqueta #course) ---------- */
  function paras(lines) {
    var res = [], buf = [];
    lines.forEach(function (l) {
      if (!l.trim()) { if (buf.length) { res.push(buf.join(' ')); buf = []; } }
      else buf.push(l.trim());
    });
    if (buf.length) res.push(buf.join(' '));
    return res;
  }
  function trimBlank(lines) {
    var a = 0, b = lines.length;
    while (a < b && !lines[a].trim()) a++;
    while (b > a && !lines[b - 1].trim()) b--;
    return lines.slice(a, b);
  }
  function parse(raw) {
    var lines = raw.replace(/\r/g, '').split('\n');
    var mods = [], mod = null, les = null, i = 0;
    function add(b) { if (les) les.b.push(b); }
    while (i < lines.length) {
      var ln = lines[i];
      if (!ln.trim()) { i++; continue; }
      var m = ln.match(/^@(\w+)\s*(.*)$/);
      if (!m) {
        var buf = [];
        while (i < lines.length && lines[i].trim() && lines[i].charAt(0) !== '@') buf.push(lines[i++].trim());
        add({ t: 'p', x: buf.join(' ') });
        continue;
      }
      var d = m[1], arg = m[2];
      i++;
      if (d === 'module') {
        var p = arg.split('|').map(function (s) { return s.trim(); });
        mod = { id: p[0], title: p[1], blurb: p[2], l: [] };
        mods.push(mod);
        continue;
      }
      if (d === 'lesson') {
        var q = arg.split('|').map(function (s) { return s.trim(); });
        les = { id: q[0], title: q[1], min: +q[2], b: [], q: [], task: null, mod: mod };
        mod.l.push(les);
        continue;
      }
      if (d === 'h') { add({ t: 'h', x: arg }); continue; }
      var body = [];
      while (i < lines.length && lines[i].trim() !== '@end') body.push(lines[i++]);
      i++;
      if (d === 'tip' || d === 'warn') add({ t: d, ps: paras(body) });
      else if (d === 'list') add({ t: 'list', items: body.filter(function (l) { return /^- /.test(l); }).map(function (l) { return l.slice(2); }) });
      else if (d === 'steps') add({ t: 'steps', items: body.filter(function (l) { return /^- /.test(l); }).map(function (l) { var k = l.slice(2).split(' :: '); return [k[0], k[1] || '']; }) });
      else if (d === 'table') {
        var rows = body.filter(function (l) { return l.trim(); }).map(function (l) { return l.split(/\s\|\s/).map(function (c) { return c.trim(); }); });
        add({ t: 'table', head: rows[0], rows: rows.slice(1) });
      }
      else if (d === 'flow') add({ t: 'flow', items: body.filter(function (l) { return l.trim(); }).map(function (l) { return l.split(' | '); }) });
      else if (d === 'sh') add({ t: 'sh', lines: trimBlank(body) });
      else if (d === 'code') {
        var oi = body.findIndex(function (l) { return l.trim() === '@out'; });
        var code = trimBlank(oi < 0 ? body : body.slice(0, oi)).join('\n');
        var out = oi < 0 ? null : body.slice(oi + 1).join('\n').replace(/\s+$/, '');
        add({ t: 'code', file: arg || 'Java', code: code, out: out });
      }
      else if (d === 'quiz') {
        var cur = null;
        body.forEach(function (l) {
          if (l.indexOf('? ') === 0) { cur = { q: l.slice(2), code: [], o: [], a: -1, w: '' }; les.q.push(cur); }
          else if (!cur) return;
          else if (l.indexOf('| ') === 0) cur.code.push(l.slice(2));
          else if (l === '|') cur.code.push('');
          else if (l.indexOf('- ') === 0) cur.o.push(l.slice(2));
          else if (l.indexOf('+ ') === 0) { cur.a = cur.o.length; cur.o.push(l.slice(2)); }
          else if (l.indexOf('= ') === 0) cur.w = l.slice(2);
        });
        les.q.forEach(function (x, qi) {
          x.code = x.code.length ? x.code.join('\n') : '';
          /* mezcla estable: el orden de las opciones no delata la correcta y es el mismo en cada visita */
          var seed = 2166136261;
          (les.id + qi).split('').forEach(function (ch) { seed = Math.imul(seed ^ ch.charCodeAt(0), 16777619) >>> 0; });
          var rnd = function () { seed = (seed + 0x6D2B79F5) >>> 0; var t = seed; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
          var right = x.o[x.a], arr = x.o.slice();
          for (var k = arr.length - 1; k > 0; k--) { var j = Math.floor(rnd() * (k + 1)), tmp = arr[k]; arr[k] = arr[j]; arr[j] = tmp; }
          x.o = arr; x.a = arr.indexOf(right);
        });
      }
      else if (d === 'task') {
        var mode = 'st', st = [], hint = [], sols = [], curS = null;
        body.forEach(function (l) {
          var mm = l.match(/^@(hint|solution)\b\s*(.*)$/);
          if (mm) {
            if (mm[1] === 'hint') { mode = 'hint'; return; }
            mode = 'sol';
            var a2 = mm[2].trim(), tx = /^text\b/.test(a2), nm = a2.replace(/^text\s*/, '');
            curS = { text: tx, file: nm || (tx ? 'Respuesta' : 'Una solución posible'), lines: [] };
            sols.push(curS);
            return;
          }
          if (mode === 'st') st.push(l); else if (mode === 'hint') hint.push(l); else curS.lines.push(l);
        });
        sols.forEach(function (x) { x.code = trimBlank(x.lines).join('\n'); });
        les.task = { st: paras(st), hint: paras(hint).join(' '), sols: sols };
      }
    }
    return mods;
  }

  var MODS = parse(document.getElementById('course').textContent);
  var LESSONS = [];
  MODS.forEach(function (m) { m.l.forEach(function (l) { LESSONS.push(l); }); });
  var byId = {};
  LESSONS.forEach(function (l) { byId[l.id] = l; });

  /* ---------- progreso (solo en este navegador) ---------- */
  var KEY = 'java-paso-a-paso-v1';
  var S = { done: {}, quiz: {} };
  try {
    var r = localStorage.getItem(KEY);
    if (r) { var o = JSON.parse(r); S.done = o.done || {}; S.quiz = o.quiz || {}; }
  } catch (e) { /* sin almacenamiento: el curso funciona igual */ }
  function save() { try { localStorage.setItem(KEY, JSON.stringify(S)); } catch (e) { } }

  var main = $('#main'), side = $('#side'), cur = null;

  /* ---------- bloques ---------- */
  function codeFig(code, file, out, text) {
    return '<figure class="code"><figcaption><span>' + esc(file) + '</span><button class="copy" type="button">Copiar</button></figcaption>' +
      '<pre><code>' + (text ? esc(code) : hl(code)) + '</code></pre>' +
      (out != null ? '<div class="out"><span class="ol">Salida</span><pre>' + esc(out) + '</pre></div>' : '') + '</figure>';
  }
  function block(b) {
    switch (b.t) {
      case 'p': return '<p>' + md(b.x) + '</p>';
      case 'h': return '<h3 class="h">' + md(b.x) + '</h3>';
      case 'tip': case 'warn':
        return '<aside class="call ' + b.t + '"><span class="cl">' + (b.t === 'tip' ? 'Consejo' : 'Ojo') + '</span><div>' + b.ps.map(function (p) { return '<p>' + md(p) + '</p>'; }).join('') + '</div></aside>';
      case 'list': return '<ul class="lst">' + b.items.map(function (x) { return '<li>' + md(x) + '</li>'; }).join('') + '</ul>';
      case 'steps': return '<ol class="steps">' + b.items.map(function (x) { return '<li><strong>' + md(x[0]) + '</strong><span>' + md(x[1]) + '</span></li>'; }).join('') + '</ol>';
      case 'table':
        return '<div class="tw"><table><thead><tr>' + b.head.map(function (h) { return '<th>' + md(h) + '</th>'; }).join('') + '</tr></thead><tbody>' +
          b.rows.map(function (r) { return '<tr>' + r.map(function (c) { return '<td>' + md(c) + '</td>'; }).join('') + '</tr>'; }).join('') + '</tbody></table></div>';
      case 'flow': return '<div class="flow">' + b.items.map(function (x) { return '<div class="fs"><b>' + esc(x[0]) + '</b><small>' + esc(x[1] || '') + '</small></div>'; }).join('') + '</div>';
      case 'code': return codeFig(b.code, b.file, b.out, false);
      case 'sh':
        return '<figure class="term"><figcaption><span>Terminal</span></figcaption><pre><code>' + b.lines.map(function (l) {
          if (l.charAt(0) === '>') return '<span class="sl o">' + esc(l.slice(1).replace(/^ /, '')) + '</span>';
          if (l.charAt(0) === '#') return '<span class="sl cm">' + esc(l) + '</span>';
          return '<span class="sl cmd">' + esc(l) + '</span>';
        }).join('') + '</code></pre></figure>';
    }
    return '';
  }

  function quizHTML(l) {
    if (!l.q.length) return '';
    var ans = S.quiz[l.id] || {}, total = l.q.length, answered = 0, correct = 0;
    l.q.forEach(function (q, i) { if (ans[i] !== undefined) { answered++; if (ans[i] === q.a) correct++; } });
    return '<section class="panel" id="quiz" aria-labelledby="qh"><h2 id="qh">Comprueba lo que has entendido</h2>' +
      l.q.map(function (q, qi) {
        var ch = ans[qi], done = ch !== undefined;
        return '<div class="qa"><p class="qt">' + (qi + 1) + '. ' + md(q.q) + '</p>' +
          (q.code ? '<pre class="qcode"><code>' + hl(q.code) + '</code></pre>' : '') +
          '<div class="opts">' + q.o.map(function (o, oi) {
            var cls = 'opt', mk = String.fromCharCode(65 + oi);
            if (done && oi === q.a) { cls += ' good'; mk = '✓'; }
            else if (done && oi === ch) { cls += ' bad'; mk = '✕'; }
            return '<button type="button" class="' + cls + '" data-q="' + qi + '" data-o="' + oi + '"' + (done ? ' disabled' : '') + '><span class="mark">' + mk + '</span><span>' + md(o) + '</span></button>';
          }).join('') + '</div>' +
          (done ? '<p class="why ' + (ch === q.a ? 'ok' : 'ko') + '"><strong>' + (ch === q.a ? 'Correcto.' : 'No exactamente.') + '</strong> ' + md(q.w) + '</p>' : '') + '</div>';
      }).join('') +
      '<div class="qfoot">' + (answered === total
        ? '<span>Resultado: <strong>' + correct + ' de ' + total + '</strong></span><button class="btn ghost" type="button" data-act="retry">Repetir el test</button>'
        : '<span>' + answered + ' de ' + total + ' contestadas</span>') + '</div></section>';
  }

  function taskHTML(l) {
    var t = l.task; if (!t) return '';
    return '<section class="panel" aria-labelledby="th"><h2 id="th">Ahora tú</h2>' +
      t.st.map(function (p) { return '<p>' + md(p) + '</p>'; }).join('') +
      '<p class="tnote">Escríbelo en tu editor y ejecútalo antes de mirar nada. Equivocarte aquí es la mejor forma de aprender.</p>' +
      '<div class="tbtns"><button class="btn ghost" type="button" data-act="hint" aria-expanded="false">Ver pista</button>' +
      '<button class="btn ghost" type="button" data-act="sol" aria-expanded="false">Ver solución</button></div>' +
      '<div class="reveal" id="hint" hidden><div class="call tip"><span class="cl">Pista</span><div><p>' + md(t.hint) + '</p></div></div></div>' +
      '<div class="reveal" id="sol" hidden>' + t.sols.map(function (x) { return codeFig(x.code, x.file, null, x.text); }).join('') + '</div></section>';
  }

  function footHTML(l) {
    var i = LESSONS.indexOf(l), prev = LESSONS[i - 1], next = LESSONS[i + 1], dn = !!S.done[l.id];
    return '<div class="lfoot" id="lfoot"><button class="btn' + (dn ? '' : ' primary') + '" type="button" data-act="done" aria-pressed="' + dn + '">' + (dn ? '✓ Lección completada · deshacer' : 'Marcar como completada') + '</button>' +
      '<div class="pn">' + (prev ? '<a class="btn" href="#' + prev.id + '">← ' + esc(prev.title) + '</a>' : '') +
      (next ? '<a class="btn' + (dn ? ' primary' : '') + '" href="#' + next.id + '">' + esc(next.title) + ' →</a>' : '') + '</div></div>';
  }

  /* ---------- vistas ---------- */
  function showLesson(l) {
    cur = l;
    main.innerHTML = '<article class="lesson"><p class="crumb"><a href="#inicio">Inicio</a> · ' + esc(l.mod.title) + '</p>' +
      '<h1>' + esc(l.title) + '</h1><p class="meta">' + l.min + ' min' + (l.q.length ? ' · ' + l.q.length + ' preguntas' : '') + (l.task ? ' · 1 ejercicio' : '') + '</p>' +
      l.b.map(block).join('') + quizHTML(l) + taskHTML(l) + footHTML(l) + '</article>';
  }

  function nextPending() {
    for (var i = 0; i < LESSONS.length; i++) if (!S.done[LESSONS[i].id]) return LESSONS[i];
    return null;
  }

  function showHome() {
    cur = null;
    var np = nextPending(), n = LESSONS.length, d = LESSONS.filter(function (l) { return S.done[l.id]; }).length;
    var started = d > 0;
    var hero = 'public class Tu {\n    public static void main(String[] args) {\n        System.out.println("Empieza aquí");\n    }\n}';
    main.innerHTML = '<div class="home"><section class="hero"><div>' +
      '<p class="crumb">Curso de Java · Grado superior DAM</p><h1>Java paso a paso</h1>' +
      '<p class="lead">Para quien llega perdido a la asignatura. Cada lección tiene una explicación corta, código que puedes ejecutar tú mismo, un test que se corrige solo y un ejercicio para hacer en tu editor.</p>' +
      '<div class="cta">' + (np ? '<a class="btn primary" href="#' + np.id + '">' + (started ? 'Continuar: ' : 'Empezar: ') + esc(np.title) + '</a>' : '<span class="btn">Has completado todo el curso</span>') +
      '<a class="btn" href="#m6-1">Repaso para el examen</a></div></div>' +
      codeFig(hero, 'Tu.java', 'Empieza aquí', false) + '</section>' +
      '<h2>Cómo sacarle partido</h2><ol class="steps">' +
      '<li><strong>Lee la lección</strong><span>Son de 6 a 20 minutos. No intentes memorizar: busca entender qué hace cada línea.</span></li>' +
      '<li><strong>Escribe el código tú, sin copiar y pegar</strong><span>Los dedos aprenden la sintaxis. Ejecútalo y mira qué sale.</span></li>' +
      '<li><strong>Contesta el test</strong><span>Las explicaciones de cada respuesta, también de las que aciertas, son parte de la lección.</span></li>' +
      '<li><strong>Haz el ejercicio y, después, rómpelo</strong><span>Cambia un valor, quita un punto y coma, y lee el error que sale. Así dejan de asustar.</span></li></ol>' +
      '<h2>Temario</h2><div class="cards">' + MODS.map(function (m) {
        var dd = m.l.filter(function (l) { return S.done[l.id]; }).length;
        var go = m.l.find(function (l) { return !S.done[l.id]; }) || m.l[0];
        return '<a class="card" href="#' + go.id + '"><h3>' + esc(m.title) + '</h3><p>' + esc(m.blurb) + '</p>' +
          '<span class="cm">' + dd + ' de ' + m.l.length + ' lecciones</span><div class="track"><div class="fill" style="width:' + Math.round(dd / m.l.length * 100) + '%"></div></div></a>';
      }).join('') + '</div>' +
      '<p class="reset">Tu progreso se guarda solo en este navegador. <button class="btn ghost" type="button" data-act="reset">Borrar mi progreso</button></p></div>';
  }

  function chrome() {
    var n = LESSONS.length, d = LESSONS.filter(function (l) { return S.done[l.id]; }).length;
    $('#pf').style.width = Math.round(d / n * 100) + '%';
    $('#pt').textContent = d + ' de ' + n + ' lecciones';
    var st = side.scrollTop;
    var cid = cur ? cur.id : '';
    side.innerHTML = '<nav aria-label="Temario"><h2 class="sh">Temario</h2>' + MODS.map(function (m) {
      var dd = m.l.filter(function (l) { return S.done[l.id]; }).length;
      return '<section class="mod"><h3>' + esc(m.title) + '<span class="cnt">' + dd + '/' + m.l.length + '</span></h3><ul>' + m.l.map(function (l) {
        var dn = S.done[l.id];
        return '<li><a class="lnk' + (l.id === cid ? ' cur' : '') + (dn ? ' done' : '') + '" href="#' + l.id + '"' + (l.id === cid ? ' aria-current="page"' : '') + '><span class="dot" aria-hidden="true"></span><span>' + esc(l.title) + (dn ? '<span class="vh"> (completada)</span>' : '') + '</span><span class="mn">' + l.min + ' min</span></a></li>';
      }).join('') + '</ul></section>';
    }).join('') + '</nav>';
    side.scrollTop = st;
  }

  function route() {
    var h = location.hash.slice(1), l = byId[h];
    document.body.classList.remove('navopen');
    $('#navbtn').setAttribute('aria-expanded', 'false');
    if (l) showLesson(l); else showHome();
    chrome();
    window.scrollTo(0, 0);
  }

  /* ---------- interacción ---------- */
  function flash(btn, t) { var o = btn.textContent; btn.textContent = t; setTimeout(function () { btn.textContent = o; }, 1400); }

  document.addEventListener('click', function (e) {
    var t = e.target;
    var nb = t.closest('#navbtn');
    if (nb) { var open = document.body.classList.toggle('navopen'); nb.setAttribute('aria-expanded', String(open)); return; }
    var cp = t.closest('.copy');
    if (cp) {
      var text = cp.closest('.code').querySelector('pre code').textContent;
      if (navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard.writeText(text).then(function () { flash(cp, 'Copiado'); }, function () { selectCode(cp); flash(cp, 'Selecciona y copia'); });
      } else { selectCode(cp); flash(cp, 'Selecciona y copia'); }
      return;
    }
    var o = t.closest('.opt');
    if (o && !o.disabled && cur) {
      var q = +o.dataset.q, oi = +o.dataset.o;
      (S.quiz[cur.id] = S.quiz[cur.id] || {})[q] = oi;
      save();
      $('#quiz').outerHTML = quizHTML(cur);
      return;
    }
    var a = t.closest('[data-act]');
    if (!a) return;
    var act = a.dataset.act;
    if (act === 'retry' && cur) { delete S.quiz[cur.id]; save(); $('#quiz').outerHTML = quizHTML(cur); }
    else if (act === 'hint' || act === 'sol') {
      var el = $('#' + act), show = el.hidden;
      el.hidden = !show;
      a.setAttribute('aria-expanded', String(show));
      a.textContent = (show ? 'Ocultar ' : 'Ver ') + (act === 'hint' ? 'pista' : 'solución');
    }
    else if (act === 'done' && cur) {
      if (S.done[cur.id]) delete S.done[cur.id]; else S.done[cur.id] = true;
      save();
      $('#lfoot').outerHTML = footHTML(cur);
      chrome();
    }
    else if (act === 'reset') {
      if (!a.dataset.armed) { a.dataset.armed = '1'; a.textContent = '¿Seguro? Pulsa otra vez'; return; }
      S = { done: {}, quiz: {} }; save(); route();
    }
  });
  function selectCode(btn) {
    var c = btn.closest('.code').querySelector('pre code'), rg = document.createRange();
    rg.selectNodeContents(c);
    var sel = window.getSelection(); sel.removeAllRanges(); sel.addRange(rg);
  }


  /* ---------- chat con Claude (capacidad sample) ---------- */
  var chatEl = $('#chat'), fab = $('#chatfab'), msgsEl = $('#msgs'), cin = $('#cin'), sendBtn = $('#csend'), stopBtn = $('#cstop'), noteEl = $('#cnote');
  var sample = null, turns = [], ctl = null, busy = false, dead = false, clearArmed = false;
  var CKEY = 'java-chat-v1';
  try {
    var craw = localStorage.getItem(CKEY);
    if (craw) { var carr = JSON.parse(craw); if (Array.isArray(carr)) turns = carr.filter(function (t) { return t && (t.role === 'user' || t.role === 'assistant') && typeof t.content === 'string' && t.content; }).slice(-20); }
  } catch (e) { }
  function saveChat() { try { localStorage.setItem(CKEY, JSON.stringify(turns.slice(-20))); } catch (e) { } }

  function chatText(t) {
    return t.split(/\n{2,}/).map(function (par) {
      var lines = par.split('\n').filter(function (l) { return l.trim(); });
      if (!lines.length) return '';
      if (lines.every(function (l) { return /^\s*[-*] /.test(l); })) return '<ul>' + lines.map(function (l) { return '<li>' + md(l.replace(/^\s*[-*] /, '')) + '</li>'; }).join('') + '</ul>';
      if (lines.every(function (l) { return /^\s*\d+[.)] /.test(l); })) return '<ol>' + lines.map(function (l) { return '<li>' + md(l.replace(/^\s*\d+[.)] /, '')) + '</li>'; }).join('') + '</ol>';
      return '<p>' + lines.map(function (l) { var h = l.match(/^#{1,4}\s+(.*)$/); return h ? '<strong>' + md(h[1]) + '</strong>' : md(l); }).join('<br>') + '</p>';
    }).join('');
  }
  function chatMD(src) {
    var out = [], re = /```([\w+-]*)[^\S\n]*\n?([\s\S]*?)(```|$)/g, last = 0, m;
    while ((m = re.exec(src))) {
      if (m.index > last) out.push(chatText(src.slice(last, m.index)));
      var code = m[2].replace(/\n$/, '');
      out.push('<pre><code>' + (m[1].toLowerCase() === 'java' ? hl(code) : esc(code)) + '</code></pre>');
      last = re.lastIndex;
      if (m[3] === '') break;
    }
    if (last < src.length) out.push(chatText(src.slice(last)));
    return out.join('');
  }
  function bubble(t) { return '<div class="ch ' + (t.role === 'user' ? 'me' : 'ai') + '">' + chatMD(t.content) + '</div>'; }
  function emptyHTML() {
    return '<div class="chempty"><p><strong>Hola.</strong> Pega aquí el código tal y como lo has escrito en Eclipse, o cuéntame qué no entiendes. Te explico qué falla y por qué, con palabras sencillas, y no hace falta que sepas nada de Java.</p>' +
      '<p>Un truco: cuanto más me cuentes (qué pedía el ejercicio y qué esperabas que pasara), mejor te puedo ayudar.</p>' +
      '<div class="chips"><button type="button" data-chip="revisar">Revisar mi código</button><button type="button" data-chip="error">Me sale un error</button>' +
      '<button type="button" data-chip="leccion">Explícame esta lección más fácil</button><button type="button" data-chip="examen">Hazme preguntas de examen</button></div></div>';
  }
  function stick() { msgsEl.scrollTop = msgsEl.scrollHeight; }
  function renderMsgs() { msgsEl.innerHTML = turns.length ? turns.map(bubble).join('') : emptyHTML(); stick(); }
  function note(t, err) { noteEl.textContent = t; noteEl.className = err ? 'err' : ''; }
  function setBusy(b) { busy = b; sendBtn.disabled = b || dead; stopBtn.hidden = !b; msgsEl.setAttribute('aria-busy', String(b)); }
  function rules() {
    return [
      'Eres el profe particular de Java de un alumno de Grado Superior DAM que parte de CERO y tiene examen de Java el viernes 27 de noviembre de 2026. Te escribe desde un curso web llamado "Java Paso a Paso", donde te pega su código o sus dudas.',
      'Reglas:',
      '- Responde siempre en español, con tono cercano, paciente y sin tecnicismos innecesarios. La primera vez que uses una palabra técnica, explícala en una frase con una analogía sencilla.',
      '- Si pega código: 1) di en una frase si hace lo que pretende; 2) señala cada error con su línea y explica POR QUÉ falla, no solo cómo arreglarlo; 3) muestra el código corregido en un bloque ```java con los cambios mínimos, marcados con un comentario // CAMBIO:; 4) si ayuda, haz una traza corta con valores concretos.',
      '- No puedes ejecutar código. Razona con cuidado, simula a mano los casos y, si no estás seguro de algo, dilo en vez de afirmarlo.',
      '- Si pega un mensaje de error del compilador, tradúcelo a palabras sencillas y di en qué línea mirar.',
      '- Respuestas cortas, lo que cabe en una pantalla. Si hay muchos fallos, empieza por los 3 más importantes. Termina con UNA pregunta o mini-ejercicio para comprobar que lo ha entendido.',
      '- Si es un ejercicio que puede caer en el examen, da primero una pista y deja que lo intente; da la solución completa solo si la pide o ya lo ha intentado.',
      '- Su examen (según el examen de entrenamiento de su profe): teoría (sobrecarga y sobrescritura, static, recolector de basura, paso por valor), bucles con Random y métodos, bucles anidados con mínimos, máximos y Scanner, y una clase con enum, fecha y método static. Usa Java 21 y los nombres de variables que use él.',
      '- Formato: Markdown mínimo, con bloques ```java para el código, **negrita**, `código` en línea y listas con "- ". Sin tablas.',
      '- Si te pide ayuda para EMPEZAR un ejercicio, o dice que no sabe cómo hacerlo, NO des código. Guíale con el método de 5 pasos del curso: pregúntale qué datos entran, qué debe salir, qué se repite y qué se decide; ayúdale a rellenar una tabla de variables (dónde se inicializa, se modifica y se muestra cada una) y a escribir el esqueleto en español. Solo después pasáis a Java, línea a línea. Haz UNA pregunta por turno.',
      '- Si la pregunta no tiene que ver con Java ni con el estudio, redirígela con amabilidad.',
      cur ? 'Lección que está viendo ahora: "' + cur.title + '" (módulo "' + cur.mod.title + '").' : 'Está en la pantalla de inicio del curso.'
    ].join('\n');
  }
  function copyFor(code) {
    switch (code) {
      case 'not_granted': return 'No has permitido que esta página use Claude. Puedes activarlo en el menú de permisos del artefacto.';
      case 'sampling_disabled': case 'not_declared': case 'capability_disabled': case 'capability_removed': return 'El chat no está disponible en tu cuenta ahora mismo.';
      case 'rate_limited': return 'Demasiadas preguntas seguidas o has llegado a tu límite de uso. Espera un poco y vuelve a intentarlo.';
      case 'session_expired': return 'Tu sesión ha caducado. Vuelve a iniciar sesión.';
      case 'prompt_too_large': return 'El mensaje es demasiado largo. Pega solo el trozo con el problema.';
      case 'refused': return 'No he podido responder a eso. Prueba a explicarlo de otra forma.';
      default: return 'No he podido contestar ahora mismo. Pulsa Enviar para probar otra vez.';
    }
  }
  function send(txt) {
    var text = (txt != null ? txt : cin.value).trim();
    if (!text || busy || dead || !sample) return;
    if (txt == null) cin.value = '';
    note('Ctrl + Enter para enviar');
    turns.push({ role: 'user', content: text });
    saveChat();
    renderMsgs();
    var ai = document.createElement('div');
    ai.className = 'ch ai pending';
    ai.textContent = 'Pensando…';
    msgsEl.appendChild(ai);
    stick();
    setBusy(true);
    ctl = new AbortController();
    var input = [{ role: 'user', content: rules() }].concat(turns.slice(-10).map(function (t) { return { role: t.role, content: t.content.slice(0, 8000) }; }));
    sample(input, {
      cache: false, signal: ctl.signal,
      onText: function (u) { ai.className = 'ch ai'; ai.innerHTML = chatMD(u.text); stick(); }
    }).then(function (r) {
      turns.push({ role: 'assistant', content: r.text });
      saveChat();
      if (r.truncated) note('La respuesta se cortó. Pídeme que continúe o hazme una pregunta más concreta.');
    }, function (e) {
      var code = e && e.code;
      if (e && e.text) { turns.push({ role: 'assistant', content: e.text + '\n\n(respuesta interrumpida)' }); saveChat(); }
      if (code !== 'cancelled') note(copyFor(code), true);
      if (code === 'not_granted' || code === 'sampling_disabled' || code === 'not_declared' || code === 'capability_disabled' || code === 'capability_removed') { dead = true; cin.disabled = true; }
    }).then(function () {
      ctl = null; setBusy(false); renderMsgs();
      if (!dead) cin.focus();
    });
  }
  function openChat() {
    chatEl.hidden = false; fab.hidden = true; fab.setAttribute('aria-expanded', 'true');
    document.body.classList.add('chatopen');
    renderMsgs();
    cin.focus();
  }
  function closeChat() {
    chatEl.hidden = true; fab.hidden = !sample; fab.setAttribute('aria-expanded', 'false');
    document.body.classList.remove('chatopen');
    fab.focus();
  }
  fab.addEventListener('click', openChat);
  $('#cclose').addEventListener('click', closeChat);
  $('#cform').addEventListener('submit', function (e) { e.preventDefault(); send(); });
  stopBtn.addEventListener('click', function () { if (ctl) ctl.abort(); });
  cin.addEventListener('keydown', function (e) { if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) { e.preventDefault(); send(); } });
  document.addEventListener('keydown', function (e) { if (e.key === 'Escape' && !chatEl.hidden) closeChat(); });
  $('#cclear').addEventListener('click', function (e) {
    var b = e.currentTarget;
    if (busy && ctl) ctl.abort();
    if (!clearArmed) { clearArmed = true; b.textContent = '¿Seguro?'; setTimeout(function () { clearArmed = false; b.textContent = 'Borrar chat'; }, 3000); return; }
    clearArmed = false; b.textContent = 'Borrar chat';
    turns = []; saveChat(); renderMsgs(); note('Ctrl + Enter para enviar');
  });
  msgsEl.addEventListener('click', function (e) {
    var c = e.target.closest('[data-chip]');
    if (!c) return;
    var k = c.dataset.chip, tl = cur ? '"' + cur.title + '"' : 'esta parte del curso';
    if (k === 'revisar' || k === 'error') {
      var tpl = k === 'revisar'
        ? 'Quiero que revises mi código.\n\nEjercicio (qué pide): \n\nMi código:\n```java\n\n```\n\nQué esperaba que hiciera / qué me pasa: '
        : 'Me sale este error:\n```\n\n```\n\nMi código:\n```java\n\n```\n';
      cin.value = tpl; cin.focus();
      var pos = k === 'revisar' ? tpl.indexOf('Ejercicio (qué pide): ') + 'Ejercicio (qué pide): '.length : tpl.indexOf('```\n') + 4;
      cin.setSelectionRange(pos, pos);
    } else if (k === 'leccion') send('Explícame ' + tl + ' otra vez, más fácil y con una analogía. Parto de cero, no sé nada de Java.');
    else if (k === 'examen') send('Hazme preguntas de examen sobre ' + tl + ', una a una. Espera mi respuesta y corrígeme.');
  });
  /* el chat solo aparece si esta vista puede usar Claude */
  if (window.claude && typeof window.claude.use === 'function') {
    window.claude.use('sample').then(function (s) { if (s) { sample = s; if (chatEl.hidden) fab.hidden = false; } }, function () { });
  }

  window.addEventListener('hashchange', route);
  route();
})();
