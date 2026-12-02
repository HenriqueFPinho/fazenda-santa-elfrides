const {test} = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');

function consultation() {
  const animal = (id, tagNumber, tagColor, lot) => ({
    id, tagNumber, tagColor, lot, weights: [], vaccines: [],
  });
  const animals = [
    animal('A01', 'A01', 'Verde'),
    animal('A02', 'A02'),
    animal('B01', 'B01', 'Azul'),
    animal('B01 [2]', 'B01', 'Verde'),
    animal('B01 [3]', 'B01', 'Verde', '001'),
    animal('B01 [4]', 'B01'),
  ];
  const nodes = new Map();
  const node = id => {
    if (!nodes.has(id)) nodes.set(id, {
      value: '',
      focus() { this.focused = true; },
    });
    return nodes.get(id);
  };
  const context = vm.createContext({
    db: {animals, lots: [{id: '001'}]},
    tab: 'consulta',
    currentRole: 'visual',
    document: {querySelector: node, querySelectorAll: () => []},
    canManageAnimal: () => false,
  });
  for (const file of ['utils', 'rules', 'ui', 'lots', 'consult', 'returns', 'exits']) {
    vm.runInContext(fs.readFileSync(`${__dirname}/../dist/js/${file}.js`, 'utf8'), context);
  }
  let message, choices;
  context.toast = value => { message = value; };
  context.chooseAnimal = (matches, select) => { choices = {matches, select}; };
  vm.runInContext('render()', context);
  const search = node('#search');
  const color = node('#search-color');
  const result = node('#result');
  function type(tag) {
    search.value = tag;
    search.oninput();
    node('#animal-search').oninput();
  }
  return {node, search, color, result, type, message: () => message, choices: () => choices};
}

test('consulta número único com ou sem cor cadastrada e mantém o seletor bloqueado', () => {
  const {node, search, color, result, type, message} = consultation();
  assert.match(node('#view').innerHTML, /<select id="search-color" disabled>/);
  type(' a01 ');
  assert.equal(color.disabled, true);
  search.onkeydown({key: 'Enter', preventDefault() {}});
  assert.match(result.innerHTML, /Brinco A01/);
  type('A02');
  node('#searchbtn').onclick();
  assert.match(result.innerHTML, /Brinco A02/);
  type('INEXISTENTE');
  node('#searchbtn').onclick();
  assert.equal(color.disabled, true);
  assert.equal(result.textContent, '');
  assert.match(message(), /não possui registro com este brinco/);
});

test('consulta números repetidos por cor e permite escolher entre fichas com a mesma cor', () => {
  const {node, color, result, type, message, choices} = consultation();
  type('B01');
  assert.equal(color.disabled, false);
  node('#searchbtn').onclick();
  assert.equal(color.focused, true);
  assert.match(message(), /Selecione a cor/);
  color.value = 'Azul';
  node('#searchbtn').onclick();
  assert.match(result.innerHTML, /Brinco B01<\/h2>/);
  color.value = 'Verde';
  node('#searchbtn').onclick();
  assert.equal(choices().matches.length, 2);
  choices().select(choices().matches[1]);
  assert.match(result.innerHTML, /Brinco B01 \[3\]/);
  color.value = 'sem-cor';
  node('#searchbtn').onclick();
  assert.match(result.innerHTML, /Brinco B01 \[4\]/);
  type('A01');
  assert.equal(color.disabled, true);
  assert.equal(color.value, '');
});

test('abre a ficha escolhida pelo lote mesmo com número e cor repetidos', () => {
  const {node, color, result, choices} = consultation();
  node('#pick-lot').value = '001';
  node('#pick-lot').onchange();
  node('#pick-animal').value = 'B01 [3]';
  node('#pick-animal').onchange();
  assert.match(result.innerHTML, /Brinco B01 \[3\]/);
  assert.equal(color.value, 'Verde');
  assert.equal(choices(), undefined);
});
