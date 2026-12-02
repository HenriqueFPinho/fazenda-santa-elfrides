const {test} = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');

const weights = [
  {day: '2026-05-05', kg: 155},
  {day: '2026-05-15', kg: 180},
  {day: '2026-06-04', kg: 167.5},
];

function chartContext() {
  const context = vm.createContext({weights});
  for (const file of ['utils', 'consult']) {
    vm.runInContext(fs.readFileSync(`${__dirname}/../dist/js/${file}.js`, 'utf8'), context);
  }
  return context;
}

function chartPoints(markup) {
  return [...markup.matchAll(/data-weight-point="\d+" transform="translate\(([^,]+),([^)]+)\)"/g)]
    .map(([, x, y]) => ({x: Number(x), y: Number(y)}));
}

test('desenha o peso na horizontal e datas com intervalos proporcionais na vertical', () => {
  const context = chartContext();
  const markup = vm.runInContext('weightChart(weights)', context);
  const [first, second, third] = chartPoints(markup);
  assert.equal(chartPoints(markup).length, weights.length);
  assert.ok(first.x < third.x && third.x < second.x);
  assert.ok(first.y > second.y && second.y > third.y);
  assert.equal(second.y - third.y, 2 * (first.y - second.y));
  assert.match(markup, />Data<\/text>/);
  assert.match(markup, />Peso em Kilos<\/text>/);
  assert.match(markup, /<polyline class="chart-history"/);
  assert.doesNotMatch(markup, /chart-grid/);
  const guides = [...markup.matchAll(/<path class="chart-guide" d="M89,([^H]+)H([^V]+)V211"\/>/g)];
  assert.deepEqual(guides.map(([, y, x]) => ({x: Number(x), y: Number(y)})), [first, second, third]);
  assert.match(markup, /04\/06\/2026 · 167,5 kg/);
});

test('mostra uma pesagem isolada e distribui pesagens do mesmo dia na mesma altura', () => {
  const context = chartContext();
  assert.equal(vm.runInContext('weightChart([])', context), '');
  const single = vm.runInContext('weightChart(weights.slice(0, 1))', context);
  assert.equal(chartPoints(single).length, 1);
  assert.doesNotMatch(single, /<polyline/);
  const sameDay = vm.runInContext('weightChart(weights.map(record => ({...record, day: weights[0].day})))', context);
  assert.equal(new Set(chartPoints(sameDay).map(point => point.y)).size, 1);
  const sameWeight = vm.runInContext('weightChart(weights.map(record => ({...record, kg: weights[0].kg})))', context);
  assert.equal(new Set(chartPoints(sameWeight).map(point => point.x)).size, 1);
  assert.doesNotMatch(sameDay + sameWeight, /NaN|Infinity/);
});

test('consulta exibe o valor de cada ponto por toque, mouse ou teclado', () => {
  const context = chartContext();
  const points = weights.map((_, i) => ({dataset: {weightPoint: String(i)}}));
  const nodes = {
    '#search': {value: 'A01'},
    '#search-color': {value: ''},
    '#result': {querySelectorAll: () => points},
    '#weight-chart-reading': {},
    '#export-excel': {},
    '#c1': {value: '0'},
    '#c2': {value: '2'},
    '#difference': {},
  };
  context.db = {animals: [{id: 'A01', weights, vaccines: []}]};
  context.document = {querySelector: id => nodes[id]};
  context.animalLots = () => [];
  context.exitSummary = context.movementHistory = () => '';
  context.canManageAnimal = () => false;
  vm.runInContext('lookup()', context);
  points[0].onclick();
  assert.equal(nodes['#weight-chart-reading'].textContent, '05/05/2026 · 155 kg');
  points[1].onpointerenter();
  assert.equal(nodes['#weight-chart-reading'].textContent, '15/05/2026 · 180 kg');
  points[2].onkeydown({key: 'Enter', preventDefault() {}});
  assert.equal(nodes['#weight-chart-reading'].textContent, '04/06/2026 · 167,5 kg');
});
