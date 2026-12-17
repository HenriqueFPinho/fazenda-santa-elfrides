const {test} = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');

function consultation(tab = 'consulta') {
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
      checked: false,
      dataset: {},
      focus() { this.focused = true; },
      querySelectorAll() { return []; },
      insertAdjacentHTML() {},
    });
    return nodes.get(id);
  };
  const context = vm.createContext({
    db: {animals, lots: [{id: '001'}], session: []},
    tab,
    currentRole: tab === 'consulta' ? 'visual' : 'operador',
    editUnlocked: false,
    PROFILE_FIELDS: ['age', 'sex', 'breed', 'arrival', 'origin', 'from', 'entryPriceKg', 'lot'],
    document: {querySelector: node, querySelectorAll: () => []},
    canManageAnimal: () => false,
  });
  for (const file of ['utils', 'rules', 'ui', 'lots', 'consult', 'campo', 'records', 'returns', 'exits', 'files']) {
    vm.runInContext(fs.readFileSync(`${__dirname}/../dist/js/${file}.js`, 'utf8'), context);
  }
  let message, choices;
  context.toast = value => { message = value; };
  context.chooseAnimal = (matches, select) => { choices = {matches, select}; };
  vm.runInContext('render()', context);
  const search = node(tab === 'consulta' ? '#search' : '#brinco');
  const color = node(tab === 'consulta' ? '#search-color' : '#tag-color');
  const result = node('#result');
  function type(tag) {
    search.value = tag;
    search.oninput();
    if (tab === 'consulta') node('#animal-search').oninput();
  }
  const readOnly = () => vm.runInContext("readOnlyAnimal(find('B01 [3]'))", context);
  return {context, node, search, color, result, type, readOnly, message: () => message, choices: () => choices};
}

function colorOptions(color) {
  return [...color.innerHTML.matchAll(/<option value="([^"]*)"([^>]*)>/g)]
    .filter(([, value]) => value)
    .map(([, value, attrs]) => [value, !attrs.includes('disabled')]);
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
  assert.deepEqual(colorOptions(color), [
    ['Azul', true], ['Verde', true], ['sem-cor', true],
    ['Vermelho', false], ['Amarelo', false], ['Laranja', false], ['Outro', false],
  ]);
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
  assert.match(result.innerHTML, /Brinco B01<\/h2>[\s\S]*<dd>001<\/dd>/);
  color.value = 'sem-cor';
  node('#searchbtn').onclick();
  assert.match(result.innerHTML, /Brinco B01<\/h2>[\s\S]*<dd>Não informada<\/dd>/);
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
  assert.match(result.innerHTML, /Brinco B01<\/h2>[\s\S]*<dd>001<\/dd>/);
  assert.equal(color.value, 'Verde');
  assert.equal(choices(), undefined);
});

test('exibe cor e lote no cabeçalho e mantém a sequência dos campos nas duas fichas', () => {
  const {node, result, readOnly} = consultation();
  node('#pick-lot').value = '001';
  node('#pick-lot').onchange();
  node('#pick-animal').value = 'B01 [3]';
  node('#pick-animal').onchange();
  const labels = markup => [...markup.matchAll(/<dt>([^<]+)<\/dt>/g)].map(([, label]) => label);
  for (const markup of [result.innerHTML, readOnly()]) {
    const header = markup.match(/<div class="animal-sheet-header">([\s\S]+?)<\/dl>/)[1];
    const details = markup.match(/<dl class="animal-details">([\s\S]+?)<\/dl>/)[1];
    assert.match(header, /<h2>Brinco B01<\/h2>/);
    assert.match(header, /<dt>Cor do Brinco<\/dt><dd>Verde<\/dd>/);
    assert.match(header, /<dt>Nº do Lote<\/dt><dd>001<\/dd>/);
    assert.deepEqual(labels(header), ['Cor do Brinco', 'Nº do Lote']);
    assert.deepEqual(labels(details), [
      'Idade (Em meses)', 'Categoria', 'Raça', 'Sexo', 'Propriedade de Origem',
      'Origem', 'Data de entrada', 'Último peso', 'Preço do Kilo de Entrada', 'Preço do Kilo de Saída',
    ]);
  }
});

test('Campo edita só a ficha escolhida e mantém a busca e a situação após salvar', async () => {
  const {context, node} = consultation('campo');
  const selected = context.db.animals[4];
  const original = JSON.stringify(context.db);
  node('#modal').open = true;
  node('#modal').close = () => { node('#modal').open = false; };
  node('#modal').showModal = () => { node('#modal').open = true; };
  node('#campo-filter').value = 'presente';
  node('#campo-search').value = 'B01';
  context.viewCampoAnimal(selected);
  assert.doesNotMatch(node('#modalbody').innerHTML, /campo-edit/);
  context.canManageAnimal = () => true;
  context.authorize = async () => context.editUnlocked;
  context.viewCampoAnimal(selected);
  assert.match(node('#modalbody').innerHTML, /Editar ficha/);
  await node('#campo-edit').onclick();
  assert.doesNotMatch(node('#modalbody').innerHTML, /id="raw"/);
  context.editUnlocked = true;
  await node('#campo-edit').onclick();
  assert.doesNotMatch(node('#modalbody').innerHTML, /B01 \[3\]/);
  node('#raw').value = JSON.stringify({...selected, tagNumber: 'OUTRO'});
  node('#apply').onclick();
  assert.match(node('#edit-error').textContent, /brinco/);
  node('#raw').value = JSON.stringify({...selected, id: undefined, breed: 'Braford'});
  context.save = () => { throw Error('Falha de gravação'); };
  node('#apply').onclick();
  assert.equal(JSON.stringify(context.db), original);
  assert.equal(node('#edit-error').textContent, 'Falha de gravação');
  context.save = () => {};
  node('#apply').onclick();
  assert.equal(context.db.animals[3].breed, undefined);
  assert.equal(context.db.animals[4].breed, 'Braford');
  assert.match(node('#modalbody').innerHTML, /Brinco B01<\/h2>[\s\S]*Braford/);
  assert.match(node('#campo-list').innerHTML, /Braford/);
  assert.equal(node('#campo-filter').value, 'presente');
  assert.equal(node('#campo-search').value, 'B01');
});

for (const tab of ['individual', 'sessao']) {
  test(`${tab} verifica brincos únicos e limita as opções dos números repetidos`, () => {
    const {node, search, color, type, choices, message} = consultation(tab);
    assert.equal(color.disabled, true);
    type('A01');
    node('#verify').onclick();
    assert.equal(search.dataset.recordId, 'A01');
    assert.equal(color.disabled, true);
    assert.equal(search.dataset.color, '');
    type('A02');
    node('#verify').onclick();
    assert.equal(search.dataset.recordId, 'A02');
    type('B01');
    node('#verify').onclick();
    assert.match(message(), /Selecione uma cor/);
    assert.equal(search.dataset.verified, undefined);
    assert.deepEqual(colorOptions(color).filter(([, enabled]) => enabled).map(([value]) => value),
      ['Azul', 'Verde', 'sem-cor']);
    color.value = 'Vermelho';
    node('#verify').onclick();
    assert.equal(search.dataset.verified, undefined);
    color.value = 'Verde';
    node('#verify').onclick();
    assert.equal(choices().matches.length, 2);
    choices().select(choices().matches[1]);
    assert.equal(search.dataset.recordId, 'B01 [3]');
    color.value = 'sem-cor';
    color.onchange();
    node('#verify').onclick();
    assert.equal(search.dataset.recordId, 'B01 [4]');
    node('#pick-lot').value = '001';
    node('#pick-lot').onchange();
    node('#pick-animal').value = 'B01 [3]';
    node('#pick-animal').onchange();
    assert.equal(search.dataset.recordId, 'B01 [3]');
    assert.equal(search.dataset.color, 'Verde');
  });

  test(`${tab} exige número e cor no novo cadastro e permite pesquisar pelo lote`, () => {
    const {node, search, color, type, message} = consultation(tab);
    const html = node('#view').innerHTML;
    assert.match(html, /id="new-animal"[\s\S]*id="brinco"/);
    assert.equal(search.required, false);
    node('#verify').onclick();
    assert.equal(node('#entry .animal-lot-picker').open, true);
    const create = node('#new-animal');
    create.checked = true;
    create.onchange();
    assert.equal(search.required, true);
    assert.equal(color.required, true);
    assert.equal(color.disabled, false);
    type('   ');
    node('#verify').onclick();
    assert.match(message(), /Informe o brinco/);
    assert.equal(search.dataset.verified, undefined);
    type('NOVO');
    node('#verify').onclick();
    assert.match(message(), /Selecione uma cor/);
    assert.equal(search.dataset.verified, undefined);
    color.value = 'Amarelo';
    node('#verify').onclick();
    assert.equal(search.dataset.verified, 'NOVO');
    assert.equal(search.dataset.color, 'Amarelo');
    type('B01');
    assert.equal(search.dataset.verified, undefined);
    assert.equal(color.value, '');
    assert.deepEqual(colorOptions(color).map(([value]) => value),
      ['Vermelho', 'Azul', 'Amarelo', 'Laranja', 'Verde', 'Outro']);
    color.value = 'Amarelo';
    node('#verify').onclick();
    assert.equal(search.dataset.recordId, '');
    assert.equal(search.dataset.color, 'Amarelo');
    create.checked = false;
    create.onchange();
    assert.equal(search.required, false);
    assert.equal(color.value, '');
    assert.equal(color.required, true);
    type('A01');
    assert.equal(color.required, false);
    assert.equal(color.disabled, true);
  });
}

test('trocar de ficha com o mesmo número e cor descarta peso, banho e vacina anteriores', () => {
  const {node, context, search, color, type, choices} = consultation('sessao');
  const [first, second] = context.db.animals.slice(3,5);
  second.weights.push({day:'2026-11-18',kg:374});
  type('B01');
  color.value = 'Verde';
  node('#verify').onclick();
  choices().select(first);
  node('#weight').value = '375';
  node('#bathed').checked = true;
  node('#vaccinated').checked = true;
  node('#vname').value = 'Teste';
  node('#next').value = '2026-12-31';
  node('#verify').onclick();
  choices().select(second);
  assert.equal(search.dataset.recordId,second.id);
  assert.match(node('#tag-hint').textContent,/B01 · Verde · Lote 001 · 374 kg em 18\/11\/2026/);
  assert.equal(node('#weight').value,'');
  assert.equal(node('#bathed').checked,false);
  assert.equal(node('#vaccinated').checked,false);
  assert.equal(node('#vname').value,'');
  assert.equal(node('#next').value,'');
  assert.equal(node('#vfields').hidden,true);
  assert.equal(first.weights.length,0);
});

test('uma troca manual de cor invalida a escolha anterior por lote', () => {
  const {node, search, color} = consultation('individual');
  node('#pick-lot').value='001';
  node('#pick-lot').onchange();
  node('#pick-animal').value='B01 [3]';
  node('#pick-animal').onchange();
  color.value='Azul';
  color.onchange();
  assert.equal(node('#pick-lot').value,'');
  assert.equal(node('#pick-animal').disabled,true);
  assert.equal(search.dataset.verified,undefined);
  node('#verify').onclick();
  assert.equal(search.dataset.recordId,'B01');
});
