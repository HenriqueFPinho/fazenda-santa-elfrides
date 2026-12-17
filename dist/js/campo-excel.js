// Planilha de Campo. Cada evento ocupa uma linha e mantém o brinco, a cor e os lotes.
function campoWorkbook(animals) {
  const tag = ['Número do Brinco','Cor do Brinco','Nº do Lote'];
  const sheets = {
    Animais: [[...tag,'Idade (Em meses)','Sexo','Raça','Data de entrada','Origem','Propriedade de origem','Preço do kg de entrada (R$)','Situação']],
    Pesagens: [[...tag,'Peso (kg)','Data']],
    Vacinas: [[...tag,'Data de aplicação','Vacina','Próxima dose']],
    Banhos: [[...tag,'Data do banho']],
    Movimentações: [[...tag,'Evento','Data','Tipo','Motivo ou detalhe','Destinatário ou origem','Valor (R$)','Preço do kg (R$)']],
    Lotes: [['Nº do Lote'],['Não informado']]
  };
  const links = {};
  const lots = new Set(allLots().map(lot => lot.id));
  const day = value => validDate(value) ? Date.parse(value+'T00:00:00Z')/86400000+25569 : value;
  const number = value => hasInfo(value) && Number.isFinite(Number(value)) ? Number(value) : value;
  const key = a => JSON.stringify([a.tagNumber || a.id, a.tagColor || '']);
  const counts = new Map();
  for (const a of animals) counts.set(key(a), (counts.get(key(a)) || 0) + 1);

  for (const a of animals) {
    const ids = animalLots(a);
    ids.forEach(id => lots.add(id));
    const identity = [a.tagNumber || a.id, a.tagColor, ids.join(', ')];
    const sex = a.sex === 'F' ? 'Fêmea' : a.sex === 'M' ? 'Macho' : a.sex;
    const animalRow = sheets.Animais.push([...identity, a.age, sex, a.breed, day(a.arrival), a.origin, a.from,
      number(a.entryPriceKg), statusLabel(animalStatus(a))]);
    const {Cadastro, ...history} = animalSheets(a, day);
    for (const [name, [, ...records]] of Object.entries(history)) {
      for (const record of records) {
        let data = record;
        if (name === 'Pesagens') data = [number(record[1]),record[0]];
        if (name === 'Movimentações') data = [...record.slice(0,5),number(record[5]),number(record[6])];
        const row = sheets[name].push([...identity,...data]);
        if (counts.get(key(a)) > 1) {
          const details = [identity[2] && 'Lote '+identity[2], a.breed, a.age && a.age+' meses', sex, a.origin, a.from, a.arrival && date(a.arrival)];
          (links[name] ??= []).push({cell:'A'+row, animalRow, label:details.filter(Boolean).join(' · ') || 'Abrir cadastro original em Animais'});
        }
        if (name === 'Pesagens' && record[2]) {
          (links[name] ??= []).push({cell:'E'+row, animalRow, label:'Momento do registro · '+record[2]});
        }
      }
    }
  }
  for (const id of [...lots].sort((a,b)=>a.localeCompare(b,'pt-BR',{numeric:true}))) sheets.Lotes.push([id]);
  return campoExcelFile(sheets, links);
}

function campoExcelStyles() {
  const styles = ['header','text','plain','date','money','kg','note'];
  const colors = ['356854','FFFFFF','F6F8F9'];
  const xfs = ['<xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/>'];
  for (const fill of [3,4]) {
    for (const [index,fmt] of [0,49,0,164,165,166,0].entries()) {
      const type = styles[index];
      const title = type === 'header', note = type === 'note';
      const align = title ? 'center' : ['text','note'].includes(type) ? 'left' : 'right';
      xfs.push(`<xf numFmtId="${fmt}" fontId="${title?1:0}" fillId="${title?2:note?0:fill}" borderId="${note?0:1}" xfId="0" applyNumberFormat="1" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="${align}" vertical="center" wrapText="1"/></xf>`);
    }
  }
  const xml = `<styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">
    <numFmts count="3"><numFmt numFmtId="164" formatCode="dd/mm/yyyy"/><numFmt numFmtId="165" formatCode="&quot;R$&quot; #,##0.00"/><numFmt numFmtId="166" formatCode="0.00&quot; kg&quot;"/></numFmts>
    <fonts count="2"><font><sz val="12"/><name val="Calibri"/></font><font><b/><sz val="12"/><color rgb="FFFFFFFF"/><name val="Calibri"/></font></fonts>
    <fills count="5"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill>${colors.map(c=>`<fill><patternFill patternType="solid"><fgColor rgb="FF${c}"/><bgColor indexed="64"/></patternFill></fill>`).join('')}</fills>
    <borders count="2"><border/><border><top style="thin"><color rgb="FF000000"/></top><bottom style="thin"><color rgb="FF000000"/></bottom></border></borders>
    <cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs>
    <cellXfs count="${xfs.length}">${xfs.join('')}</cellXfs>
    <cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles>
    <dxfs count="4">${[...colors,'FCE5CE'].map(c=>`<dxf><fill><patternFill patternType="solid"><bgColor rgb="FF${c}"/></patternFill></fill></dxf>`).join('')}</dxfs>
    <tableStyles count="1"><tableStyle name="Animais-style" pivot="0" count="3"><tableStyleElement type="headerRow" dxfId="0"/><tableStyleElement type="firstRowStripe" dxfId="1"/><tableStyleElement type="secondRowStripe" dxfId="2"/></tableStyle></tableStyles>
  </styleSheet>`;
  return {xml, styleId:(type,row)=>1+styles.indexOf(type)+(row>1 && row%2 ? styles.length : 0)};
}

function campoValidation(kind, letter, end, name) {
  const lists = {
    color:TAG_COLORS, age:['Não informado',...AGE_RANGES], sex:['Não informado','Fêmea','Macho'],
    breed:['Não informado',...BREEDS], origin:['Não informada','Criação própria','Compra','Transferência']
  };
  const ref = letter+'2';
  let type, formula, formula2, operator = '', error = 'Escolha uma das opções da lista.';
  if (lists[kind] || kind === 'lot') {
    type = 'list';
    formula = kind === 'lot' ? 'ListaLotes' : '"'+lists[kind].join(',')+'"';
  } else if (kind === 'date') {
    type = 'date'; formula = 1; formula2 = 2958465; error = 'Digite uma data válida no formato dd/mm/aaaa.';
  } else if (kind === 'kg') {
    type = 'decimal'; formula = 0; operator = ' operator="greaterThan"'; error = 'Digite um peso positivo em kg.';
  } else if (kind === 'money') {
    type = 'custom'; formula = `AND(COUNT(${ref})=1,${ref}>=0,ROUND(${ref},2)=${ref},LEFT(CELL("format",${ref}),1)<>"D")`;
    error = 'Digite um valor em reais com até duas casas decimais.';
  } else if (kind === 'lotNumber') {
    type = 'custom'; formula = 'AND(LEN(A3)=3,A3=TEXT(VALUE(A3),"000"),VALUE(A3)>0,COUNTIF($A$3:$A$1001,A3)=1,A2<>"")';
    error = 'Use um número único de 001 a 999, sem pular linhas.';
  } else return '';
  const range = kind === 'lotNumber' ? 'A3:A1001' : `${ref}:${letter}${end}`;
  const prompt = kind==='lot' ? 'Cadastre novos números na aba Lotes.' :
    letter==='D' && ['Banhos','Vacinas'].includes(name) ? 'Adicione cada evento em uma nova linha e repita o brinco, a cor e o lote para preservar as datas anteriores.' : '';
  const tip = prompt ? ` showInputMessage="1" prompt="${prompt}"` : '';
  return `<dataValidation${tip} type="${type}"${operator} sqref="${range}" allowBlank="1" showErrorMessage="1" errorStyle="stop" errorTitle="Valor inválido" error="${error}"><formula1>${excelText(formula)}</formula1>${formula2 ? `<formula2>${formula2}</formula2>` : ''}</dataValidation>`;
}

function campoExcelFile(sheets, links) {
  const common = [['text',24],['color',19],['lot',20]];
  const columns = {
    Animais:[...common,['age',23],['sex',15],['breed',20],['date',19],['origin',22],['plain',25],['money',23],['plain',19]],
    Pesagens:[...common,['kg',17],['date',19]],
    Vacinas:[...common,['date',22],['plain',27],['date',20]],
    Banhos:[...common,['date',22]],
    Movimentações:[...common,['plain',20],['date',19],['plain',18],['plain',34],['plain',33],['money',18],['money',21]],
    Lotes:[['lotNumber',24]]
  };
  const notes = ['Como preencher os lotes','Cadastre um número de três dígitos na próxima linha livre da coluna A.','Adicione um lote por linha, sem pular linhas. Os números ficam disponíveis nas listas das demais abas.','Sem lote definido, deixe o campo em branco ou escolha “Não informado”.'];
  const names = Object.keys(sheets);
  const {xml,styleId} = campoExcelStyles();
  const {files,main,rel,relationships} = excelPackage(names,{styles:xml,theme:excelLayouts.Cadastro.theme},true);
  const col = index => String.fromCharCode(65+index);
  const cell = (address, value, type, row) => {
    const attrs = `r="${address}" s="${styleId(type,row)}"`;
    if (value == null || value === '') return `<c ${attrs}/>`;
    if (typeof value === 'number' && Number.isFinite(value)) return `<c ${attrs}><v>${value}</v></c>`;
    return `<c ${attrs} t="inlineStr"><is><t xml:space="preserve">${excelText(value)}</t></is></c>`;
  };

  names.forEach((name, index) => {
    const id = index+1, rows = sheets[name], fields = columns[name], lots = name === 'Lotes';
    const last = Math.max(2, rows.length), end = Math.max(1000,last+1);
    const table = name === 'Movimentações' ? 'Movimentacoes' : name;
    const range = `A1:${col(fields.length-1)}${last}`;
    const headers = rows[0].map((header,j)=>`<tableColumn id="${j+1}" name="${excelText(header)}"/>`);
    files[`xl/tables/table${id}.xml`] = `<table xmlns="${main}" id="${id}" name="${table}" displayName="${table}" ref="${range}"><autoFilter ref="${range}"/><tableColumns count="${headers.length}">${headers.join('')}</tableColumns><tableStyleInfo name="Animais-style" showRowStripes="1" showColumnStripes="0"/></table>`;
    files[`xl/worksheets/_rels/sheet${id}.xml.rels`] = relationships([['t1','table',`../tables/table${id}.xml`]]);
    const rules = fields.map(([kind],j)=>campoValidation(kind,col(j),end,name)).filter(Boolean);
    const widths = fields.map(([,width],j)=>`<col min="${j+1}" max="${j+1}" width="${width}" customWidth="1"/>`);
    if (lots) widths.push('<col min="3" max="3" width="72" customWidth="1"/>');
    const data = [];
    for (let r=1; r<=Math.max(last+1,lots?notes.length:0); r++) {
      const cells = fields.map(([kind],j)=>{
        const type = ['text','color','lot','lotNumber'].includes(kind) ? 'text' : ['date','money','kg'].includes(kind) ? kind : 'plain';
        return cell(col(j)+r,rows[r-1]?.[j],r===1?'header':type,r);
      });
      if (lots && r<=notes.length) cells.push(cell('C'+r,notes[r-1],'note',r));
      data.push(`<row r="${r}" ht="${r===1?37:lots&&r<=notes.length?39:22.5}" customHeight="1">${cells.join('')}</row>`);
    }
    const hints = (links[name] || []).map(link=>`<hyperlink ref="${link.cell}" location="'Animais'!A${link.animalRow}" tooltip="${excelText(link.label.slice(0,240))}"/>`);
    const match = [...'ABCDEFGHI'].map(c=>`$${c}$2:$${c}$${end},"="&$${c}2`).join(',');
    const duplicates = name === 'Animais' ? `<conditionalFormatting sqref="A2:B${end}"><cfRule type="expression" dxfId="3" priority="1"><formula>${excelText(`AND($A2<>"",COUNTIFS(${match})>1)`)}</formula></cfRule></conditionalFormatting>` : '';
    files[`xl/worksheets/sheet${id}.xml`] = `<worksheet xmlns="${main}" xmlns:r="${rel}">
      <sheetPr><pageSetUpPr fitToPage="1"/></sheetPr><sheetViews><sheetView workbookViewId="0" showGridLines="0"><pane ySplit="1" topLeftCell="A2" activePane="bottomLeft" state="frozen"/></sheetView></sheetViews>
      <cols>${widths.join('')}</cols><sheetData>${data.join('')}</sheetData>${duplicates}
      <dataValidations count="${rules.length}">${rules.join('')}</dataValidations>
      ${hints.length?`<hyperlinks>${hints.join('')}</hyperlinks>`:''}
      <pageSetup orientation="landscape" paperSize="9" fitToWidth="1" fitToHeight="0"/>
      <tableParts count="1"><tablePart r:id="t1"/></tableParts></worksheet>`;
  });
  return excelZip(files);
}
