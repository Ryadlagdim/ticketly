/* Ticketly core: pure logic (no DOM). */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.Core = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';
  var STATUSES = ['open', 'progress', 'waiting', 'resolved'];
  var PRIORITIES = ['low', 'normal', 'high', 'urgent'];
  var SLA_HOURS = { urgent: 4, high: 8, normal: 24, low: 72 };

  function validateTicket(t) {
    var errors = {};
    var title = String(t.title || '').trim();
    if (title.length < 4) errors.title = 'Title needs at least 4 characters.';
    if (title.length > 120) errors.title = 'Title is limited to 120 characters.';
    if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(String(t.requester || '').trim())) errors.requester = 'Enter a valid requester email.';
    if (PRIORITIES.indexOf(t.priority) < 0) errors.priority = 'Pick a priority.';
    if (STATUSES.indexOf(t.status) < 0) errors.status = 'Pick a status.';
    if (String(t.description || '').length > 2000) errors.description = 'Description is limited to 2000 characters.';
    return { ok: Object.keys(errors).length === 0, errors: errors };
  }
  function parseTags(s) {
    var seen = {}, out = [];
    String(s || '').split(',').forEach(function (x) {
      x = x.trim().toLowerCase().replace(/[^a-z0-9-]/g, '');
      if (x && !seen[x] && out.length < 6) { seen[x] = 1; out.push(x); }
    });
    return out;
  }
  function slaDue(createdMs, priority) { return createdMs + SLA_HOURS[priority] * 3600000; }
  /* state: 'ok' | 'soon' (<25% of window left) | 'breached' | 'met' | 'missed' (resolved late) */
  function slaState(t, nowMs) {
    var due = t.slaDue;
    if (t.status === 'resolved') return (t.resolvedAt || nowMs) <= due ? 'met' : 'missed';
    if (nowMs > due) return 'breached';
    var total = due - t.createdAt;
    return (due - nowMs) < total * 0.25 ? 'soon' : 'ok';
  }
  function changePriority(t, priority) {
    t.priority = priority;
    t.slaDue = slaDue(t.createdAt, priority);
    return t;
  }
  function moveTicket(t, status, nowMs, actor) {
    if (STATUSES.indexOf(status) < 0) throw new Error('Unknown status');
    if (t.status === status) return t;
    var from = t.status;
    t.status = status;
    t.resolvedAt = status === 'resolved' ? nowMs : null;
    t.history = (t.history || []).concat([{ at: nowMs, text: (actor || 'Someone') + ' moved this from ' + from + ' to ' + status }]);
    return t;
  }
  function filterTickets(list, f) {
    f = f || {};
    var q = String(f.q || '').toLowerCase();
    return list.filter(function (t) {
      if (f.assignee && f.assignee !== 'all' && (f.assignee === 'none' ? t.assignee : t.assignee !== f.assignee)) return false;
      if (f.priority && f.priority !== 'all' && t.priority !== f.priority) return false;
      if (q && (t.title + ' ' + t.requester + ' ' + t.tags.join(' ') + ' ' + t.description).toLowerCase().indexOf(q) < 0) return false;
      return true;
    });
  }
  function stats(list, nowMs) {
    var s = { total: list.length, byStatus: {}, byPriority: {}, breached: 0, avgResolveHours: 0, slaCompliance: 100 };
    STATUSES.forEach(function (x) { s.byStatus[x] = 0; });
    PRIORITIES.forEach(function (x) { s.byPriority[x] = 0; });
    var sum = 0, n = 0, met = 0, done = 0;
    list.forEach(function (t) {
      s.byStatus[t.status]++; s.byPriority[t.priority]++;
      var st = slaState(t, nowMs);
      if (st === 'breached') s.breached++;
      if (t.status === 'resolved') { sum += (t.resolvedAt - t.createdAt); n++; done++; if (st === 'met') met++; }
    });
    s.avgResolveHours = n ? Math.round((sum / n / 3600000) * 10) / 10 : 0;
    s.slaCompliance = done ? Math.round((met / done) * 100) : 100;
    return s;
  }
  function seed(nowMs) {
    var H = 3600000, mk = function (i, title, who, pr, st, ass, tags, ageH, desc) {
      var c = nowMs - ageH * H, t = { id: 'T-' + (1000 + i), title: title, requester: who, priority: pr, status: st, assignee: ass, tags: tags, description: desc, createdAt: c, slaDue: slaDue(c, pr), resolvedAt: null, comments: [], history: [{ at: c, text: 'Ticket created' }] };
      if (st === 'resolved') t.resolvedAt = c + Math.min(SLA_HOURS[pr] * H * 0.7, ageH * H * 0.8);
      return t;
    };
    return [
      mk(1, 'Cannot reset password from mobile app', 'amina@northwind.example', 'high', 'open', 'Karim', ['auth', 'mobile'], 5, 'Reset email never arrives on iOS.'),
      mk(2, 'Invoice PDF shows wrong VAT rate', 'omar@contoso.example', 'normal', 'progress', 'Salma', ['billing'], 20, 'VAT shows 20% instead of 10%.'),
      mk(3, 'Dashboard is down for EU customers', 'lea@fabrikam.example', 'urgent', 'progress', 'Karim', ['outage', 'eu'], 3, 'Timeouts since 08:00.'),
      mk(4, 'Request: export tickets to CSV', 'youssef@tailspin.example', 'low', 'waiting', 'Salma', ['feature'], 60, 'Waiting for customer to confirm columns.'),
      mk(5, 'Two-factor code arrives late', 'sara@litware.example', 'normal', 'open', '', ['auth'], 30, 'Delays of up to 2 minutes.'),
      mk(6, 'Typo on pricing page', 'nora@wingtip.example', 'low', 'resolved', 'Salma', ['web'], 40, 'Fixed and deployed.'),
      mk(7, 'Webhook retries flood our server', 'hamza@adatum.example', 'high', 'resolved', 'Karim', ['api'], 30, 'Backoff added.')
    ];
  }
  function toRows(list) {
    return [['id', 'title', 'requester', 'priority', 'status', 'assignee', 'tags', 'created', 'sla_due']].concat(list.map(function (t) {
      return [t.id, t.title, t.requester, t.priority, t.status, t.assignee, t.tags.join('|'), new Date(t.createdAt).toISOString(), new Date(t.slaDue).toISOString()];
    }));
  }
  function nextId(list) {
    var m = 1000; list.forEach(function (t) { var n = parseInt(String(t.id).replace('T-', ''), 10); if (n > m) m = n; });
    return 'T-' + (m + 1);
  }
  function importBackup(json) {
    var d; try { d = JSON.parse(json); } catch (e) { throw new Error('File is not valid JSON.'); }
    if (!d || !Array.isArray(d.tickets) || !Array.isArray(d.agents)) throw new Error('Backup must contain tickets and agents.');
    d.tickets.forEach(function (t, i) {
      var v = validateTicket(t);
      if (!v.ok || typeof t.id !== 'string' || typeof t.createdAt !== 'number' || typeof t.slaDue !== 'number') throw new Error('Ticket ' + (i + 1) + ' is invalid.');
      t.tags = Array.isArray(t.tags) ? t.tags.map(String) : [];
      t.comments = Array.isArray(t.comments) ? t.comments : [];
      t.history = Array.isArray(t.history) ? t.history : [];
    });
    return { tickets: d.tickets, agents: d.agents.map(String) };
  }
  return { STATUSES: STATUSES, PRIORITIES: PRIORITIES, SLA_HOURS: SLA_HOURS, validateTicket: validateTicket, parseTags: parseTags, slaDue: slaDue, slaState: slaState, changePriority: changePriority, moveTicket: moveTicket, filterTickets: filterTickets, stats: stats, seed: seed, toRows: toRows, nextId: nextId, importBackup: importBackup };
});
