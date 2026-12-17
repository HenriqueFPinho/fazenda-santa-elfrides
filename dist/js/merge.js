// O plano de vínculo é calculado em memória até a confirmação do técnico.
const mergeLabels = {
  tagNumber:"Brinco", tagColor:"Cor do brinco", age:"Idade", sex:"Sexo", breed:"Raça",
  arrival:"Entrada", origin:"Origem", from:"Propriedade de Origem",
  entryPriceKg:"Preço do kg de entrada", exit:"Saída atual"
};

function mergePlan(first, second, choices) {
  const merged = withLots({...second, ...first}, [...animalLots(first), ...animalLots(second)]);
  const questions = [];
  const unique = (rows, key) => [...new Map(rows.map(r => [key(r),r])).values()];
  function choose(key, title, values, labels) {
    questions.push({key,title,labels});
    return values[choices[key] ?? 0];
  }
  function display(v) {
    if (typeof v !== "object") return String(v ?? "");
    return Object.values(v).filter(hasInfo).join(" · ");
  }
  for (const key of Object.keys(mergeLabels)) {
    const pair = [first, second].map(a => key === "tagNumber" ? animalTag(a) : a[key]);
    const [a,b] = pair;
    if (key === "tagNumber" && a !== b) {
      const owner = choose(key, mergeLabels[key], [first, second],pair);
      merged.tagNumber = animalTag(owner);
      merged.id = owner.id;
    } else if (hasInfo(a) && hasInfo(b) && JSON.stringify(a) !== JSON.stringify(b)) {
      merged[key] = choose(key, mergeLabels[key], pair, pair.map(display));
    } else if (hasInfo(a) || hasInfo(b)) merged[key] = hasInfo(a) ? a : b;
  }
  for (const kind of ["weights","vaccines"]) {
    merged[kind] = [];
    const weight = kind === "weights";
    const key = r => weight ? JSON.stringify([r.kg, r.time || ""]) : r.next || "";
    const describe = r => weight ? r.kg+" kg"+(r.time ? " · "+r.time : "") : r.name+" · Próxima dose: "+(r.next ? date(r.next) : "não informada");
    const records = new Map();
    for (const [side, animal] of [first,second].entries()) {
      for (const row of animal[kind]) {
        const group = weight ? row.day : row.day + "/" + row.name.trim().toLocaleLowerCase("pt-BR");
        if (!records.has(group)) records.set(group, [[], []]);
        records.get(group)[side].push(row);
      }
    }
    for (const [group, sides] of records) {
      if (!sides[0].length || !sides[1].length) {
        merged[kind].push(...sides[0], ...sides[1]);
        continue;
      }
      const knownDates = new Set(sides.flat().map(row => row.next).filter(Boolean));
      const next = !weight && knownDates.size === 1 ? knownDates.values().next().value : "";
      const [a,b] = sides.map(rows => unique(rows.map(row =>
        next && !row.next ? {...row, next} : row,
      ), key));
      const keysA = new Set(a.map(key)), keysB = new Set(b.map(key));
      const left = a.filter(r=>!keysB.has(key(r))), right = b.filter(r=>!keysA.has(key(r)));
      const common = a.filter(r=>keysB.has(key(r)));
      if (left.length || right.length) {
        const pair = [left,right];
        const title = (weight ? "Pesagem" : a[0].name) + " de " + date(a[0].day);
        const keep = choose(kind+group,title,pair,
          [a,b].map(rows=>rows.map(describe).join(" / ")));
        merged[kind].push(...common,...keep);
      } else merged[kind].push(...common);
    }
  }
  merged.baths = unique([...(first.baths||[]),...(second.baths||[])],r=>r.day);
  merged.movements = unique([...(first.movements||[]),...(second.movements||[])],r=>JSON.stringify(r));
  return {merged,questions};
}

function mergedDatabase(data, a, b, merged) {
  const remaining = [...merged.weights];
  const session = [];
  for (const row of data.session) {
    if (row.id !== a.id && row.id !== b.id) { session.push(row); continue; }
    const index = remaining.findIndex(w =>
      row.day === w.day && row.kg === w.kg && (!row.time || row.time === w.time));
    if (index < 0) continue;
    const [weight] = remaining.splice(index,1);
    session.push({...row,id:merged.id,time:weight.time});
  }
  return {...data, session, animals:data.animals.filter(x=>x!==b).map(x=>x===a?merged:x)};
}

function openAnimalMerge() {
  const allowed = () => signedIn && currentRole === "tecnico" && tab === "individual";
  if (!allowed()) return;
  const records = db.animals.slice();
  const snapshot = JSON.stringify(db);
  const label = animalDescription;
  const buttons = (next, back=true) => '<div class="actions"><button type="button" class="primary" id="merge-next">'+next+'</button>'+(back ? '<button type="button" id="merge-back">Voltar</button>' : '')+' <button type="button" id="merge-cancel">Cancelar</button></div>';
  let a,b,choices = {};
  function wire(back,next) {
    $("#modal-close").hidden = true;
    if (back) $("#merge-back").onclick = back;
    $("#merge-cancel").onclick = ()=>$("#modal").close();
    $("#merge-next").onclick = ()=>{if (allowed()) next();};
  }
  function select() {
    const options = selected => '<option value="">Selecione um animal</option>'+records.map((r,i)=>
      '<option value="'+i+'" '+(r===selected?'selected':'')+'>'+esc(label(r))+'</option>').join("");
    modal('<h2>Vincular cadastros</h2><label for="merge-a">Primeiro cadastro</label><select id="merge-a">'+options(a)+'</select><label for="merge-b">Segundo cadastro</label><select id="merge-b">'+options(b)+'</select><p id="merge-error" role="alert"></p>'+buttons("Comparar cadastros",false));
    wire(null,()=>{
      const left=$("#merge-a").value,right=$("#merge-b").value;
      if (!left || !right || left===right) { $("#merge-error").textContent="Selecione dois cadastros diferentes."; return; }
      if (a!==records[left] || b!==records[right]) choices={};
      a=records[left]; b=records[right]; review(0);
    });
  }
  function review(i) {
    const {merged,questions} = mergePlan(a,b,choices);
    const q = questions[i];
    if (q) {
      modal('<h2>Escolha qual registro manter</h2><p><strong>'+esc(q.title)+'</strong></p>'+
        q.labels.map((v,j)=>'<label class="merge-choice"><input type="radio" name="merge-choice" value="'+j+'" '+(choices[q.key]===j?'checked':'')+'><span>Ficha '+(j+1)+' ('+esc(label([a,b][j]))+') · '+esc(v)+'</span></label>').join("")+'<p id="merge-error" role="alert"></p>'+buttons("Continuar"));
      wire(()=>i ? review(i-1) : select(),()=>{
        const choice=$('input[name="merge-choice"]:checked');
        if (!choice) { $("#merge-error").textContent="Selecione o registro que deseja manter."; return; }
        choices[q.key]=Number(choice.value); review(i+1);
      });
      return;
    }
    modal('<h2>Confirmar vínculo</h2><p>'+esc(label(a))+'<br>'+esc(label(b))+'</p><p>As duas fichas passarão a ser uma. Brinco <b>'+esc(animalTag(merged))+'</b> · '+esc(merged.tagColor || "Cor não informada")+'</p><p>'+merged.weights.length+' pesagem(ns) · '+merged.vaccines.length+' vacinação(ões)</p>'+buttons("Confirmar vínculo"));
    wire(()=>i ? review(i-1) : select(),()=>{
      if (JSON.stringify(db)!==snapshot) { $("#modal").close(); toast("Os cadastros mudaram. Inicie o vínculo novamente."); return; }
      const before=db;
      try {
        const next=mergedDatabase(db,a,b,merged);
        validateBackup(next); db=next; save();
      } catch (error) { db=before; toast(error.message); return; }
      $("#modal").close(); render(); toast("Cadastros vinculados.");
    });
  }
  select();
}
