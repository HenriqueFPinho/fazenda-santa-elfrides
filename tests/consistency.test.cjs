const {test} = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');

function setup() {
  const ctx = vm.createContext({localStorage:{getItem:()=>null}});
  for (const file of ['config','utils','rules','consult','lots','returns','merge','files']) {
    vm.runInContext(fs.readFileSync(__dirname+'/../dist/js/'+file+'.js','utf8'),ctx);
  }
  ctx.db = vm.runInContext('db', ctx);
  return ctx;
}
const day = '2026-06-01';
const animal = {id:'TESTE',weights:[],vaccines:[]};
const lot = {id:'009',kind:'Criação própria',entryDate:day,plannedExitDate:'2026-12-31'};

test('cadastro antigo usa o lote numérico correto, mesmo se o lote 999 existir', () => {
  const ctx = setup();
  const data = {animals:[{...animal,lot:'9',additionalLots:['009','Antigo']}],
    lots:[lot,{...lot,id:'999'},{...lot,id:'Antigo'}],session:[]};
  const snapshot = JSON.stringify(data);
  const clean = ctx.validateBackup(data,{normalizeLots:true});
  assert.equal(clean.animals[0].lot,'009');
  assert.equal(clean.animals[0].additionalLots.join(','),'001');
  assert.equal(ctx.allLots(clean).length,3);
  assert.equal(JSON.stringify(ctx.normalizeLotNumbers(clean)),JSON.stringify(clean));
  assert.equal(JSON.stringify(data),snapshot);
});

test('lotes com cadastros distintos não são mesclados só por terem zeros à esquerda', () => {
  const ctx = setup();
  const data = {animals:[{...animal,lot:'009'},{...animal,id:'B',lot:'9'}],lots:[{...lot,id:'9'},lot],session:[]};
  const clean = ctx.validateBackup(data,{normalizeLots:true});
  assert.equal(clean.animals[0].lot,'009');
  assert.equal(clean.animals[1].lot,'010');
  assert.equal(clean.lots[0].id,'010');
  assert.equal(clean.lots[1].id,'009');
});

test('recusa campos inválidos antes de importar ou editar e aceita brinco numérico antigo', () => {
  const ctx=setup();
  for(const patch of [{tagNumber:{}},{tagColor:['Azul']},{exit:{reason:'Venda',recipient:'Teste',day,amount:null}}]) {
    assert.throws(()=>ctx.validateAnimal({...animal,...patch}), /brinco|venda/);
  }
  assert.throws(()=>ctx.validateBackup({animals:[],session:[],lots:[{...lot,id:'  '}]},{normalizeLots:true}));
  assert.throws(()=>ctx.validateBackup({animals:[],session:[],sessionVaccine:{name:'Teste',next:'2026-02-30'}}));
  ctx.db.animals=[{...animal,tagNumber:0},{...animal,id:'B',tagNumber:'b01'}];
  assert.equal(ctx.animalsWithTag('0')[0].id,'TESTE');
  assert.equal(ctx.animalsWithTag('B01')[0].id,'B');
  for(const amount of [' ',false,[],null,{}]) {
    assert.throws(()=>ctx.validateExit({reason:'Venda',recipient:'Teste',day,amount}));
    assert.throws(()=>ctx.validateReturn({exit:{reason:'Venda',day}},{type:'Compra',day,from:'Teste',amount}));
    assert.throws(()=>ctx.validateLot({...lot,kind:'Compra',spent:amount}));
  }
});

test('editar ou remover uma pesagem altera apenas a linha correspondente na sessão', () => {
  const ctx=setup();
  const first = {day,kg:300,time:day+'T12:00:00Z'};
  const second = {...first,time:day+'T14:00:00Z'};
  const other = {...second,id:'TESTE [2]'};
  const source = {...animal,weights:[first,second]};
  const session = [{...first,id:'TESTE'},other,{...second,id:'TESTE'}];
  const updated = {...source,weights:[{...second,kg:305}]};
  const output = ctx.sessionAfterEdit(session,source,updated);
  assert.equal(output.length,2);
  assert.equal(output[0],other);
  assert.equal(output[1].kg,305);
  assert.equal(output[1].time,second.time);
  assert.equal(session[2].kg,300);
  const old = {...animal,weights:[{day,kg:320}]};
  const result = ctx.sessionAfterEdit([{id:'TESTE',day,kg:320}],old,{...old,weights:[{day,kg:321}]});
  assert.equal(result[0].kg,321);
});

test('vínculo preserva medições do mesmo dia e peso em horários diferentes', () => {
  const ctx=setup();
  const a = {...animal,weights:['12','13'].map(h=>({day,kg:300,time:day+'T'+h+':00:00Z'}))};
  const b = {...animal,id:'TESTE [2]'};
  const data={animals:[a,b],session:a.weights.map(w=>({...w,id:a.id}))};
  const {merged}=ctx.mergePlan(a,b,{});
  assert.equal(merged.weights.length,2);
  const result=ctx.mergedDatabase(data,a,b,merged);
  assert.equal(result.session.length,2);
  assert.equal(result.animals.length,1);
});

test('indicadores desconsideram animais que saíram e não presumem sexo ao calcular categoria', () => {
  const ctx=setup();
  const vaccines = [{name:'Exemplo',day:'2019-12-01',next:'2020-01-01'}];
  ctx.db.animals=[{...animal,vaccines},{...animal,id:'B',vaccines,exit:{reason:'Venda',day}}];
  assert.equal(vm.runInContext('due()',ctx),1);
  assert.equal(vm.runInContext('cat({age:"37+"})',ctx),'Não informada');
  assert.equal(vm.runInContext('last({weights:[{day:"2026-04-25",kg:250},{day:"2026-04-01",kg:210},{day:"2026-04-25",kg:255}]}).kg',ctx),255);
});
