(function () {
  'use strict';
  var h = C.h, KEY = 'ticketly.v1';
  var state = C.load(KEY, function () { return { tickets: Core.seed(Date.now()), agents: ['Karim', 'Salma', 'Yara'] }; });
  var ui = { view: 'board', filter: { q: '', assignee: 'all', priority: 'all' }, dragId: null };
  var viewEl = document.getElementById('view'), dlg = document.getElementById('dlg');
  var LABEL = { open: 'Open', progress: 'In progress', waiting: 'Waiting', resolved: 'Resolved' };
  function persist() { if (!C.save(KEY, state)) C.toast('Could not save (storage full or blocked).', 'bad'); }
  function find(id) { return state.tickets.filter(function (t) { return t.id === id; })[0]; }
  function ago(ms) { var m = Math.round(ms / 60000); if (Math.abs(m) < 60) return Math.abs(m) + 'm'; var hh = Math.round(Math.abs(m) / 60); return hh < 48 ? hh + 'h' : Math.round(hh / 24) + 'd'; }
  function slaText(t) {
    var s = Core.slaState(t, Date.now());
    var txt = { ok: 'SLA ' + ago(t.slaDue - Date.now()) + ' left', soon: 'SLA ' + ago(t.slaDue - Date.now()) + ' left', breached: 'Breached ' + ago(Date.now() - t.slaDue) + ' ago', met: 'SLA met', missed: 'SLA missed' }[s];
    return h('span', { class: 'sla ' + s, text: txt });
  }
  function renderNav() {
    var nav = C.clear(document.getElementById('nav'));
    [['board', 'Board'], ['insights', 'Insights'], ['team', 'Team'], ['data', 'Data']].forEach(function (v) {
      nav.appendChild(h('button', { text: v[1], 'aria-current': ui.view === v[0] ? 'page' : null, onclick: function () { ui.view = v[0]; render(); } }));
    });
  }
  function card(t) {
    var c = h('div', { class: 'card', draggable: true, dataset: { id: t.id } },
      h('div', { class: 'id', text: t.id }),
      h('button', { class: 't', text: t.title, onclick: function () { openTicket(t.id); } }),
      h('div', { class: 'meta' }, h('span', { class: 'pill ' + t.priority, text: t.priority }), t.assignee ? h('span', { text: '@' + t.assignee }) : h('span', { text: 'unassigned' }), slaText(t), t.tags.map(function (g) { return h('span', { class: 'pill', text: '#' + g }); })),
      h('select', { class: 'mv', 'aria-label': 'Move ' + t.id, onchange: function (e) { move(t.id, e.target.value); } },
        Core.STATUSES.map(function (s) { return h('option', { value: s, text: 'Move: ' + LABEL[s], selected: s === t.status }); })));
    c.addEventListener('dragstart', function (e) { ui.dragId = t.id; c.classList.add('dragging'); e.dataTransfer.setData('text/plain', t.id); e.dataTransfer.effectAllowed = 'move'; });
    c.addEventListener('dragend', function () { c.classList.remove('dragging'); });
    return c;
  }
  function move(id, status) { Core.moveTicket(find(id), status, Date.now(), 'You'); persist(); render(); C.toast(id + ' moved to ' + LABEL[status]); }
  function renderBoard() {
    var f = ui.filter;
    var bar = h('div', { class: 'bar' },
      h('input', { type: 'search', placeholder: 'Search title, requester, tag', 'aria-label': 'Search tickets', value: f.q, oninput: function (e) { f.q = e.target.value; renderCols(); } }),
      h('select', { 'aria-label': 'Filter by assignee', onchange: function (e) { f.assignee = e.target.value; renderCols(); } }, [['all', 'All assignees'], ['none', 'Unassigned']].concat(state.agents.map(function (a) { return [a, a]; })).map(function (o) { return h('option', { value: o[0], text: o[1], selected: f.assignee === o[0] }); })),
      h('select', { 'aria-label': 'Filter by priority', onchange: function (e) { f.priority = e.target.value; renderCols(); } }, [['all', 'All priorities']].concat(Core.PRIORITIES.map(function (p) { return [p, p]; })).map(function (o) { return h('option', { value: o[0], text: o[1], selected: f.priority === o[0] }); })));
    var board = h('div', { class: 'board', id: 'board' });
    viewEl.appendChild(bar); viewEl.appendChild(board);
    function renderCols() {
      C.clear(board);
      var list = Core.filterTickets(state.tickets, f);
      Core.STATUSES.forEach(function (s) {
        var items = list.filter(function (t) { return t.status === s; }).sort(function (a, b) { return a.slaDue - b.slaDue; });
        var col = h('section', { class: 'col', dataset: { status: s }, 'aria-label': LABEL[s] }, h('h3', {}, h('span', { text: LABEL[s] }), h('span', { text: String(items.length) })), items.length ? items.map(card) : h('div', { class: 'empty', text: 'Nothing here' }));
        col.addEventListener('dragover', function (e) { e.preventDefault(); col.classList.add('over'); });
        col.addEventListener('dragleave', function () { col.classList.remove('over'); });
        col.addEventListener('drop', function (e) { e.preventDefault(); col.classList.remove('over'); var id = e.dataTransfer.getData('text/plain') || ui.dragId; if (id && find(id)) move(id, s); });
        board.appendChild(col);
      });
    }
    renderCols();
  }
  function renderInsights() {
    var s = Core.stats(state.tickets, Date.now());
    function bars(obj, keys) { var max = Math.max.apply(null, keys.map(function (k) { return obj[k]; }).concat([1])); return h('div', { class: 'bars' }, keys.map(function (k) { return h('div', { class: 'bar-row' }, h('span', { text: LABEL[k] || k }), h('div', { class: 'track' }, h('div', { class: 'fill', style: 'width:' + (obj[k] / max * 100) + '%' })), h('b', { text: String(obj[k]) })); })); }
    viewEl.appendChild(h('div', { class: 'grid' },
      h('div', { class: 'panel' }, h('h2', { text: 'Total tickets' }), h('div', { class: 'kpi', text: String(s.total) })),
      h('div', { class: 'panel' }, h('h2', { text: 'SLA breached now' }), h('div', { class: 'kpi', style: s.breached ? 'color:var(--red)' : '', text: String(s.breached) })),
      h('div', { class: 'panel' }, h('h2', { text: 'SLA compliance (resolved)' }), h('div', { class: 'kpi', text: s.slaCompliance + '%' })),
      h('div', { class: 'panel' }, h('h2', { text: 'Avg resolution time' }), h('div', { class: 'kpi', text: s.avgResolveHours + ' h' }))));
    viewEl.appendChild(h('div', { class: 'grid' }, h('div', { class: 'panel' }, h('h2', { text: 'By status' }), bars(s.byStatus, Core.STATUSES)), h('div', { class: 'panel' }, h('h2', { text: 'By priority' }), bars(s.byPriority, Core.PRIORITIES.slice().reverse()))));
    var load = {}; state.tickets.forEach(function (t) { if (t.status !== 'resolved') { var k = t.assignee || 'Unassigned'; load[k] = (load[k] || 0) + 1; } });
    var keys = Object.keys(load); viewEl.appendChild(h('div', { class: 'panel' }, h('h2', { text: 'Open workload per agent' }), keys.length ? bars(load, keys) : h('div', { class: 'empty', text: 'No open tickets' })));
  }
  function renderTeam() {
    var inp = h('input', { placeholder: 'Agent name', 'aria-label': 'New agent name', maxlength: 24 }), err = h('div', { class: 'err' });
    viewEl.appendChild(h('div', { class: 'panel' }, h('h2', { text: 'Agents' }),
      h('table', {}, h('tbody', {}, state.agents.map(function (a, i) {
        var open = state.tickets.filter(function (t) { return t.assignee === a && t.status !== 'resolved'; }).length;
        return h('tr', {}, h('td', { text: a }), h('td', { text: open + ' open' }), h('td', {}, h('button', { class: 'btn sm danger', text: 'Remove', onclick: function () {
          if (open) { C.toast('Reassign ' + open + ' open ticket(s) first.', 'bad'); return; }
          state.agents.splice(i, 1); persist(); render(); } })));
      }))),
      h('div', { class: 'bar', style: 'margin-top:12px' }, inp, h('button', { class: 'btn primary', text: 'Add agent', onclick: function () {
        var v = inp.value.trim();
        if (v.length < 2) { err.textContent = 'Name needs at least 2 characters.'; return; }
        if (state.agents.some(function (a) { return a.toLowerCase() === v.toLowerCase(); })) { err.textContent = 'That agent already exists.'; return; }
        state.agents.push(v); persist(); render(); } })), err));
  }
  function renderData() {
    var file = h('input', { type: 'file', accept: '.json,application/json', 'aria-label': 'Restore backup file', onchange: function (e) {
      var f = e.target.files[0]; if (!f) return; var r = new FileReader();
      r.onload = function () { try { state = Core.importBackup(String(r.result)); persist(); render(); C.toast('Backup restored'); } catch (x) { C.toast(x.message, 'bad'); } };
      r.readAsText(f); } });
    viewEl.appendChild(h('div', { class: 'panel' }, h('h2', { text: 'Export and backup' }),
      h('div', { class: 'bar' },
        h('button', { class: 'btn', id: 'csvBtn', text: 'Export CSV', onclick: function () { C.download('tickets.csv', C.toCSV(Core.toRows(state.tickets)), 'text/csv'); } }),
        h('button', { class: 'btn', text: 'Download JSON backup', onclick: function () { C.download('ticketly-backup.json', JSON.stringify(state, null, 2), 'application/json'); } }),
        h('button', { class: 'btn', text: 'Print board', onclick: function () { window.print(); } })),
      h('label', { text: 'Restore from JSON backup' }), file,
      h('div', { class: 'bar', style: 'margin-top:16px' }, h('button', { class: 'btn danger', text: 'Reset demo data', onclick: function () { if (confirm('Replace all data with the demo set?')) { state = { tickets: Core.seed(Date.now()), agents: ['Karim', 'Salma', 'Yara'] }; persist(); render(); } } }))));
  }
  function field(label, node, err) { return h('div', { class: 'field' }, h('label', { text: label }), node, h('div', { class: 'err', text: err || '' })); }
  function openTicket(id) {
    var t = id ? find(id) : null, isNew = !t;
    var d = isNew ? { title: '', requester: '', priority: 'normal', status: 'open', assignee: '', tags: [], description: '' } : t;
    var form = h('form', { novalidate: true });
    var fTitle = h('input', { name: 'title', value: d.title, maxlength: 140 }), fReq = h('input', { name: 'requester', type: 'email', value: d.requester }),
      fPri = h('select', { name: 'priority' }, Core.PRIORITIES.map(function (p) { return h('option', { value: p, text: p, selected: p === d.priority }); })),
      fSt = h('select', { name: 'status' }, Core.STATUSES.map(function (p) { return h('option', { value: p, text: LABEL[p], selected: p === d.status }); })),
      fAss = h('select', { name: 'assignee' }, [''].concat(state.agents).map(function (a) { return h('option', { value: a, text: a || 'Unassigned', selected: a === d.assignee }); })),
      fTags = h('input', { name: 'tags', value: d.tags.join(', '), placeholder: 'auth, mobile' }), fDesc = h('textarea', { name: 'description' });
    fDesc.value = d.description || '';
    var errs = {};
    function showErr(e) { form.querySelectorAll('.err').forEach(function (n) { n.textContent = ''; }); Object.keys(e).forEach(function (k) { var inp = form.querySelector('[name=' + k + ']'); if (inp) inp.closest('.field').querySelector('.err').textContent = e[k]; }); }
    form.appendChild(h('div', { class: 'dlg' }, h('h2', { text: isNew ? 'New ticket' : d.id }),
      field('Title', fTitle), field('Requester email', fReq),
      h('div', { class: 'row2' }, field('Priority', fPri), field('Status', fSt)),
      h('div', { class: 'row2' }, field('Assignee', fAss), field('Tags (comma separated)', fTags)),
      field('Description', fDesc)));
    var actions = h('div', { class: 'actions' });
    if (!isNew) actions.appendChild(h('button', { type: 'button', class: 'btn danger', text: 'Delete', onclick: function () { if (confirm('Delete ' + d.id + '?')) { state.tickets = state.tickets.filter(function (x) { return x.id !== d.id; }); persist(); dlg.close(); render(); C.toast('Deleted ' + d.id); } } }));
    actions.appendChild(h('button', { type: 'button', class: 'btn', text: 'Cancel', onclick: function () { dlg.close(); } }));
    actions.appendChild(h('button', { type: 'submit', class: 'btn primary', text: isNew ? 'Create ticket' : 'Save' }));
    form.firstChild.appendChild(actions);
    if (!isNew) {
      var cmBox = h('div', {}), cin = h('textarea', { 'aria-label': 'New comment', placeholder: 'Write a comment', maxlength: 1000 });
      var drawCm = function () { C.clear(cmBox); (t.comments || []).forEach(function (c) { cmBox.appendChild(h('div', { class: 'cm' }, h('b', { text: c.by + ' · ' + new Date(c.at).toLocaleString() }), h('div', { text: c.text }))); }); };
      drawCm();
      form.firstChild.appendChild(h('h2', { style: 'margin-top:20px', text: 'Comments' }));
      form.firstChild.appendChild(cmBox); form.firstChild.appendChild(cin);
      form.firstChild.appendChild(h('div', { class: 'actions' }, h('button', { type: 'button', class: 'btn', text: 'Add comment', onclick: function () {
        var v = cin.value.trim(); if (!v) return; t.comments.push({ by: 'You', at: Date.now(), text: v }); persist(); cin.value = ''; drawCm(); } })));
      form.firstChild.appendChild(h('h2', { style: 'margin-top:20px', text: 'Activity' }));
      (t.history || []).slice().reverse().forEach(function (x) { form.firstChild.appendChild(h('div', { class: 'log', text: new Date(x.at).toLocaleString() + ' · ' + x.text })); });
    }
    form.addEventListener('submit', function (e) {
      e.preventDefault();
      var v = { title: fTitle.value, requester: fReq.value, priority: fPri.value, status: fSt.value, description: fDesc.value };
      var res = Core.validateTicket(v); errs = res.errors; showErr(errs);
      if (!res.ok) return;
      var tags = Core.parseTags(fTags.value);
      if (isNew) {
        var now = Date.now(); var nt = { id: Core.nextId(state.tickets), title: v.title.trim(), requester: v.requester.trim(), priority: v.priority, status: v.status, assignee: fAss.value, tags: tags, description: v.description, createdAt: now, slaDue: Core.slaDue(now, v.priority), resolvedAt: v.status === 'resolved' ? now : null, comments: [], history: [{ at: now, text: 'Ticket created' }] };
        state.tickets.push(nt); C.toast(nt.id + ' created');
      } else {
        t.title = v.title.trim(); t.requester = v.requester.trim(); t.description = v.description; t.assignee = fAss.value; t.tags = tags;
        if (t.priority !== v.priority) Core.changePriority(t, v.priority);
        Core.moveTicket(t, v.status, Date.now(), 'You'); C.toast('Saved');
      }
      persist(); dlg.close(); render();
    });
    C.clear(dlg).appendChild(form); dlg.showModal(); fTitle.focus();
  }
  function render() { renderNav(); C.clear(viewEl); ({ board: renderBoard, insights: renderInsights, team: renderTeam, data: renderData })[ui.view](); }
  document.getElementById('newBtn').addEventListener('click', function () { openTicket(null); });
  dlg.addEventListener('click', function (e) { if (e.target === dlg) dlg.close(); });
  render();
  setInterval(function () { if (ui.view === 'board' && !dlg.open && document.activeElement.tagName !== 'INPUT') { /* refresh SLA timers */ var q = document.querySelector('#view input[type=search]'); render(); if (q) {} } }, 60000);
})();
