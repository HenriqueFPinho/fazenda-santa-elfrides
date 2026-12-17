const {test} = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');

function farm(original) {
  let stored = JSON.stringify(original);
  const nodes = new Map();
  const get = key => nodes.get(key);
  const element = () => ({
    append(...items) {for (const item of items) if (item.id) nodes.set('#'+item.id,item);},
    close(){this.open=false;}
  });
  const ctx = vm.createContext({
    document:{querySelector:get, createElement:element},
    Option:class {constructor(text,value){this.text=text; this.value=value;}},
    localStorage:{getItem:()=>stored,setItem:(k,v)=>{stored=v;}}
  });
  const run = code => vm.runInContext(code,ctx);
  for (const name of ['config','utils','rules','files','lots','auth','tag-import']) {
    run(fs.readFileSync(__dirname+'/../dist/js/'+name+'.js','utf8'));
  }
  ctx.modal = text => {
    nodes.clear();
    nodes.set('#modal',{...element(),open:true});
    for(const [,id] of text.matchAll(/id="([^"]+)"/g)) nodes.set('#'+id,element());
  };
  ctx.toast = message => {ctx.message=message;};
  ctx.render = ()=>{};
  ctx.modal('<input id="tag-file">');
  run('signedIn=true;currentRole="tecnico";editUnlocked=true');
  return {ctx,run,get,read:()=>JSON.parse(stored),change:v=>{stored=JSON.stringify(v);}};
}
const line = (tagNumber,tagColor,kg=350)=>({tagNumber,tagColor,weights:[{day:'2026-10-15',kg}]});
const file = registros=>({text:async()=>JSON.stringify({formato:'campo-brincos-v1',registros})});
const record = (id,color,weight)=>({...line(id,color,weight),id,lot:'022',breed:'Devon',vaccines:[],baths:[{day:'2026-10-15'}]});
const base = {animals:[record('01','Azul',350),record('02','Verde',355)],session:[{id:'01',kg:350,day:'2026-10-15'}]};

test('brincos da planilha preservam zeros, duplicatas e cores ausentes na base vazia após confirmação',async()=>{
  const f=farm({animals:[],session:[]});
  await f.ctx.reviewTagFile(file([line('05','Azul'),line('05','Azul'),line('X','')]));
  assert.equal(f.read().animals.length,0);
  f.get('#tag-save').onclick();
  assert.equal(f.read().animals.length,3);
  assert.equal(f.run("animalsWithTag('05').length"),2);
  assert.equal(f.read().animals[2].tagColor,'');
  assert.equal(new Set(f.read().animals.map(a=>a.id)).size,3);
});

test('correções preservam dados, lotes e sessão e não criam cadastros em base existente',async()=>{
  const f=farm(base);
  await f.ctx.reviewTagFile(file([line('012',''),line('02','Azul',355),line('99','Azul')]));
  const first=f.get('#tag-row-0');
  assert.equal(first.value,'');
  assert.equal(f.get('#tag-row-1').value,'1');
  first.value='0';first.onchange();
  f.get('#tag-review').onclick();
  assert.deepEqual(f.read(),base);
  f.get('#tag-save').onclick();
  assert.deepEqual(f.read(),{animals:[{...base.animals[0],id:'012',tagNumber:'012'},{...base.animals[1],tagColor:'Azul'}],session:[{...base.session[0],id:'012'}]});
});

test('não atribui peso ambíguo nem associa duas linhas à mesma ficha',async()=>{
  const data={animals:[base.animals[0],{...base.animals[0],id:'01 [2]'}],session:[]};
  const f=farm(data);
  await f.ctx.reviewTagFile(file([line('01','Verde'),line('01','Amarelo')]));
  for (const i of [0,1]) {
    const row=f.get('#tag-row-'+i);
    assert.equal(row.value,'');
    row.value='0';row.onchange();
  }
  f.get('#tag-review').onclick();
  assert.match(f.get('#tag-error').textContent,/uma vez/);
  assert.deepEqual(f.read(),data);
});

test('não aceita arquivo inválido, perfil visual nem sobrescreve alterações de outra aba',async()=>{
  const f=farm(base);
  assert.throws(()=>f.ctx.readTagFile(base),/JSON/);
  assert.throws(()=>f.ctx.readTagFile({formato:'campo-brincos-v1',registros:[line('01','inválida')]}),/linha/);
  f.run('currentRole="visual"');
  await f.ctx.reviewTagFile(file([line('01','Verde')]));
  assert.equal(f.get('#tag-review'),undefined);
  f.run('currentRole="tecnico"');
  await f.ctx.reviewTagFile(file([line('01','Verde')]));
  f.get('#tag-review').onclick();
  const changed={...base,session:[]};
  f.change(changed);f.get('#tag-save').onclick();
  assert.deepEqual(f.read(),changed);
  assert.match(f.get('#tag-error').textContent,/outra aba/);
});
