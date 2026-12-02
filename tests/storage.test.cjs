const fs = require('node:fs'), vm = require('node:vm'), assert = require('node:assert/strict');
const source = fs.readFileSync(__dirname + '/../dist/js/config.js', 'utf8');
for (const raw of ['{broken', 'null', '{"animals":{}}']) {
  let writes = 0;
  const context = vm.createContext({localStorage: {getItem: () => raw, setItem: () => writes++}});
  vm.runInContext(source, context);
  assert.equal(vm.runInContext('Boolean(storageError)', context), true);
  assert.equal(vm.runInContext('storedData', context), raw);
  assert.equal(writes, 0);
}
console.log('PASS dados corrompidos preservados sem sobrescrita.');

let stored = null;
const localStorage = {
  getItem: () => stored,
  setItem(key, value) { stored = value; },
};
function openTab() {
  const context = vm.createContext({localStorage});
  vm.runInContext(source, context);
  return code => vm.runInContext(code, context);
}
const first = openTab();
const stale = openTab();
first("db.animals.push({id:'A'}); persist(db)");
assert.throws(() => stale("db.animals.push({id:'B'}); persist(db)"), /mudaram em outra aba/);
assert.deepEqual(JSON.parse(stored).animals.map(animal => animal.id), ['A']);
const reopened = openTab();
reopened("db.animals.push({id:'B'}); persist(db); db.animals.push({id:'C'}); persist(db)");
assert.deepEqual(JSON.parse(stored).animals.map(animal => animal.id), ['A', 'B', 'C']);
