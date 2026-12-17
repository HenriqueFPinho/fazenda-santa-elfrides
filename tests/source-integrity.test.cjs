const {test} = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const dist = path.join(__dirname, '../dist');

test('todos os scripts carregados existem e têm sintaxe válida', () => {
  const html = fs.readFileSync(path.join(dist, 'index.html'), 'utf8');
  const scripts = [...html.matchAll(/<script src="([^"]+)"/g)].map(match => match[1].split("?")[0]);
  assert.equal(new Set(scripts).size, scripts.length);
  for (const script of scripts) {
    new vm.Script(fs.readFileSync(path.join(dist, script), 'utf8'), {filename: script});
  }
  const files = fs.readdirSync(path.join(dist, 'js')).filter(file => file.endsWith('.js'));
  assert.deepEqual(scripts.map(src => path.basename(src)).sort(), files.sort());
});

test('campo de senha solicita teclado de texto e mantém a senha oculta', () => {
  const html = fs.readFileSync(path.join(dist, 'index.html'), 'utf8');
  const input = html.match(/<input\b[^>]*\bid="login-password"[^>]*>/i)?.[0];
  assert.ok(input);
  assert.match(input, /\binputmode="text"/);
  assert.match(input, /\btype="password"/);
  assert.match(input, /\bautocomplete="current-password"/);
});

test('a página carrega todos os módulos juntos e abre as telas permitidas por perfil', async()=>{
  const html = fs.readFileSync(path.join(dist,'index.html'),'utf8');
  const tabs = [...html.matchAll(/data-tab="([^"]+)"/g)].map(([,tab])=>({
    dataset:{tab},classList:{toggle(){}}
  }));
  const elements = new Map();
  function node(selector) {
    if (!elements.has(selector)) elements.set(selector,{
      value:'',dataset:{},style:{},focus(){},reset(){},querySelectorAll(){return [];},
      showModal(){this.open=true;},close(){this.open=false;},remove(){this.removed=true;}
    });
    return elements.get(selector);
  }
  const events = {};
  const ctx=vm.createContext({
    localStorage:{getItem:()=>null,setItem(){throw Error('Gravação inesperada');}},
    document:{
      querySelector:node, getElementById:id=>node('#'+id),
      querySelectorAll:selector=>selector==='[data-tab]'?tabs:[],
      body:{classList:{add(){},remove(){}}}
    },
    navigator:{onLine:true,serviceWorker:{register:async()=>{},ready:Promise.resolve()}},
    window:{addEventListener:(key,fn)=>events[key]=fn}
  });
  for(const [,script] of html.matchAll(/<script src="([^"?]+)/g)){
    const file=path.join(dist,script);
    vm.runInContext(fs.readFileSync(file,'utf8'),ctx,{filename:file});
  }
  await events.load();
  assert.match(node('#offline-status').textContent,/Pronto para uso offline/);
  ctx.navigator.onLine=false;
  events.offline();
  assert.match(node('#offline-status').textContent,/Sem conexão/);
  ctx.navigator.onLine=true;
  events.online();
  assert.match(node('#offline-status').textContent,/Pronto para uso offline/);
  vm.runInContext('db=createTestDataset(today());validateBackup(db)',ctx);
  const screens={consulta:'animal-search',campo:'campo-list',lotes:'lot-list',individual:'entry',sessao:'sessionrows'};
  for(const role of ['visual','operador','tecnico']){
    ctx.hash=async()=>vm.runInContext('LOGIN_HASHES['+JSON.stringify(role)+']',ctx);
    node('#login-user').value=role;
    await node('#login-enter').onclick({preventDefault(){}});
    assert.equal(vm.runInContext('currentRole',ctx),role);
    assert.equal(node('#settings').hidden,role==='visual');
    for(const button of tabs){
      const tab=button.dataset.tab;
      assert.equal(button.hidden,role==='visual' && ['individual','sessao'].includes(tab));
      if(button.hidden) continue;
      button.onclick();
      const markup=node('#view').innerHTML;
      assert.ok(markup.includes('id="'+screens[tab]+'"'),role+' / '+tab);
      const ids=[...markup.matchAll(/\bid="([^"]+)"/g)].map(m=>m[1]);
      assert.equal(new Set(ids).size,ids.length,'IDs duplicados em '+tab);
      if (tab==='individual') assert.equal(markup.includes('id="merge-animals"'),role==='tecnico');
      if (tab==='lotes') assert.equal(markup.includes('id="new-lot"'),role!=='visual');
    }
    if(role!=='visual') {
      node('#settings').onclick();
      assert.ok(node('#restore').onchange);
      assert.equal(Boolean(node('#pin').removed),role==='tecnico');
    }
    node('#logout').onclick();
    assert.equal(vm.runInContext('editUnlocked || signedIn',ctx),false);
    assert.equal(node('#view').textContent,'');
  }
});
