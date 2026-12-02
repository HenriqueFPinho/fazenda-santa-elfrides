const {test} = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');

test('mescla fichas sem perder vacinas diferentes aplicadas no mesmo dia', () => {
  const first = {
    id: 'A01', lot: '001', baths: [{day: '2026-01-02'}],
    weights: [{day: '2026-01-01', kg: 200}],
    vaccines: [
      {day: '2026-01-01', name: 'Vacina A', next: ''},
      {day: '2026-01-01', name: 'Vacina B', next: '2026-01-15'},
    ],
  };
  const second = {
    id: 'B02', lot: '002', baths: [{day: '2026-01-02'}],
    weights: [{day: '2026-01-01', kg: 202}],
    vaccines: [
      {day: '2026-01-01', name: 'vacina a', next: '2026-02-01'},
      {day: '2026-01-01', name: 'Vacina C'},
    ],
  };
  const data = {
    animals: [first, second],
    session: [{id: first.id, ...first.weights[0]}, {id: second.id, ...second.weights[0]}],
  };
  const context = vm.createContext({first, second, data});
  for (const module of ['utils', 'rules', 'lots', 'merge']) {
    vm.runInContext(fs.readFileSync(`${__dirname}/../dist/js/${module}.js`, 'utf8'), context);
  }
  const run = code => vm.runInContext(code, context);
  const initial = JSON.stringify(data);
  run("var plan = mergePlan(first, second, {tagNumber: 1, 'weights2026-01-01': 1})");
  assert.equal(run('plan.questions.length'), 2);
  assert.equal(run('plan.merged.vaccines.length'), 3);
  assert.equal(run('plan.merged.vaccines[0].next'), '2026-02-01');
  assert.equal(run('plan.merged.baths.length'), 1);
  assert.equal(run('animalLots(plan.merged).join(",")'), '001,002');
  run('var merged = mergedDatabase(data, first, second, plan.merged)');
  assert.equal(run('merged.animals.length'), 1);
  assert.equal(run('merged.animals[0].id'), 'B02');
  assert.equal(run('merged.session.length'), 1);
  assert.equal(run('merged.session[0].kg'), 202);
  assert.equal(JSON.stringify(data), initial);
});
