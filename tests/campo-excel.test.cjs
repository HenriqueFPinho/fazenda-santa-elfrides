const {test} = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');

function setup(animals) {
  const nodes = {};
  const $ = selector => nodes[selector] ??= {
    value: selector === '#campo-filter' ? 'todos' : '',
    querySelectorAll: () => []
  };
  const ctx = vm.createContext({
    document:{querySelector:$}, TextEncoder, Blob, db:{animals, lots:[{id:'003'}]},
    download:(name,blob)=>{ctx.file={name,blob};}
  });
  for (const script of ['utils','rules','lots','consult','campo-excel','campo']) {
    vm.runInContext(fs.readFileSync(__dirname+'/../dist/js/'+script+'.js','utf8'), ctx);
  }
  return {ctx,$};
}

// O gerador offline usa ZIP sem compressão. Leia os XMLs gravados de fato.
async function entries(blob) {
  const zip = Buffer.from(await blob.arrayBuffer());
  const files = {};
  let at = 0;
  while (zip.readUInt32LE(at) === 0x04034b50) {
    const start = at + 30, nameEnd = start + zip.readUInt16LE(at+26);
    const data = nameEnd + zip.readUInt16LE(at+28);
    at = data + zip.readUInt32LE(at+18);
    files[zip.toString('utf8',start,nameEnd)] = zip.toString('utf8',data,at);
  }
  assert.equal(zip.readUInt32LE(at),0x02014b50);
  return files;
}
const animal = {
  id:'007',tagNumber:'007',tagColor:'Azul',lot:'001',sex:'F',age:'13 a 24',breed:'Brangus',
  from:'Origem <A> & B',entryPriceKg:9.35,arrival:'2026-01-11',
  weights:[{day:'2026-12-12',kg:322,time:'2026-12-12T10:03:00Z'},{day:'2026-12-13',kg:323.75}],
  vaccines:[{day:'2026-11-01',name:'A'},{day:'2026-12-02',name:'B',next:'2027-02-01'}],
  baths:[{day:'2026-11-15'},{day:'2026-12-05'}]
};

test('Campo exporta as cinco tabelas com datas, pesos, listas e todos os eventos dos brincos repetidos',async()=>{
  const animals = [animal,{...animal,id:'007 [2]',lot:'002',breed:'Devon',weights:[{day:'2026-12-01',kg:456}]}];
  const original = structuredClone(animals);
  const {ctx,$} = setup(animals);
  ctx.updateCampo();
  $('#campo-export').onclick();
  assert.equal(ctx.file.name,'Campo.xlsx');
  const files = await entries(ctx.file.blob);
  const sheet = n=>files['xl/worksheets/sheet'+n+'.xml'];
  const table = n=>files['xl/tables/table'+n+'.xml'];
  assert.doesNotMatch(Object.values(files).join(''),/Valor da última pesagem|Raça, idade e outros dados|Identificador da ficha|007 \[2\]|#REF!/i);
  assert.match(table(1),/ref="A1:K3"/);
  assert.match(table(1),/name="Situação"/);
  assert.match(table(2),/name="Pesagens".*ref="A1:E4"/);
  assert.match(sheet(1),/Origem &lt;A&gt; &amp; B/);
  assert.match(sheet(1),/Fêmea/);
  assert.match(sheet(1),/J2"[^>]*><v>9.35</);
  assert.match(sheet(2),/>007</);
  assert.match(sheet(2),/E2"[^>]*><v>46368</);
  assert.match(sheet(2),/D3"[^>]*><v>323.75</);
  for (const [i,last] of [[2,4],[3,5],[4,5]]) {
    const rows = [...sheet(i).matchAll(/<c r="A(\d+)" [^>]*t="inlineStr"><is><t[^>]*>007<\/t>/g)];
    assert.deepEqual(rows.map(m=>Number(m[1])),Array.from({length:last-1},(_,j)=>j+2));
    assert.doesNotMatch(sheet(i),/<hyperlink|<f[ >]/);
  }
  assert.match(table(3),/ref="A1:F5"/);
  assert.match(table(4),/ref="A1:D5"/);
  assert.match(table(5),/ref="A1:J2"/);
  assert.doesNotMatch(sheet(5),/>007</);
  assert.equal(sheet(6),undefined);
  assert.equal(table(6),undefined);
  assert.doesNotMatch(Object.values(files).join(''),/name="Lotes"|aba Lotes|Lotes\[|sheet6|table6/);
  assert.match(files['xl/workbook.xml'],/Animais!\$M\$1:\$M\$4/);
  assert.match(sheet(1),/<col min="13" [^>]*hidden="1"/);
  for (const lot of ['001','002','003']) assert.ok(sheet(1).includes('>'+lot+'<'));
  for (let i=1;i<=5;i++) assert.match(sheet(i),/ListaLotes/);
  assert.match(files['xl/styles.xml'],/kg/);
  assert.match(files['xl/styles.xml'],/R\$/);
  assert.deepEqual(animals,original);
});

test('Campo respeita filtros e só gera as movimentações reais',async()=>{
  const without = {...animal,id:'008',tagNumber:'008',weights:[],vaccines:[],baths:[],exit:{reason:'Venda',day:'2026-12-14',amount:3100,priceKg:10.5}};
  const {ctx,$} = setup([animal,without]);
  $('#campo-filter').value='vendido';
  ctx.updateCampo();
  $('#campo-export').onclick();
  const files = await entries(ctx.file.blob);
  assert.doesNotMatch(files['xl/worksheets/sheet1.xml'],/>007</);
  assert.match(files['xl/worksheets/sheet5.xml'],/Saída atual.*Venda.*3100.*10.5/);
  for (const i of [2,3,4]) assert.doesNotMatch(files['xl/worksheets/sheet'+i+'.xml'],/>008</);
});

test('Exportações individuais e de lotes continuam independentes do modelo de Campo',async()=>{
  const {ctx} = setup([animal]);
  const individual = await entries(ctx.animalWorkbook(animal));
  assert.match(individual['xl/worksheets/sheet1.xml'],/Histórico de manejo/);
  ctx.exportLots([{id:'001',animals:[animal]}]);
  assert.equal(ctx.file.name,'Lotes.xlsx');
  const lots = await entries(ctx.file.blob);
  assert.match(lots['xl/worksheets/sheet2.xml'],/>007</);
});

test('Campo mantém o último brinco como texto mesmo com caracteres de fórmula', async()=>{
  const {ctx} = setup([]);
  const files = await entries(ctx.campoWorkbook([animal,{...animal,tagNumber:'=1+1'}]));
  for (const n of [2,3,4]) {
    const sheet = files['xl/worksheets/sheet'+n+'.xml'];
    assert.match(sheet,/<c r="A5" [^>]*t="inlineStr"><is><t[^>]*>=1\+1<\/t>/);
    assert.doesNotMatch(sheet,/<hyperlink|<f[ >]/);
  }
});

test('Campo mostra a cor ao lado do brinco sem pesquisar o sufixo da chave', ()=>{
  const {ctx,$} = setup([animal,{...animal,id:'007 [2]',tagNumber:undefined,tagColor:'Verde'}]);
  ctx.updateCampo();
  const list = $('#campo-list').innerHTML;
  assert.match(list, /<b>Brinco 007<\/b> <small>Azul<\/small>/);
  assert.match(list, /<b>Brinco 007<\/b> <small>Verde<\/small>/);
  assert.doesNotMatch(list,/\[2\]/);
  assert.equal(ctx.campoAnimals('todos','2').length,0);
  assert.equal(ctx.animalsWithTag('007').length,2);
  assert.equal(ctx.find('007 [2]').tagColor,'Verde');
});

test('Excel distingue número e cor iguais por características em cada evento da ficha', async()=>{
  const animals = [animal,{...animal,id:'007 [2]',tagColor:'Verde'},
    {...animal,id:'007 [3]',lot:'002',breed:'Devon',sex:'M',exit:{day:'2026-12-15',reason:'Venda'}},
    {...animal,id:'007 [4]'}];
  const {ctx} = setup(animals);
  const files = await entries(ctx.campoWorkbook(animals));
  const notes = n=>files['xl/comments'+n+'.xml'];
  assert.doesNotMatch(Object.values(files).join(''),/007 \[\d+\]|hyperlink/);
  assert.doesNotMatch(notes(1),/ref="A3"|Verde/);
  assert.match(notes(1),/Registro 1 de 2/);
  assert.match(notes(1),/Registro 2 de 2/);
  for (const i of [1,2,3,4,5]) {
    assert.match(notes(i),/Lote 002 · Devon · Macho/);
    assert.match(files['xl/worksheets/sheet'+i+'.xml'], /legacyDrawing/);
  }
  for (const i of [2,3,4]) {
    assert.equal((notes(i).match(/Devon/g)||[]).length,2);
    assert.doesNotMatch(notes(i),/ref="A[45]"/);
  }
  const individual = await entries(ctx.animalWorkbook(animals[2]));
  ctx.exportLots([{id:'001',animals}]);
  const lots = await entries(ctx.file.blob);
  for (const file of [individual,lots]) {
    assert.doesNotMatch(Object.values(file).join(''),/007 \[\d+\]|Identificador da ficha/);
    assert.match(Object.values(file).join(''), /Devon/);
  }
});

test('filtrar a situação preserva a identificação do brinco na exportação', async()=>{
  const sold = {...animal,id:'007 [2]',exit:{reason:'Venda',recipient:'Comprador',day:'2026-12-15',amount:3000}};
  const {ctx,$} = setup([animal,sold]);
  $('#campo-filter').value='vendido';
  ctx.updateCampo();
  $('#campo-export').onclick();
  const files=await entries(ctx.file.blob);
  assert.match(files['xl/comments1.xml'],/Registro 2 de 2/);
  assert.match(files['xl/comments2.xml'],/Registro 2 de 2/);
  assert.match(files['xl/comments5.xml'],/Registro 2 de 2/);
  assert.doesNotMatch(files['xl/comments1.xml'],/Registro 1 de 2/);
  assert.match(files['xl/tables/table1.xml'],/ref="A1:K2"/);
});
