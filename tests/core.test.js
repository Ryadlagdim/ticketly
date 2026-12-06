const test = require('node:test'); const assert = require('node:assert');
const Core = require('../js/core.js'); const C = require('../js/common.js');
const NOW = Date.UTC(2026, 11, 6, 12);
const base = () => ({ title: 'Printer is on fire', requester: 'a@b.co', priority: 'normal', status: 'open', description: '' });
test('validation accepts a good ticket', () => assert.ok(Core.validateTicket(base()).ok));
test('validation rejects short title, bad email, bad priority', () => {
  const r = Core.validateTicket({ title: 'abc', requester: 'nope', priority: 'x', status: 'open' });
  assert.deepStrictEqual(Object.keys(r.errors).sort(), ['priority', 'requester', 'title']);
});
test('parseTags normalises, dedupes, caps at 6', () => {
  assert.deepStrictEqual(Core.parseTags('Auth, auth, Mo bile!, ,a,b,c,d,e,f'), ['auth', 'mobile', 'a', 'b', 'c', 'd']);
});
test('SLA window depends on priority', () => {
  assert.strictEqual(Core.slaDue(0, 'urgent'), 4 * 3600000);
  assert.strictEqual(Core.slaDue(0, 'low'), 72 * 3600000);
});
test('slaState: ok, soon, breached, met, missed', () => {
  const t = { createdAt: NOW, slaDue: NOW + 10 * 3600000, status: 'open' };
  assert.strictEqual(Core.slaState(t, NOW + 1), 'ok');
  assert.strictEqual(Core.slaState(t, NOW + 9 * 3600000), 'soon');
  assert.strictEqual(Core.slaState(t, NOW + 11 * 3600000), 'breached');
  assert.strictEqual(Core.slaState({ ...t, status: 'resolved', resolvedAt: NOW + 5 * 3600000 }, NOW + 99e6), 'met');
  assert.strictEqual(Core.slaState({ ...t, status: 'resolved', resolvedAt: NOW + 12 * 3600000 }, NOW + 99e6), 'missed');
});
test('changing priority recomputes SLA from creation time', () => {
  const t = Core.changePriority({ createdAt: 1000, slaDue: 0, priority: 'low' }, 'urgent');
  assert.strictEqual(t.slaDue, 1000 + 4 * 3600000);
});
test('moveTicket records history and resolvedAt, reopening clears it', () => {
  const t = { status: 'open', history: [] };
  Core.moveTicket(t, 'resolved', 5, 'Ana'); assert.strictEqual(t.resolvedAt, 5); assert.match(t.history[0].text, /Ana moved this from open to resolved/);
  Core.moveTicket(t, 'open', 9); assert.strictEqual(t.resolvedAt, null);
  assert.throws(() => Core.moveTicket(t, 'nope', 1));
});
test('filterTickets by assignee, priority, text', () => {
  const l = Core.seed(NOW);
  assert.ok(Core.filterTickets(l, { assignee: 'Karim' }).every(t => t.assignee === 'Karim'));
  assert.ok(Core.filterTickets(l, { assignee: 'none' }).every(t => !t.assignee));
  assert.strictEqual(Core.filterTickets(l, { q: 'vat' }).length, 1);
  assert.ok(Core.filterTickets(l, { priority: 'urgent' }).length >= 1);
});
test('stats counts and SLA compliance', () => {
  const s = Core.stats(Core.seed(NOW), NOW);
  assert.strictEqual(s.total, 7); assert.strictEqual(s.byStatus.resolved, 2); assert.strictEqual(s.slaCompliance, 100);
});
test('nextId increments', () => assert.strictEqual(Core.nextId(Core.seed(NOW)), 'T-1008'));
test('CSV export neutralises formulas and quotes', () => {
  assert.strictEqual(C.csvCell('=1+1'), "'=1+1"); assert.strictEqual(C.csvCell('a,"b"'), '"a,""b"""');
});
test('CSV round trip', () => { const rows = [['a', 'b,c'], ['"q"', 'x\ny']]; assert.deepStrictEqual(C.parseCSV(C.toCSV(rows)), rows); });
test('backup import validates', () => {
  const d = { tickets: Core.seed(NOW), agents: ['A'] };
  assert.strictEqual(Core.importBackup(JSON.stringify(d)).tickets.length, 7);
  assert.throws(() => Core.importBackup('{'), /valid JSON/);
  assert.throws(() => Core.importBackup('{"tickets":[{"title":"x"}],"agents":[]}'), /invalid/);
});
