// Consulta e administração da ficha

function weightChart(weights) {
  if (!weights.length) return "";

  const left = 89, right = 365, top = 34, bottom = 211;
  const millisecondsPerDay = 86400000;
  const days = weights.map(record => Date.parse(record.day + "T00:00:00Z") / millisecondsPerDay);
  const firstDay = days[0], dayRange = days.at(-1) - firstDay;
  const minKg = weights.reduce((lowest, {kg}) => Math.min(lowest, kg), weights[0].kg);
  const maxKg = weights.reduce((highest, {kg}) => Math.max(highest, kg), weights[0].kg);
  const constantWeight = minKg === maxKg;
  const targetStep = Math.max((maxKg - minKg || maxKg * 0.2) / 4, 0.01);
  const magnitude = 10 ** Math.floor(Math.log10(targetStep));
  const kgStep = magnitude * [1, 2, 5, 10].find(step => step >= targetStep / magnitude);
  const minTick = Math.max(0, Math.floor(minKg / kgStep) - (constantWeight ? 2 : 0));
  const maxTick = Math.ceil(maxKg / kgStep) + (constantWeight ? 2 : 0);
  const x = kg => left + (kg / kgStep - minTick) / (maxTick - minTick) * (right - left);
  const y = day => dayRange ? bottom - (day - firstDay) / dayRange * (bottom - top) : (top + bottom) / 2;
  const number = new Intl.NumberFormat("pt-BR", {maximumFractionDigits: 2});
  const intervals = Math.min(dayRange, 5);
  const dateTicks = Array.from({length: intervals + 1}, (_, i) =>
    firstDay + (intervals ? Math.round(i * dayRange / intervals) : 0),
  );
  const dateLabels = dateTicks.map(day => {
    const label = date(new Date(day * millisecondsPerDay).toISOString().slice(0, 10));
    return `<text x="${left - 9}" y="${y(day)}" text-anchor="end" dominant-baseline="middle">${label}</text>`;
  }).join("");
  const weightLabels = Array.from({length: maxTick - minTick + 1}, (_, i) => {
    const kg = (minTick + i) * kgStep;
    return `<text x="${x(kg)}" y="${bottom + 20}" text-anchor="middle">${number.format(kg)}</text>`;
  }).join("");
  const points = weights.map(({kg}, i) => ({x: x(kg), y: y(days[i])}));
  const guides = points.map(point =>
    `<path class="chart-guide" d="M${left},${point.y}H${point.x}V${bottom}"/>`,
  ).join("");
  const line = points.map(point => `${point.x},${point.y}`).join(" ");
  const markers = points.map((point, i) => `<g data-weight-point="${i}" transform="translate(${point.x},${point.y})" role="button" tabindex="0" aria-label="${weightChartLabel(weights[i])}"><circle r="13" fill="transparent"/><circle class="chart-point" r="4.5"/></g>`).join("");

  return `<div class="weight-chart">
    <svg class="chart" viewBox="0 0 400 258" role="group" aria-label="Evolução das pesagens. Peso no eixo horizontal e data no eixo vertical.">
      <g aria-hidden="true">
        ${dateLabels}${weightLabels}
        ${guides}
        <path class="chart-axes" d="M${left},${top}V${bottom}H${right}"/>
        <text class="chart-axis-label" x="${left - 9}" y="16" text-anchor="end">Data</text>
        <text class="chart-axis-label" x="${(left + right) / 2}" y="252" text-anchor="middle">Peso em Kilos</text>
        ${points.length > 1 ? `<polyline class="chart-history" points="${line}"/>` : ""}
      </g>
      ${markers}
    </svg>
    <p class="chart-reading" id="weight-chart-reading" role="status">${weightChartLabel(weights.at(-1))}</p>
  </div>`;
}

function weightChartLabel({day, kg}) {
  return `${date(day)} · ${kg.toLocaleString("pt-BR", {maximumFractionDigits: 20})} kg`;
}

function lookup(selected) {
  const search = $("#search");
  const color = $("#search-color");
  const result = $("#result");
  const tag = search.value.trim().toUpperCase();
  const candidates = tag ? animalsWithTag(tag) : [];
  const choices = tagColorChoices(candidates);
  const needsColor = choices.length > 0;
  const selectedAnimal = candidates.includes(selected) ? selected : null;
  updateTagColorSelect(color, choices, selectedAnimal ? tagColorValue(selectedAnimal) : color.value);
  const matches = needsColor
    ? candidates.filter(animal => tagColorValue(animal) === color.value)
    : candidates;
  if (!selectedAnimal && matches.length > 1) return chooseAnimal(matches, lookup);
  const a = selectedAnimal || matches[0];
  if (!a) {
    result.className = "empty";
    result.textContent = "";
    (needsColor ? color : search).focus();
    if (!tag) return toast("⚠️ Informe o brinco do animal.");
    if (!needsColor) return toast("⚠️ Animal não possui registro com este brinco.");
    if (!color.value) return toast("⚠️ Há mais de um animal com este brinco. Selecione a cor.");
    return toast("⚠️ Animal não possui registro com este brinco e esta cor.");
  }
  result.className = "";
  const w = sort(a);
  result.innerHTML =
    `${animalSheetHeader(a)}${animalSheetDetails(a, w.at(-1))}${exitSummary(a.exit)}${movementHistory(a)}${bathHistory(a)}<div class="grid"><div><h3>Histórico de pesagens</h3>${weightChart(w)}${w.map((r, i) => `<div class="row"><span>${date(r.day)}</span><b>${r.kg} kg</b><span>${i ? (r.kg - w[i - 1].kg).toFixed(1) + " kg" : "Primeiro registro"}</span></div>`).join("")}<h3>Comparar duas pesagens</h3><div class="fields"><select id="c1">${w.map((r, i) => `<option value="${i}">${date(r.day)} · ${r.kg} kg</option>`).join("")}</select><select id="c2">${w.map((r, i) => `<option value="${i}" ${i === w.length - 1 ? "selected" : ""}>${date(r.day)} · ${r.kg} kg</option>`).join("")}</select></div><p id="difference"></p></div><div><h3>Vacinas e próximas doses</h3>${a.vaccines.length ? a.vaccines.map((v) => `<div class="row"><span><b>${esc(v.name)}</b><br><span class="muted">Aplicação: ${date(v.day)}<br>Próxima: ${date(v.next)}</span></span>${vaccinationBadge(v.next)}</div>`).join("") : "<p>Sem informação de vacinação.</p>"}</div></div><div class="actions">${canManageAnimal() && !a.exit ? '<button id="exit">Registrar saída</button>' : ""}<button id="export-excel">Exportar Excel</button></div>${animalAdminActions()}`;
  if (w.length) {
    const reading = $("#weight-chart-reading");
    result.querySelectorAll("[data-weight-point]").forEach(point => {
      const showReading = () => {
        reading.textContent = weightChartLabel(w[Number(point.dataset.weightPoint)]);
      };
      point.onpointerenter = point.onfocus = point.onclick = showReading;
      point.onkeydown = event => {
        if (event.key !== "Enter" && event.key !== " ") return;
        event.preventDefault();
        showReading();
      };
    });
  }
  const compare = () =>
    ($("#difference").textContent = w.length
      ? `Variação: ${(w[$("#c2").value].kg - w[$("#c1").value].kg).toFixed(1)} kg`
      : "");
  $("#c1").onchange = $("#c2").onchange = compare;
  compare();
  $("#export-excel").onclick = () => download("Animal-"+a.id+".xlsx",animalWorkbook(a),"application/vnd.openxmlformats-officedocument.spreadsheetml.sheet");
  if ($("#delete")) $("#delete").onclick = () => confirmDeleteAnimal(a);
  if ($("#exit")) $("#exit").onclick = () => openExit(a);
  if ($("#edit-exit")) $("#edit-exit").onclick = () => openExit(a);
  if ($("#remove-exit")) $("#remove-exit").onclick = () => removeExit(a);
  if ($("#edit")) {
    $("#edit").onclick = () => editAnimal(a, updated => {
      $("#search").value = updated.tagNumber || updated.id;
      lookup(updated);
    });
  }
}

async function editAnimal(animal, onSaved, onBack) {
  if (!canManageAnimal()) return;
  if (!(await authorize())) {
    if (canManageAnimal()) onBack?.();
    return;
  }
  modal(`<h2>Editar ficha e registros</h2>
    <p>Corrija pesos, datas ou vacinas. O brinco é preservado.</p>
    <textarea id="raw" aria-label="Dados da ficha" style="width:100%;height:300px">${esc(JSON.stringify(animal, null, 2))}</textarea>
    <p id="edit-error" role="alert"></p>
    <div class="actions">
      <button type="button" id="apply">Salvar alterações</button>
      ${onBack ? '<button type="button" id="edit-back">Voltar</button>' : ""}
    </div>`);
  $("#modal").scrollTop = 0;
  if (onBack) {
    $("#modal-close").hidden = true;
    $("#edit-back").onclick = onBack;
  }
  $("#apply").onclick = () => {
    if (!canManageAnimal() || !editUnlocked) return;
    let updated;
    const previous = db;
    try {
      updated = validateAnimal(JSON.parse($("#raw").value));
      if (updated.id !== animal.id || updated.tagNumber !== animal.tagNumber)
        throw Error("O brinco não pode ser alterado.");
      db = {...db, animals: db.animals.map(item => item.id === animal.id ? updated : item)};
      save();
    } catch (error) {
      db = previous;
      $("#edit-error").textContent = error instanceof SyntaxError
        ? "Dados inválidos. Revise os campos."
        : error.message;
      return;
    }
    $("#modal").close();
    onSaved(updated);
  };
}

function confirmDeleteAnimal(a) {
  if (!canManageAnimal()) return;
  modal(
    `<h2>Excluir todas as informações?</h2><p>Deseja excluir todas as informações do animal <b>${esc(a.id)}</b>?</p><p>Serão apagados o cadastro, as pesagens, as vacinas e o registro de saída. Esta ação não pode ser desfeita pelo site.</p><div class="actions"><button id="confirm-delete-animal" class="danger-button">Excluir animal</button><button id="cancel-delete-animal">Voltar</button></div>`,
  );
  $("#modal-close").hidden = true;
  $("#cancel-delete-animal").onclick = () => $("#modal").close();
  $("#confirm-delete-animal").onclick = async () => {
    if (!canManageAnimal()) return;
    if (!(await authorize())) return;
    if (!canManageAnimal() || !editUnlocked) return;
    const previous = db;
    db = withoutAnimal(db, a.id);
    try {
      save();
    } catch (error) {
      db = previous;
      toast(storageWriteMessage(error, "Não foi possível excluir. Tente novamente."));
      return;
    }
    $("#modal").close();
    lookup();
    toast("Animal e todos os seus registros excluídos.");
  };
}

function animalEditIcon() {
  return `<svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.7"><path d="m9 3-.5 2-2 1-2-.5-2 3.5 1.5 1.5v3L2.5 15l2 3.5 2-.5 2 1 .5 2h4l.5-2 2-1 2 .5 2-3.5-1.5-1.5v-3L20 9l-2-3.5-2 .5-2-1-.5-2Z"/><circle cx="11.3" cy="12" r="3"/></svg>`;
}

function animalAdminActions() {
  if (!canManageAnimal()) return "";
  return `<div class="animal-admin-actions" aria-label="Administração do animal"><button id="edit" class="admin-icon" title="Editar ficha" aria-label="Editar ficha">${animalEditIcon()}</button><button id="delete" class="admin-icon" title="Excluir animal" aria-label="Excluir animal"><svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="M3 6h18M9 6V3h6v3M5 6l1 15h12l1-15M10 10v7M14 10v7"/></svg></button></div>`;
}

// Pacote ZIP sem compressão para leitura offline do arquivo XLSX.
function excelZip(files) {
  const encoder = new TextEncoder();
  const parts = [], directory = [];
  let offset = 0;
  function header(size) {
    const bytes = new Uint8Array(size);
    const view = new DataView(bytes.buffer);
    return {bytes, word:(i,n)=>view.setUint16(i,n,true), long:(i,n)=>view.setUint32(i,n,true)};
  }
  for (const [path,xml] of Object.entries(files)) {
    const name = encoder.encode(path), data = encoder.encode(xml);
    let crc = -1;
    for (const byte of data) {
      crc ^= byte;
      for (let i=0;i<8;i++) crc = (crc >>> 1) ^ ((crc & 1) ? 0xedb88320 : 0);
    }
    const local = header(30), central = header(46);
    local.long(0,0x04034b50); local.word(4,20); local.long(14,~crc);
    local.long(18,data.length); local.long(22,data.length); local.word(26,name.length);
    central.long(0,0x02014b50); central.word(4,20); central.word(6,20); central.long(16,~crc);
    central.long(20,data.length); central.long(24,data.length); central.word(28,name.length); central.long(42,offset);
    parts.push(local.bytes,name,data); directory.push(central.bytes,name);
    offset += local.bytes.length + name.length + data.length;
  }
  const end = header(22), count = directory.length/2;
  end.long(0,0x06054b50); end.word(8,count); end.word(10,count);
  end.long(12,directory.reduce((sum,item)=>sum+item.length,0)); end.long(16,offset);
  return new Blob([...parts,...directory,end.bytes]);
}

function animalSheets(a) {

  const day = v => v ? date(v) : '';
  const sheets = {
    Cadastro:[['Campo','Informação'],['Brinco',a.tagNumber||a.id],['Identificador da ficha',a.id],['Cor do brinco',a.tagColor],['Idade (em meses)',a.age],['Sexo',a.sex],['Raça',a.breed],['Data de entrada',day(a.arrival)],['Origem',a.origin],['Propriedade de origem',a.from],['Preço do kg de entrada (R$)',hasInfo(a.entryPriceKg)?Number(a.entryPriceKg):''],['Lotes',animalLots(a).join(', ')],['Situação',statusLabel(animalStatus(a))]],
    Pesagens:[['Data','Peso (kg)','Momento do registro'],...a.weights.map(r=>[day(r.day),r.kg,r.time])],
    Vacinas:[['Data de aplicação','Vacina','Próxima dose'],...a.vaccines.map(v=>[day(v.day),v.name,day(v.next)])],
    Banhos:[['Data do banho'],...(a.baths||[]).map(r=>[day(r.day)])],
    Movimentações:[['Evento','Data','Tipo','Motivo ou detalhe','Destinatário ou origem','Valor (R$)','Preço do kg (R$)']]
  };
  function movement(label,r) {
    if (r) sheets.Movimentações.push([label,day(r.day),r.type||r.reason,r.detail||r.transferReason||(r.type?r.reason:''),r.recipient||r.from,r.amount,r.priceKg]);
  }
  for (const m of a.movements||[]) {movement('Saída',m.exit); movement('Retorno',m.return);}
  movement('Saída atual',a.exit);
  return sheets;
}

function animalWorkbook(a) {
  const sheets = animalSheets(a);
  const day = v => v ? date(v) : '';
  const history = [
    ...a.weights.map(r => [r.day, 'Pesagem', r.kg, '', '', r.time]),
    ...(a.baths || []).map(r => [r.day, 'Banho']),
    ...a.vaccines.map(r => [r.day, 'Vacinação', '', r.name, day(r.next)])
  ].sort((left, right) => left[0].localeCompare(right[0]));
  sheets.Cadastro.push([], ['Histórico de manejo'], ['Data', 'Registro', 'Peso (kg)', 'Vacina', 'Próxima dose', 'Momento do registro']);
  for (const [when, ...details] of history) sheets.Cadastro.push([day(when), ...details]);
  if (!history.length) sheets.Cadastro.push(['Nenhuma pesagem, banho ou vacinação registrada.']);
  return workbook(sheets);
}

// Formatação extraída dos três modelos enviados pela fazenda.
const excelLayouts = {"Cadastro":{"styles":"<?xml version=\"1.0\" encoding=\"UTF-8\" standalone=\"yes\"?>\r<styleSheet xmlns=\"http://schemas.openxmlformats.org/spreadsheetml/2006/main\" xmlns:x14ac=\"http://schemas.microsoft.com/office/spreadsheetml/2009/9/ac\" xmlns:mc=\"http://schemas.openxmlformats.org/markup-compatibility/2006\"><fonts count=\"3\"><font><sz val=\"10.0\"/><color rgb=\"FF000000\"/><name val=\"Calibri\"/><scheme val=\"minor\"/></font><font><b/><color theme=\"1\"/><name val=\"Calibri\"/><scheme val=\"minor\"/></font><font><color theme=\"1\"/><name val=\"Calibri\"/><scheme val=\"minor\"/></font></fonts><fills count=\"2\"><fill><patternFill patternType=\"none\"/></fill><fill><patternFill patternType=\"lightGray\"/></fill></fills><borders count=\"13\"><border/><border><left style=\"thin\"><color rgb=\"FF000000\"/></left><right style=\"thin\"><color rgb=\"FF000000\"/></right><top style=\"thin\"><color rgb=\"FF000000\"/></top><bottom style=\"thin\"><color rgb=\"FF000000\"/></bottom></border><border><left style=\"thin\"><color rgb=\"FF000000\"/></left><right style=\"thin\"><color rgb=\"FF000000\"/></right></border><border><left style=\"thin\"><color rgb=\"FF000000\"/></left><right style=\"thin\"><color rgb=\"FF000000\"/></right><bottom style=\"thin\"><color rgb=\"FF000000\"/></bottom></border><border><left style=\"thin\"><color rgb=\"FF000000\"/></left><right style=\"thin\"><color rgb=\"FF000000\"/></right><top style=\"thin\"><color rgb=\"FF000000\"/></top></border><border><left style=\"thin\"><color rgb=\"FF000000\"/></left></border><border><right style=\"thin\"><color rgb=\"FF000000\"/></right></border><border><left style=\"thin\"><color rgb=\"FF000000\"/></left><bottom style=\"thin\"><color rgb=\"FF000000\"/></bottom></border><border><bottom style=\"thin\"><color rgb=\"FF000000\"/></bottom></border><border><left style=\"thin\"><color rgb=\"FF000000\"/></left><top style=\"thin\"><color rgb=\"FF000000\"/></top></border><border><right style=\"thin\"><color rgb=\"FF000000\"/></right><bottom style=\"thin\"><color rgb=\"FF000000\"/></bottom></border><border><top style=\"thin\"><color rgb=\"FF000000\"/></top></border><border><right style=\"thin\"><color rgb=\"FF000000\"/></right><top style=\"thin\"><color rgb=\"FF000000\"/></top></border></borders><cellStyleXfs count=\"1\"><xf borderId=\"0\" fillId=\"0\" fontId=\"0\" numFmtId=\"0\" applyAlignment=\"1\" applyFont=\"1\"/></cellStyleXfs><cellXfs count=\"20\"><xf borderId=\"0\" fillId=\"0\" fontId=\"0\" numFmtId=\"0\" xfId=\"0\" applyAlignment=\"1\" applyFont=\"1\"><alignment readingOrder=\"0\" shrinkToFit=\"0\" vertical=\"bottom\" wrapText=\"0\"/></xf><xf borderId=\"1\" fillId=\"0\" fontId=\"1\" numFmtId=\"0\" xfId=\"0\" applyBorder=\"1\" applyFont=\"1\"/><xf borderId=\"2\" fillId=\"0\" fontId=\"2\" numFmtId=\"0\" xfId=\"0\" applyBorder=\"1\" applyFont=\"1\"/><xf borderId=\"3\" fillId=\"0\" fontId=\"2\" numFmtId=\"0\" xfId=\"0\" applyBorder=\"1\" applyFont=\"1\"/><xf borderId=\"1\" fillId=\"0\" fontId=\"1\" numFmtId=\"0\" xfId=\"0\" applyAlignment=\"1\" applyBorder=\"1\" applyFont=\"1\"><alignment horizontal=\"right\"/></xf><xf borderId=\"4\" fillId=\"0\" fontId=\"2\" numFmtId=\"0\" xfId=\"0\" applyBorder=\"1\" applyFont=\"1\"/><xf borderId=\"4\" fillId=\"0\" fontId=\"2\" numFmtId=\"0\" xfId=\"0\" applyAlignment=\"1\" applyBorder=\"1\" applyFont=\"1\"><alignment horizontal=\"right\"/></xf><xf borderId=\"2\" fillId=\"0\" fontId=\"2\" numFmtId=\"0\" xfId=\"0\" applyAlignment=\"1\" applyBorder=\"1\" applyFont=\"1\"><alignment horizontal=\"right\"/></xf><xf borderId=\"5\" fillId=\"0\" fontId=\"2\" numFmtId=\"0\" xfId=\"0\" applyBorder=\"1\" applyFont=\"1\"/><xf borderId=\"0\" fillId=\"0\" fontId=\"2\" numFmtId=\"0\" xfId=\"0\" applyAlignment=\"1\" applyFont=\"1\"><alignment horizontal=\"right\"/></xf><xf borderId=\"3\" fillId=\"0\" fontId=\"2\" numFmtId=\"0\" xfId=\"0\" applyAlignment=\"1\" applyBorder=\"1\" applyFont=\"1\"><alignment horizontal=\"right\"/></xf><xf borderId=\"6\" fillId=\"0\" fontId=\"2\" numFmtId=\"0\" xfId=\"0\" applyAlignment=\"1\" applyBorder=\"1\" applyFont=\"1\"><alignment horizontal=\"right\"/></xf><xf borderId=\"7\" fillId=\"0\" fontId=\"2\" numFmtId=\"0\" xfId=\"0\" applyBorder=\"1\" applyFont=\"1\"/><xf borderId=\"8\" fillId=\"0\" fontId=\"2\" numFmtId=\"0\" xfId=\"0\" applyAlignment=\"1\" applyBorder=\"1\" applyFont=\"1\"><alignment horizontal=\"right\"/></xf><xf borderId=\"9\" fillId=\"0\" fontId=\"2\" numFmtId=\"0\" xfId=\"0\" applyBorder=\"1\" applyFont=\"1\"/><xf borderId=\"10\" fillId=\"0\" fontId=\"2\" numFmtId=\"0\" xfId=\"0\" applyAlignment=\"1\" applyBorder=\"1\" applyFont=\"1\"><alignment horizontal=\"right\"/></xf><xf borderId=\"11\" fillId=\"0\" fontId=\"2\" numFmtId=\"0\" xfId=\"0\" applyAlignment=\"1\" applyBorder=\"1\" applyFont=\"1\"><alignment horizontal=\"right\"/></xf><xf borderId=\"12\" fillId=\"0\" fontId=\"2\" numFmtId=\"0\" xfId=\"0\" applyAlignment=\"1\" applyBorder=\"1\" applyFont=\"1\"><alignment horizontal=\"right\"/></xf><xf borderId=\"8\" fillId=\"0\" fontId=\"2\" numFmtId=\"0\" xfId=\"0\" applyBorder=\"1\" applyFont=\"1\"/><xf borderId=\"10\" fillId=\"0\" fontId=\"2\" numFmtId=\"0\" xfId=\"0\" applyBorder=\"1\" applyFont=\"1\"/></cellXfs><cellStyles count=\"1\"><cellStyle xfId=\"0\" name=\"Normal\" builtinId=\"0\"/></cellStyles><dxfs count=\"0\"/></styleSheet>","theme":"<?xml version=\"1.0\" encoding=\"UTF-8\" standalone=\"yes\"?>\r<a:theme xmlns:a=\"http://schemas.openxmlformats.org/drawingml/2006/main\" xmlns:r=\"http://schemas.openxmlformats.org/officeDocument/2006/relationships\" name=\"Sheets\"><a:themeElements><a:clrScheme name=\"Sheets\"><a:dk1><a:srgbClr val=\"000000\"/></a:dk1><a:lt1><a:srgbClr val=\"FFFFFF\"/></a:lt1><a:dk2><a:srgbClr val=\"000000\"/></a:dk2><a:lt2><a:srgbClr val=\"FFFFFF\"/></a:lt2><a:accent1><a:srgbClr val=\"4F81BD\"/></a:accent1><a:accent2><a:srgbClr val=\"C0504D\"/></a:accent2><a:accent3><a:srgbClr val=\"9BBB59\"/></a:accent3><a:accent4><a:srgbClr val=\"8064A2\"/></a:accent4><a:accent5><a:srgbClr val=\"4BACC6\"/></a:accent5><a:accent6><a:srgbClr val=\"F79646\"/></a:accent6><a:hlink><a:srgbClr val=\"0000FF\"/></a:hlink><a:folHlink><a:srgbClr val=\"0000FF\"/></a:folHlink></a:clrScheme><a:fontScheme name=\"Sheets\"><a:majorFont><a:latin typeface=\"Calibri\"/><a:ea typeface=\"Calibri\"/><a:cs typeface=\"Calibri\"/></a:majorFont><a:minorFont><a:latin typeface=\"Calibri\"/><a:ea typeface=\"Calibri\"/><a:cs typeface=\"Calibri\"/></a:minorFont></a:fontScheme><a:fmtScheme name=\"Office\"><a:fillStyleLst><a:solidFill><a:schemeClr val=\"phClr\"/></a:solidFill><a:gradFill rotWithShape=\"1\"><a:gsLst><a:gs pos=\"0\"><a:schemeClr val=\"phClr\"><a:lumMod val=\"110000\"/><a:satMod val=\"105000\"/><a:tint val=\"67000\"/></a:schemeClr></a:gs><a:gs pos=\"50000\"><a:schemeClr val=\"phClr\"><a:lumMod val=\"105000\"/><a:satMod val=\"103000\"/><a:tint val=\"73000\"/></a:schemeClr></a:gs><a:gs pos=\"100000\"><a:schemeClr val=\"phClr\"><a:lumMod val=\"105000\"/><a:satMod val=\"109000\"/><a:tint val=\"81000\"/></a:schemeClr></a:gs></a:gsLst><a:lin ang=\"5400000\" scaled=\"0\"/></a:gradFill><a:gradFill rotWithShape=\"1\"><a:gsLst><a:gs pos=\"0\"><a:schemeClr val=\"phClr\"><a:satMod val=\"103000\"/><a:lumMod val=\"102000\"/><a:tint val=\"94000\"/></a:schemeClr></a:gs><a:gs pos=\"50000\"><a:schemeClr val=\"phClr\"><a:satMod val=\"110000\"/><a:lumMod val=\"100000\"/><a:shade val=\"100000\"/></a:schemeClr></a:gs><a:gs pos=\"100000\"><a:schemeClr val=\"phClr\"><a:lumMod val=\"99000\"/><a:satMod val=\"120000\"/><a:shade val=\"78000\"/></a:schemeClr></a:gs></a:gsLst><a:lin ang=\"5400000\" scaled=\"0\"/></a:gradFill></a:fillStyleLst><a:lnStyleLst><a:ln w=\"6350\" cap=\"flat\" cmpd=\"sng\" algn=\"ctr\"><a:solidFill><a:schemeClr val=\"phClr\"/></a:solidFill><a:prstDash val=\"solid\"/><a:miter lim=\"800000\"/></a:ln><a:ln w=\"12700\" cap=\"flat\" cmpd=\"sng\" algn=\"ctr\"><a:solidFill><a:schemeClr val=\"phClr\"/></a:solidFill><a:prstDash val=\"solid\"/><a:miter lim=\"800000\"/></a:ln><a:ln w=\"19050\" cap=\"flat\" cmpd=\"sng\" algn=\"ctr\"><a:solidFill><a:schemeClr val=\"phClr\"/></a:solidFill><a:prstDash val=\"solid\"/><a:miter lim=\"800000\"/></a:ln></a:lnStyleLst><a:effectStyleLst><a:effectStyle><a:effectLst/></a:effectStyle><a:effectStyle><a:effectLst/></a:effectStyle><a:effectStyle><a:effectLst><a:outerShdw blurRad=\"57150\" dist=\"19050\" dir=\"5400000\" algn=\"ctr\" rotWithShape=\"0\"><a:srgbClr val=\"000000\"><a:alpha val=\"63000\"/></a:srgbClr></a:outerShdw></a:effectLst></a:effectStyle></a:effectStyleLst><a:bgFillStyleLst><a:solidFill><a:schemeClr val=\"phClr\"/></a:solidFill><a:solidFill><a:schemeClr val=\"phClr\"><a:tint val=\"95000\"/><a:satMod val=\"170000\"/></a:schemeClr></a:solidFill><a:gradFill rotWithShape=\"1\"><a:gsLst><a:gs pos=\"0\"><a:schemeClr val=\"phClr\"><a:tint val=\"93000\"/><a:satMod val=\"150000\"/><a:shade val=\"98000\"/><a:lumMod val=\"102000\"/></a:schemeClr></a:gs><a:gs pos=\"50000\"><a:schemeClr val=\"phClr\"><a:tint val=\"98000\"/><a:satMod val=\"130000\"/><a:shade val=\"90000\"/><a:lumMod val=\"103000\"/></a:schemeClr></a:gs><a:gs pos=\"100000\"><a:schemeClr val=\"phClr\"><a:shade val=\"63000\"/><a:satMod val=\"120000\"/></a:schemeClr></a:gs></a:gsLst><a:lin ang=\"5400000\" scaled=\"0\"/></a:gradFill></a:bgFillStyleLst></a:fmtScheme></a:themeElements></a:theme>","sheets":{"Cadastro":{"layout":"<sheetViews><sheetView showGridLines=\"0\" workbookViewId=\"0\"/></sheetViews><sheetFormatPr customHeight=\"1\" defaultColWidth=\"14.43\" defaultRowHeight=\"15.0\"/><cols><col customWidth=\"1\" min=\"1\" max=\"1\" width=\"29.0\"/><col customWidth=\"1\" min=\"2\" max=\"2\" width=\"24.0\"/><col customWidth=\"1\" min=\"3\" max=\"3\" width=\"14.0\"/><col customWidth=\"1\" min=\"4\" max=\"4\" width=\"27.0\"/><col customWidth=\"1\" min=\"5\" max=\"5\" width=\"14.0\"/><col customWidth=\"1\" min=\"6\" max=\"6\" width=\"26.0\"/></cols>","prefix":[[1,4],[5,6],[2,7],[2,7],[2,7],[2,7],[2,7],[2,7],[2,7],[2,7],[2,7],[2,7],[3,10],[],[1],[1,4,4,4,4,4]],"first":[14,16,16,16,16,17],"body":[8,9,9,9,9,11],"last":[12,13,13,13,13,15]},"Pesagens":{"layout":"<sheetViews><sheetView showGridLines=\"0\" workbookViewId=\"0\"/></sheetViews><sheetFormatPr customHeight=\"1\" defaultColWidth=\"14.43\" defaultRowHeight=\"15.0\"/><cols><col customWidth=\"1\" min=\"1\" max=\"2\" width=\"14.0\"/><col customWidth=\"1\" min=\"3\" max=\"3\" width=\"26.0\"/></cols>","prefix":[[1,4,4]],"first":[8,9,11],"body":[8,9,11],"last":[12,13,15]},"Vacinas":{"layout":"<sheetViews><sheetView showGridLines=\"0\" workbookViewId=\"0\"/></sheetViews><sheetFormatPr customHeight=\"1\" defaultColWidth=\"14.43\" defaultRowHeight=\"15.0\"/><cols><col customWidth=\"1\" min=\"1\" max=\"1\" width=\"19.0\"/><col customWidth=\"1\" min=\"2\" max=\"2\" width=\"27.0\"/><col customWidth=\"1\" min=\"3\" max=\"3\" width=\"14.0\"/></cols>","prefix":[[1,4,4]],"first":[8,9,11],"body":[8,9,11],"last":[12,13,15]},"Banhos":{"layout":"<sheetViews><sheetView showGridLines=\"0\" workbookViewId=\"0\"/></sheetViews><sheetFormatPr customHeight=\"1\" defaultColWidth=\"14.43\" defaultRowHeight=\"15.0\"/><cols><col customWidth=\"1\" min=\"1\" max=\"1\" width=\"15.0\"/></cols>","prefix":[[1]],"first":[2],"body":[2],"last":[3]},"Movimentações":{"layout":"<sheetViews><sheetView showGridLines=\"0\" workbookViewId=\"0\"/></sheetViews><sheetFormatPr customHeight=\"1\" defaultColWidth=\"14.43\" defaultRowHeight=\"15.0\"/><cols><col customWidth=\"1\" min=\"1\" max=\"3\" width=\"14.0\"/><col customWidth=\"1\" min=\"4\" max=\"4\" width=\"19.0\"/><col customWidth=\"1\" min=\"5\" max=\"5\" width=\"24.0\"/><col customWidth=\"1\" min=\"6\" max=\"6\" width=\"14.0\"/><col customWidth=\"1\" min=\"7\" max=\"7\" width=\"18.0\"/></cols>","prefix":[[1,4,4,4,4,4,4]],"first":[12,18,18,18,18,18,19],"body":[12,18,18,18,18,18,19],"last":[12,18,18,18,18,18,19]}}},"Animais":{"styles":"<?xml version=\"1.0\" encoding=\"UTF-8\" standalone=\"yes\"?>\r<styleSheet xmlns=\"http://schemas.openxmlformats.org/spreadsheetml/2006/main\" xmlns:x14ac=\"http://schemas.microsoft.com/office/spreadsheetml/2009/9/ac\" xmlns:mc=\"http://schemas.openxmlformats.org/markup-compatibility/2006\"><fonts count=\"3\"><font><sz val=\"10.0\"/><color rgb=\"FF000000\"/><name val=\"Calibri\"/><scheme val=\"minor\"/></font><font><b/><color theme=\"1\"/><name val=\"Calibri\"/><scheme val=\"minor\"/></font><font><color theme=\"1\"/><name val=\"Calibri\"/><scheme val=\"minor\"/></font></fonts><fills count=\"2\"><fill><patternFill patternType=\"none\"/></fill><fill><patternFill patternType=\"lightGray\"/></fill></fills><borders count=\"7\"><border/><border><left style=\"thin\"><color rgb=\"FF000000\"/></left><right style=\"thin\"><color rgb=\"FF000000\"/></right><top style=\"thin\"><color rgb=\"FF000000\"/></top><bottom style=\"thin\"><color rgb=\"FF000000\"/></bottom></border><border><left style=\"thin\"><color rgb=\"FF000000\"/></left></border><border><right style=\"thin\"><color rgb=\"FF000000\"/></right></border><border><left style=\"thin\"><color rgb=\"FF000000\"/></left><bottom style=\"thin\"><color rgb=\"FF000000\"/></bottom></border><border><right style=\"thin\"><color rgb=\"FF000000\"/></right><bottom style=\"thin\"><color rgb=\"FF000000\"/></bottom></border><border><bottom style=\"thin\"><color rgb=\"FF000000\"/></bottom></border></borders><cellStyleXfs count=\"1\"><xf borderId=\"0\" fillId=\"0\" fontId=\"0\" numFmtId=\"0\" applyAlignment=\"1\" applyFont=\"1\"/></cellStyleXfs><cellXfs count=\"11\"><xf borderId=\"0\" fillId=\"0\" fontId=\"0\" numFmtId=\"0\" xfId=\"0\" applyAlignment=\"1\" applyFont=\"1\"><alignment readingOrder=\"0\" shrinkToFit=\"0\" vertical=\"bottom\" wrapText=\"0\"/></xf><xf borderId=\"1\" fillId=\"0\" fontId=\"1\" numFmtId=\"0\" xfId=\"0\" applyBorder=\"1\" applyFont=\"1\"/><xf borderId=\"1\" fillId=\"0\" fontId=\"1\" numFmtId=\"0\" xfId=\"0\" applyAlignment=\"1\" applyBorder=\"1\" applyFont=\"1\"><alignment horizontal=\"right\"/></xf><xf borderId=\"2\" fillId=\"0\" fontId=\"2\" numFmtId=\"0\" xfId=\"0\" applyBorder=\"1\" applyFont=\"1\"/><xf borderId=\"0\" fillId=\"0\" fontId=\"2\" numFmtId=\"0\" xfId=\"0\" applyFont=\"1\"/><xf borderId=\"0\" fillId=\"0\" fontId=\"2\" numFmtId=\"0\" xfId=\"0\" applyAlignment=\"1\" applyFont=\"1\"><alignment horizontal=\"right\"/></xf><xf borderId=\"3\" fillId=\"0\" fontId=\"2\" numFmtId=\"0\" xfId=\"0\" applyAlignment=\"1\" applyBorder=\"1\" applyFont=\"1\"><alignment horizontal=\"right\"/></xf><xf borderId=\"4\" fillId=\"0\" fontId=\"2\" numFmtId=\"0\" xfId=\"0\" applyBorder=\"1\" applyFont=\"1\"/><xf borderId=\"5\" fillId=\"0\" fontId=\"2\" numFmtId=\"0\" xfId=\"0\" applyAlignment=\"1\" applyBorder=\"1\" applyFont=\"1\"><alignment horizontal=\"right\"/></xf><xf borderId=\"6\" fillId=\"0\" fontId=\"2\" numFmtId=\"0\" xfId=\"0\" applyBorder=\"1\" applyFont=\"1\"/><xf borderId=\"6\" fillId=\"0\" fontId=\"2\" numFmtId=\"0\" xfId=\"0\" applyAlignment=\"1\" applyBorder=\"1\" applyFont=\"1\"><alignment horizontal=\"right\"/></xf></cellXfs><cellStyles count=\"1\"><cellStyle xfId=\"0\" name=\"Normal\" builtinId=\"0\"/></cellStyles><dxfs count=\"0\"/></styleSheet>","theme":"<?xml version=\"1.0\" encoding=\"UTF-8\" standalone=\"yes\"?>\r<a:theme xmlns:a=\"http://schemas.openxmlformats.org/drawingml/2006/main\" xmlns:r=\"http://schemas.openxmlformats.org/officeDocument/2006/relationships\" name=\"Sheets\"><a:themeElements><a:clrScheme name=\"Sheets\"><a:dk1><a:srgbClr val=\"000000\"/></a:dk1><a:lt1><a:srgbClr val=\"FFFFFF\"/></a:lt1><a:dk2><a:srgbClr val=\"000000\"/></a:dk2><a:lt2><a:srgbClr val=\"FFFFFF\"/></a:lt2><a:accent1><a:srgbClr val=\"4F81BD\"/></a:accent1><a:accent2><a:srgbClr val=\"C0504D\"/></a:accent2><a:accent3><a:srgbClr val=\"9BBB59\"/></a:accent3><a:accent4><a:srgbClr val=\"8064A2\"/></a:accent4><a:accent5><a:srgbClr val=\"4BACC6\"/></a:accent5><a:accent6><a:srgbClr val=\"F79646\"/></a:accent6><a:hlink><a:srgbClr val=\"0000FF\"/></a:hlink><a:folHlink><a:srgbClr val=\"0000FF\"/></a:folHlink></a:clrScheme><a:fontScheme name=\"Sheets\"><a:majorFont><a:latin typeface=\"Calibri\"/><a:ea typeface=\"Calibri\"/><a:cs typeface=\"Calibri\"/></a:majorFont><a:minorFont><a:latin typeface=\"Calibri\"/><a:ea typeface=\"Calibri\"/><a:cs typeface=\"Calibri\"/></a:minorFont></a:fontScheme><a:fmtScheme name=\"Office\"><a:fillStyleLst><a:solidFill><a:schemeClr val=\"phClr\"/></a:solidFill><a:gradFill rotWithShape=\"1\"><a:gsLst><a:gs pos=\"0\"><a:schemeClr val=\"phClr\"><a:lumMod val=\"110000\"/><a:satMod val=\"105000\"/><a:tint val=\"67000\"/></a:schemeClr></a:gs><a:gs pos=\"50000\"><a:schemeClr val=\"phClr\"><a:lumMod val=\"105000\"/><a:satMod val=\"103000\"/><a:tint val=\"73000\"/></a:schemeClr></a:gs><a:gs pos=\"100000\"><a:schemeClr val=\"phClr\"><a:lumMod val=\"105000\"/><a:satMod val=\"109000\"/><a:tint val=\"81000\"/></a:schemeClr></a:gs></a:gsLst><a:lin ang=\"5400000\" scaled=\"0\"/></a:gradFill><a:gradFill rotWithShape=\"1\"><a:gsLst><a:gs pos=\"0\"><a:schemeClr val=\"phClr\"><a:satMod val=\"103000\"/><a:lumMod val=\"102000\"/><a:tint val=\"94000\"/></a:schemeClr></a:gs><a:gs pos=\"50000\"><a:schemeClr val=\"phClr\"><a:satMod val=\"110000\"/><a:lumMod val=\"100000\"/><a:shade val=\"100000\"/></a:schemeClr></a:gs><a:gs pos=\"100000\"><a:schemeClr val=\"phClr\"><a:lumMod val=\"99000\"/><a:satMod val=\"120000\"/><a:shade val=\"78000\"/></a:schemeClr></a:gs></a:gsLst><a:lin ang=\"5400000\" scaled=\"0\"/></a:gradFill></a:fillStyleLst><a:lnStyleLst><a:ln w=\"6350\" cap=\"flat\" cmpd=\"sng\" algn=\"ctr\"><a:solidFill><a:schemeClr val=\"phClr\"/></a:solidFill><a:prstDash val=\"solid\"/><a:miter lim=\"800000\"/></a:ln><a:ln w=\"12700\" cap=\"flat\" cmpd=\"sng\" algn=\"ctr\"><a:solidFill><a:schemeClr val=\"phClr\"/></a:solidFill><a:prstDash val=\"solid\"/><a:miter lim=\"800000\"/></a:ln><a:ln w=\"19050\" cap=\"flat\" cmpd=\"sng\" algn=\"ctr\"><a:solidFill><a:schemeClr val=\"phClr\"/></a:solidFill><a:prstDash val=\"solid\"/><a:miter lim=\"800000\"/></a:ln></a:lnStyleLst><a:effectStyleLst><a:effectStyle><a:effectLst/></a:effectStyle><a:effectStyle><a:effectLst/></a:effectStyle><a:effectStyle><a:effectLst><a:outerShdw blurRad=\"57150\" dist=\"19050\" dir=\"5400000\" algn=\"ctr\" rotWithShape=\"0\"><a:srgbClr val=\"000000\"><a:alpha val=\"63000\"/></a:srgbClr></a:outerShdw></a:effectLst></a:effectStyle></a:effectStyleLst><a:bgFillStyleLst><a:solidFill><a:schemeClr val=\"phClr\"/></a:solidFill><a:solidFill><a:schemeClr val=\"phClr\"><a:tint val=\"95000\"/><a:satMod val=\"170000\"/></a:schemeClr></a:solidFill><a:gradFill rotWithShape=\"1\"><a:gsLst><a:gs pos=\"0\"><a:schemeClr val=\"phClr\"><a:tint val=\"93000\"/><a:satMod val=\"150000\"/><a:shade val=\"98000\"/><a:lumMod val=\"102000\"/></a:schemeClr></a:gs><a:gs pos=\"50000\"><a:schemeClr val=\"phClr\"><a:tint val=\"98000\"/><a:satMod val=\"130000\"/><a:shade val=\"90000\"/><a:lumMod val=\"103000\"/></a:schemeClr></a:gs><a:gs pos=\"100000\"><a:schemeClr val=\"phClr\"><a:shade val=\"63000\"/><a:satMod val=\"120000\"/></a:schemeClr></a:gs></a:gsLst><a:lin ang=\"5400000\" scaled=\"0\"/></a:gradFill></a:bgFillStyleLst></a:fmtScheme></a:themeElements></a:theme>","sheets":{"Animais":{"layout":"<sheetViews><sheetView showGridLines=\"0\" workbookViewId=\"0\"/></sheetViews><sheetFormatPr customHeight=\"1\" defaultColWidth=\"14.43\" defaultRowHeight=\"15.0\"/><cols><col customWidth=\"1\" min=\"1\" max=\"1\" width=\"14.0\"/><col customWidth=\"1\" min=\"2\" max=\"2\" width=\"24.0\"/><col customWidth=\"1\" min=\"3\" max=\"3\" width=\"15.0\"/><col customWidth=\"1\" min=\"4\" max=\"4\" width=\"18.0\"/><col customWidth=\"1\" min=\"5\" max=\"5\" width=\"14.0\"/><col customWidth=\"1\" min=\"6\" max=\"6\" width=\"16.0\"/><col customWidth=\"1\" min=\"7\" max=\"8\" width=\"17.0\"/><col customWidth=\"1\" min=\"9\" max=\"9\" width=\"24.0\"/><col customWidth=\"1\" min=\"10\" max=\"10\" width=\"29.0\"/><col customWidth=\"1\" min=\"11\" max=\"12\" width=\"14.0\"/></cols>","prefix":[[1,1,1,2,2,2,2,2,2,2,2,2]],"first":[3,4,4,5,5,5,5,5,5,5,5,6],"body":[3,4,4,5,5,5,5,5,5,5,5,6],"last":[7,9,9,10,10,10,10,10,10,10,10,8]},"Pesagens":{"layout":"<sheetViews><sheetView showGridLines=\"0\" workbookViewId=\"0\"/></sheetViews><sheetFormatPr customHeight=\"1\" defaultColWidth=\"14.43\" defaultRowHeight=\"15.0\"/><cols><col customWidth=\"1\" min=\"1\" max=\"1\" width=\"24.0\"/><col customWidth=\"1\" min=\"2\" max=\"3\" width=\"14.0\"/><col customWidth=\"1\" min=\"4\" max=\"4\" width=\"26.0\"/></cols>","prefix":[[1,2,2,2]],"first":[3,5,5,6],"body":[3,5,5,6],"last":[7,10,10,8]},"Vacinas":{"layout":"<sheetViews><sheetView showGridLines=\"0\" workbookViewId=\"0\"/></sheetViews><sheetFormatPr customHeight=\"1\" defaultColWidth=\"14.43\" defaultRowHeight=\"15.0\"/><cols><col customWidth=\"1\" min=\"1\" max=\"1\" width=\"24.0\"/><col customWidth=\"1\" min=\"2\" max=\"2\" width=\"19.0\"/><col customWidth=\"1\" min=\"3\" max=\"3\" width=\"27.0\"/><col customWidth=\"1\" min=\"4\" max=\"4\" width=\"14.0\"/></cols>","prefix":[[1,1,2,2]],"first":[3,4,5,6],"body":[3,4,5,6],"last":[7,9,10,8]},"Banhos":{"layout":"<sheetViews><sheetView showGridLines=\"0\" workbookViewId=\"0\"/></sheetViews><sheetFormatPr customHeight=\"1\" defaultColWidth=\"14.43\" defaultRowHeight=\"15.0\"/><cols><col customWidth=\"1\" min=\"1\" max=\"1\" width=\"24.0\"/><col customWidth=\"1\" min=\"2\" max=\"2\" width=\"15.0\"/></cols>","prefix":[[1,2]],"first":[3,6],"body":[3,6],"last":[7,8]},"Movimentações":{"layout":"<sheetViews><sheetView showGridLines=\"0\" workbookViewId=\"0\"/></sheetViews><sheetFormatPr customHeight=\"1\" defaultColWidth=\"14.43\" defaultRowHeight=\"15.0\"/><cols><col customWidth=\"1\" min=\"1\" max=\"1\" width=\"24.0\"/><col customWidth=\"1\" min=\"2\" max=\"3\" width=\"14.0\"/><col customWidth=\"1\" min=\"4\" max=\"4\" width=\"15.0\"/><col customWidth=\"1\" min=\"5\" max=\"5\" width=\"34.0\"/><col customWidth=\"1\" min=\"6\" max=\"6\" width=\"33.0\"/><col customWidth=\"1\" min=\"7\" max=\"7\" width=\"14.0\"/><col customWidth=\"1\" min=\"8\" max=\"8\" width=\"18.0\"/></cols>","prefix":[[1,1,1,2,2,2,2,2]],"first":[3,4,4,5,5,5,5,6],"body":[3,4,4,5,5,5,5,6],"last":[7,9,9,10,10,10,10,8]}}},"Lotes":{"styles":"<?xml version=\"1.0\" encoding=\"UTF-8\" standalone=\"yes\"?>\r<styleSheet xmlns=\"http://schemas.openxmlformats.org/spreadsheetml/2006/main\" xmlns:x14ac=\"http://schemas.microsoft.com/office/spreadsheetml/2009/9/ac\" xmlns:mc=\"http://schemas.openxmlformats.org/markup-compatibility/2006\"><fonts count=\"3\"><font><sz val=\"10.0\"/><color rgb=\"FF000000\"/><name val=\"Calibri\"/><scheme val=\"minor\"/></font><font><b/><color theme=\"1\"/><name val=\"Calibri\"/><scheme val=\"minor\"/></font><font><color theme=\"1\"/><name val=\"Calibri\"/><scheme val=\"minor\"/></font></fonts><fills count=\"2\"><fill><patternFill patternType=\"none\"/></fill><fill><patternFill patternType=\"lightGray\"/></fill></fills><borders count=\"7\"><border/><border><left style=\"thin\"><color rgb=\"FF000000\"/></left><right style=\"thin\"><color rgb=\"FF000000\"/></right><top style=\"thin\"><color rgb=\"FF000000\"/></top><bottom style=\"thin\"><color rgb=\"FF000000\"/></bottom></border><border><left style=\"thin\"><color rgb=\"FF000000\"/></left></border><border><right style=\"thin\"><color rgb=\"FF000000\"/></right></border><border><left style=\"thin\"><color rgb=\"FF000000\"/></left><bottom style=\"thin\"><color rgb=\"FF000000\"/></bottom></border><border><bottom style=\"thin\"><color rgb=\"FF000000\"/></bottom></border><border><right style=\"thin\"><color rgb=\"FF000000\"/></right><bottom style=\"thin\"><color rgb=\"FF000000\"/></bottom></border></borders><cellStyleXfs count=\"1\"><xf borderId=\"0\" fillId=\"0\" fontId=\"0\" numFmtId=\"0\" applyAlignment=\"1\" applyFont=\"1\"/></cellStyleXfs><cellXfs count=\"11\"><xf borderId=\"0\" fillId=\"0\" fontId=\"0\" numFmtId=\"0\" xfId=\"0\" applyAlignment=\"1\" applyFont=\"1\"><alignment readingOrder=\"0\" shrinkToFit=\"0\" vertical=\"bottom\" wrapText=\"0\"/></xf><xf borderId=\"1\" fillId=\"0\" fontId=\"1\" numFmtId=\"0\" xfId=\"0\" applyBorder=\"1\" applyFont=\"1\"/><xf borderId=\"1\" fillId=\"0\" fontId=\"1\" numFmtId=\"0\" xfId=\"0\" applyAlignment=\"1\" applyBorder=\"1\" applyFont=\"1\"><alignment horizontal=\"right\"/></xf><xf borderId=\"2\" fillId=\"0\" fontId=\"2\" numFmtId=\"0\" xfId=\"0\" applyBorder=\"1\" applyFont=\"1\"/><xf borderId=\"0\" fillId=\"0\" fontId=\"2\" numFmtId=\"0\" xfId=\"0\" applyAlignment=\"1\" applyFont=\"1\"><alignment horizontal=\"right\"/></xf><xf borderId=\"0\" fillId=\"0\" fontId=\"2\" numFmtId=\"0\" xfId=\"0\" applyFont=\"1\"/><xf borderId=\"3\" fillId=\"0\" fontId=\"2\" numFmtId=\"0\" xfId=\"0\" applyAlignment=\"1\" applyBorder=\"1\" applyFont=\"1\"><alignment horizontal=\"right\"/></xf><xf borderId=\"4\" fillId=\"0\" fontId=\"2\" numFmtId=\"0\" xfId=\"0\" applyBorder=\"1\" applyFont=\"1\"/><xf borderId=\"5\" fillId=\"0\" fontId=\"2\" numFmtId=\"0\" xfId=\"0\" applyAlignment=\"1\" applyBorder=\"1\" applyFont=\"1\"><alignment horizontal=\"right\"/></xf><xf borderId=\"6\" fillId=\"0\" fontId=\"2\" numFmtId=\"0\" xfId=\"0\" applyAlignment=\"1\" applyBorder=\"1\" applyFont=\"1\"><alignment horizontal=\"right\"/></xf><xf borderId=\"5\" fillId=\"0\" fontId=\"2\" numFmtId=\"0\" xfId=\"0\" applyBorder=\"1\" applyFont=\"1\"/></cellXfs><cellStyles count=\"1\"><cellStyle xfId=\"0\" name=\"Normal\" builtinId=\"0\"/></cellStyles><dxfs count=\"0\"/></styleSheet>","theme":"<?xml version=\"1.0\" encoding=\"UTF-8\" standalone=\"yes\"?>\r<a:theme xmlns:a=\"http://schemas.openxmlformats.org/drawingml/2006/main\" xmlns:r=\"http://schemas.openxmlformats.org/officeDocument/2006/relationships\" name=\"Sheets\"><a:themeElements><a:clrScheme name=\"Sheets\"><a:dk1><a:srgbClr val=\"000000\"/></a:dk1><a:lt1><a:srgbClr val=\"FFFFFF\"/></a:lt1><a:dk2><a:srgbClr val=\"000000\"/></a:dk2><a:lt2><a:srgbClr val=\"FFFFFF\"/></a:lt2><a:accent1><a:srgbClr val=\"4F81BD\"/></a:accent1><a:accent2><a:srgbClr val=\"C0504D\"/></a:accent2><a:accent3><a:srgbClr val=\"9BBB59\"/></a:accent3><a:accent4><a:srgbClr val=\"8064A2\"/></a:accent4><a:accent5><a:srgbClr val=\"4BACC6\"/></a:accent5><a:accent6><a:srgbClr val=\"F79646\"/></a:accent6><a:hlink><a:srgbClr val=\"0000FF\"/></a:hlink><a:folHlink><a:srgbClr val=\"0000FF\"/></a:folHlink></a:clrScheme><a:fontScheme name=\"Sheets\"><a:majorFont><a:latin typeface=\"Calibri\"/><a:ea typeface=\"Calibri\"/><a:cs typeface=\"Calibri\"/></a:majorFont><a:minorFont><a:latin typeface=\"Calibri\"/><a:ea typeface=\"Calibri\"/><a:cs typeface=\"Calibri\"/></a:minorFont></a:fontScheme><a:fmtScheme name=\"Office\"><a:fillStyleLst><a:solidFill><a:schemeClr val=\"phClr\"/></a:solidFill><a:gradFill rotWithShape=\"1\"><a:gsLst><a:gs pos=\"0\"><a:schemeClr val=\"phClr\"><a:lumMod val=\"110000\"/><a:satMod val=\"105000\"/><a:tint val=\"67000\"/></a:schemeClr></a:gs><a:gs pos=\"50000\"><a:schemeClr val=\"phClr\"><a:lumMod val=\"105000\"/><a:satMod val=\"103000\"/><a:tint val=\"73000\"/></a:schemeClr></a:gs><a:gs pos=\"100000\"><a:schemeClr val=\"phClr\"><a:lumMod val=\"105000\"/><a:satMod val=\"109000\"/><a:tint val=\"81000\"/></a:schemeClr></a:gs></a:gsLst><a:lin ang=\"5400000\" scaled=\"0\"/></a:gradFill><a:gradFill rotWithShape=\"1\"><a:gsLst><a:gs pos=\"0\"><a:schemeClr val=\"phClr\"><a:satMod val=\"103000\"/><a:lumMod val=\"102000\"/><a:tint val=\"94000\"/></a:schemeClr></a:gs><a:gs pos=\"50000\"><a:schemeClr val=\"phClr\"><a:satMod val=\"110000\"/><a:lumMod val=\"100000\"/><a:shade val=\"100000\"/></a:schemeClr></a:gs><a:gs pos=\"100000\"><a:schemeClr val=\"phClr\"><a:lumMod val=\"99000\"/><a:satMod val=\"120000\"/><a:shade val=\"78000\"/></a:schemeClr></a:gs></a:gsLst><a:lin ang=\"5400000\" scaled=\"0\"/></a:gradFill></a:fillStyleLst><a:lnStyleLst><a:ln w=\"6350\" cap=\"flat\" cmpd=\"sng\" algn=\"ctr\"><a:solidFill><a:schemeClr val=\"phClr\"/></a:solidFill><a:prstDash val=\"solid\"/><a:miter lim=\"800000\"/></a:ln><a:ln w=\"12700\" cap=\"flat\" cmpd=\"sng\" algn=\"ctr\"><a:solidFill><a:schemeClr val=\"phClr\"/></a:solidFill><a:prstDash val=\"solid\"/><a:miter lim=\"800000\"/></a:ln><a:ln w=\"19050\" cap=\"flat\" cmpd=\"sng\" algn=\"ctr\"><a:solidFill><a:schemeClr val=\"phClr\"/></a:solidFill><a:prstDash val=\"solid\"/><a:miter lim=\"800000\"/></a:ln></a:lnStyleLst><a:effectStyleLst><a:effectStyle><a:effectLst/></a:effectStyle><a:effectStyle><a:effectLst/></a:effectStyle><a:effectStyle><a:effectLst><a:outerShdw blurRad=\"57150\" dist=\"19050\" dir=\"5400000\" algn=\"ctr\" rotWithShape=\"0\"><a:srgbClr val=\"000000\"><a:alpha val=\"63000\"/></a:srgbClr></a:outerShdw></a:effectLst></a:effectStyle></a:effectStyleLst><a:bgFillStyleLst><a:solidFill><a:schemeClr val=\"phClr\"/></a:solidFill><a:solidFill><a:schemeClr val=\"phClr\"><a:tint val=\"95000\"/><a:satMod val=\"170000\"/></a:schemeClr></a:solidFill><a:gradFill rotWithShape=\"1\"><a:gsLst><a:gs pos=\"0\"><a:schemeClr val=\"phClr\"><a:tint val=\"93000\"/><a:satMod val=\"150000\"/><a:shade val=\"98000\"/><a:lumMod val=\"102000\"/></a:schemeClr></a:gs><a:gs pos=\"50000\"><a:schemeClr val=\"phClr\"><a:tint val=\"98000\"/><a:satMod val=\"130000\"/><a:shade val=\"90000\"/><a:lumMod val=\"103000\"/></a:schemeClr></a:gs><a:gs pos=\"100000\"><a:schemeClr val=\"phClr\"><a:shade val=\"63000\"/><a:satMod val=\"120000\"/></a:schemeClr></a:gs></a:gsLst><a:lin ang=\"5400000\" scaled=\"0\"/></a:gradFill></a:bgFillStyleLst></a:fmtScheme></a:themeElements></a:theme>","sheets":{"Lotes":{"layout":"<sheetViews><sheetView showGridLines=\"0\" workbookViewId=\"0\"/></sheetViews><sheetFormatPr customHeight=\"1\" defaultColWidth=\"14.43\" defaultRowHeight=\"15.0\"/><cols><col customWidth=\"1\" min=\"1\" max=\"1\" width=\"14.0\"/><col customWidth=\"1\" min=\"2\" max=\"2\" width=\"17.0\"/><col customWidth=\"1\" min=\"3\" max=\"3\" width=\"27.0\"/><col customWidth=\"1\" min=\"4\" max=\"4\" width=\"14.0\"/><col customWidth=\"1\" min=\"5\" max=\"5\" width=\"18.0\"/><col customWidth=\"1\" min=\"6\" max=\"6\" width=\"19.0\"/><col customWidth=\"1\" min=\"7\" max=\"7\" width=\"46.0\"/><col customWidth=\"1\" min=\"8\" max=\"8\" width=\"27.0\"/><col customWidth=\"1\" min=\"9\" max=\"9\" width=\"21.0\"/><col customWidth=\"1\" min=\"10\" max=\"10\" width=\"23.0\"/></cols>","prefix":[[1,2,2,2,2,2,2,2,2,2]],"first":[3,4,4,4,4,4,4,4,4,6],"body":[3,4,4,4,4,4,4,4,4,6],"last":[7,8,8,8,8,8,8,8,8,9]},"Animais":{"layout":"<sheetViews><sheetView showGridLines=\"0\" workbookViewId=\"0\"/></sheetViews><sheetFormatPr customHeight=\"1\" defaultColWidth=\"14.43\" defaultRowHeight=\"15.0\"/><cols><col customWidth=\"1\" min=\"1\" max=\"1\" width=\"14.0\"/><col customWidth=\"1\" min=\"2\" max=\"2\" width=\"24.0\"/><col customWidth=\"1\" min=\"3\" max=\"3\" width=\"14.0\"/><col customWidth=\"1\" min=\"4\" max=\"4\" width=\"15.0\"/><col customWidth=\"1\" min=\"5\" max=\"5\" width=\"14.0\"/></cols>","prefix":[[1,1,1,2,2]],"first":[3,5,5,4,6],"body":[3,5,5,4,6],"last":[7,10,10,8,9]}}}};

function workbook(sheets) {
  const text = v => esc(String(v ?? '').replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g,''));
  const ns='http://schemas.openxmlformats.org/', rel=ns+'officeDocument/2006/relationships', main=ns+'spreadsheetml/2006/main';
  const names=Object.keys(sheets);
  const format = excelLayouts[names[0]];
  const relationships=items=>'<Relationships xmlns="'+ns+'package/2006/relationships">'+items.map(([id,type,target])=>'<Relationship Id="'+id+'" Type="'+rel+'/'+type+'" Target="'+target+'"/>').join('')+'</Relationships>';
  const files={
    '[Content_Types].xml':'<Types xmlns="'+ns+'package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/><Override PartName="/xl/theme/theme1.xml" ContentType="application/vnd.openxmlformats-officedocument.theme+xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>'+names.map((_,i)=>'<Override PartName="/xl/worksheets/sheet'+(i+1)+'.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>').join('')+'</Types>',
    '_rels/.rels':relationships([['r1','officeDocument','xl/workbook.xml']]),
    'xl/workbook.xml':'<workbook xmlns="'+main+'" xmlns:r="'+rel+'"><sheets>'+names.map((n,i)=>'<sheet name="'+n+'" sheetId="'+(i+1)+'" r:id="r'+(i+1)+'"/>').join('')+'</sheets></workbook>',
    'xl/_rels/workbook.xml.rels':relationships([...names.map((_,i)=>['r'+(i+1),'worksheet','worksheets/sheet'+(i+1)+'.xml']), ['styles','styles','styles.xml'], ['theme','theme','theme/theme1.xml']]),
    'xl/styles.xml':format.styles,
    'xl/theme/theme1.xml':format.theme
  };
  names.forEach((name,i)=>{
    const rows=sheets[name];
    const layout = format.sheets[name];
    const data = rows.slice();
    if (data.length === 1) data.push([]);
    const sheetData = data.map((row,index) => {
      const styles = layout.prefix[index] ?? (index === data.length - 1 ? layout.last :
        index === layout.prefix.length ? layout.first : layout.body);
      const cells = Array.from({length:Math.max(row.length,styles.length)}, (_,col) => {
        const value = row[col];
        const attrs = ' r="'+String.fromCharCode(65+col)+(index+1)+'" s="'+(styles[col] || 0)+'"';
        if (value == null || value === '') return '<c'+attrs+'/>';
        if (typeof value === 'number') return '<c'+attrs+'><v>'+value+'</v></c>';
        return '<c'+attrs+' t="inlineStr"><is><t xml:space="preserve">'+text(value)+'</t></is></c>';
      });
      return '<row r="'+(index+1)+'"'+(index>=20?' ht="15.75" customHeight="1"':'')+'>'+cells.join('')+'</row>';
    });
    files['xl/worksheets/sheet'+(i+1)+'.xml']='<worksheet xmlns="'+main+'">'+layout.layout+'<sheetData>'+sheetData.join('')+'</sheetData></worksheet>';
  });
  return excelZip(files);
}
