// Atualização local dos brincos com conferência dos vínculos antes de gravar.
function readTagFile(data) {
  if (data?.formato !== 'campo-brincos-v1' || !Array.isArray(data.registros) || !data.registros.length)
    throw Error('Selecione o arquivo JSON de brincos preparado a partir da planilha de Campo.');
  const ids = new Set();
  return data.registros.map((row, i) => {
    const {tagNumber, tagColor = '', age = '', breed = '', weights, vaccines = [], baths = []} = row || {};
    if (typeof tagNumber !== 'string' || !tagNumber.trim() || tagNumber !== tagNumber.trim().toUpperCase() ||
        (tagColor !== '' && !TAG_COLORS.includes(tagColor)) || !Array.isArray(weights) || weights.length !== 1 ||
        !Array.isArray(vaccines) || !Array.isArray(baths)) throw Error(`Dados inválidos na linha ${i+2}.`);
    let id = tagNumber;
    for (let n = 2; ids.has(id); n++) id = `${tagNumber} [${n}]`;
    ids.add(id);
    return validateAnimal({
      id, tagNumber, tagColor, age, breed,
      weights:weights.map(({day, kg}) => ({day, kg})),
      vaccines:vaccines.map(({day, name, next}) => ({day, name, next:next || ''})),
      baths:baths.map(({day}) => ({day}))
    });
  });
}

function tagWeightMatches(a, row) {
  const {day, kg} = row.weights[0];
  return a.weights.some(w => w.day === day && w.kg === kg);
}

function tagSuggestions(animals, rows) {
  // Uma pesagem sem confirmação do brinco nunca identifica sozinha um animal.
  const suggestions = rows.map(row => {
    const matches = animals.filter(a => (a.tagNumber || a.id) === row.tagNumber &&
      tagWeightMatches(a,row) && (!row.breed || !a.breed || a.breed === row.breed) &&
      (!row.age || !a.age || a.age === row.age));
    return matches.length === 1 ? matches[0] : null;
  });
  const used = new Set(), repeated = new Set();
  for (const a of suggestions) {
    if (used.has(a)) repeated.add(a);
    used.add(a);
  }
  return suggestions.map(a => repeated.has(a) ? null : a);
}

function applyTagAssignments(data, rows, selected) {
  if (!data.animals.length) return validateBackup({...data, animals:rows});
  const changes = new Map();
  selected.forEach((animal, i) => {
    if (!animal) return;
    if (!data.animals.includes(animal) || !rows[i] || changes.has(animal))
      throw Error('Cada cadastro só pode ser escolhido uma vez. Revise as seleções.');
    changes.set(animal, rows[i]);
  });
  const ids = new Set(data.animals.map(a => a.id));
  const renamed = new Map();
  const animals = data.animals.map(a => {
    const row = changes.get(a);
    if (!row) return a;
    const updated = {...a};
    if (row.tagColor) updated.tagColor = row.tagColor;
    if (row.tagNumber !== (a.tagNumber || a.id)) {
      updated.tagNumber = row.tagNumber;
      let id = row.tagNumber;
      for (let n = 2; ids.has(id); n++) id = `${row.tagNumber} [${n}]`;
      ids.add(id);
      renamed.set(a.id, id);
      updated.id = id;
    }
    return updated;
  });
  const session = data.session.map(r => renamed.has(r.id) ? {...r,id:renamed.get(r.id)} : r);
  return validateBackup({...data, animals, session});
}

async function reviewTagFile(file) {
  if (!file || !canManageAnimal()) return;
  try {
    const rows = readTagFile(JSON.parse(await file.text()));
    if (!canManageAnimal() || !$('#modal').open || !$('#tag-file') || !(await authorize())) return;
    const before = JSON.stringify(db);
    const animals = db.animals;
    const empty = !animals.length;
    const selected = tagSuggestions(animals, rows);
    const describe = a => [a.id, a.tagColor, a.breed, a.age && a.age+' meses', a.sex,
      ...animalLots(a).map(l => 'Lote '+l), a.from, a.arrival && date(a.arrival)].filter(Boolean).join(' · ');
    const source = row => [row.tagNumber,row.tagColor || 'cor em branco',row.breed,row.age && row.age+' meses',
      date(row.weights[0].day),row.weights[0].kg+' kg'].filter(Boolean).join(' · ');
    function isChange(a, row) {
      return a && ((a.tagNumber || a.id) !== row.tagNumber || (row.tagColor && a.tagColor !== row.tagColor));
    }
    function selectAnimals() {
      modal(`<h2>Atualizar brincos</h2>
        <p>${rows.length} linhas da planilha. Confira o cadastro de cada animal. Uma sugestão exige o mesmo número, peso e data. Se tiver dúvida, deixe a linha sem seleção.</p>
        <p>Apenas número e cor serão atualizados. Uma cor em branco preserva a atual.</p>
        <div id="tag-mapping"></div><p id="tag-error" role="alert"></p>
        <button type="button" class="primary" id="tag-review">Revisar alterações</button>`);
      const list = $('#tag-mapping');
      rows.forEach((row,i) => {
        const label = document.createElement('label');
        label.htmlFor = 'tag-row-'+i;
        label.textContent = `Linha ${i+2} · ${source(row)}`;
        const select = document.createElement('select');
        select.id = label.htmlFor;
        const options = [new Option('Não alterar', '')];
        const same = [], others = [];
        animals.forEach((a,j) => {
          const match = tagWeightMatches(a,row);
          const option = new Option((match ? 'Mesmo peso e data · ' : '') + describe(a), String(j));
          (match ? same : others).push(option);
        });
        select.append(...options, ...same, ...others);
        select.value = selected[i] ? String(animals.indexOf(selected[i])) : '';
        select.onchange = () => { selected[i] = select.value === '' ? null : animals[Number(select.value)]; };
        list.append(label, select);
      });
      $('#modal').scrollTop = 0;
      $('#tag-review').onclick = () => {
        try { review(); } catch (e) { $('#tag-error').textContent = e.message; }
      };
    }
    function review() {
      const next = applyTagAssignments(db,rows,selected);
      const edits = [];
      if (!empty) selected.forEach((a,i) => {
        if (isChange(a, rows[i])) edits.push(`<li>${esc(describe(a))} → <b>${esc(rows[i].tagNumber)} · ${esc(rows[i].tagColor || a.tagColor || 'sem cor')}</b> (linha ${i+2})</li>`);
      });
      const count = empty ? rows.length : edits.length;
      const summary = empty
        ? `<p>Não há animais neste aparelho. Serão cadastrados ${count} animais com as pesagens, vacinas e banhos da planilha. Confira se este é o navegador correto.</p><details><summary>Conferir animais</summary><ol>${rows.map(r=>`<li>${esc(source(r))}</li>`).join('')}</ol></details>`
        : `<p>${count} alteração(ões). ${selected.filter(a=>!a).length} linha(s) sem seleção. Os demais dados e os históricos serão preservados.</p><ul>${edits.join('')}</ul>`;
      modal(`<h2>Conferir brincos</h2>${summary}<div class="actions">${empty?'':'<button id="tag-back">Voltar</button>'}
        ${count?'<button id="tag-save" class="primary">Confirmar '+(empty?'cadastro':'alterações')+'</button>':''}</div><p id="tag-error" role="alert"></p>`);
      $('#modal').scrollTop = 0;
      if (!empty) $('#tag-back').onclick = selectAnimals;
      if (count) $('#tag-save').onclick = () => {
        if (!canManageAnimal() || !editUnlocked || !$('#modal').open) return;
        try {
          if (before !== JSON.stringify(db)) throw Error('Os dados mudaram. Reabra o arquivo e confira os vínculos.');
          persist(next);
        } catch (e) {
          $('#tag-error').textContent = storageWriteMessage(e,'Não foi possível salvar. Reabra o arquivo e tente novamente.');
          return;
        }
        db = next;
        $('#modal').close();
        render();
        toast(empty ? `${count} animais cadastrados.` : `${count} brincos atualizados.`);
      };
    }
    if (empty) review();
    else selectAnimals();
  } catch (e) {
    toast(e instanceof SyntaxError ? 'Arquivo JSON inválido.' : e.message);
  }
}
