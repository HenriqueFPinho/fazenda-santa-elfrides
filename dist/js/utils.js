// Funções utilitárias

const $ = (s) => document.querySelector(s);

const esc = (s) =>
  String(s ?? "").replace(
    /[&<>"']/g,
    (c) =>
      ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[
        c
      ],
  );

const today = () => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
};

const date = (s) =>
  s ? new Date(s + "T12:00").toLocaleDateString("pt-BR") : "Não informada";

const sort = (a) => [...a.weights].sort((a, b) => a.day.localeCompare(b.day));

const last = (a) => a.weights.reduce((latest, row) =>
  !latest || row.day >= latest.day ? row : latest, undefined);

const cat = (a) =>
  !hasInfo(a.age)
    ? "Não informada"
    : ageMinimum(a.age) <= 12
      ? "Terneiro"
      : ageMinimum(a.age) <= 24
        ? "Novilha"
        : a.sex === "F"
          ? "Vaca"
          : a.sex === "M" ? "Boi" : "Não informada";

function due() {
  const day = today();
  return db.animals.reduce((count, animal) =>
    animal.exit ? count : count + animal.vaccines.filter(v => v.next && v.next <= day).length, 0);
}

// O sufixo numérico pertence à chave interna, inclusive em backups sem tagNumber.
function animalTag(animal) {
  const tag = hasInfo(animal.tagNumber) ? animal.tagNumber : animal.id;
  const text = String(tag).trim();
  return text.replace(/\s*\[\d+\]$/, "") || text;
}

function animalLabel(animal) {
  return [animalTag(animal), animal.tagColor].filter(Boolean).join(" · ");
}

function animalTraits(a) {
  return [
    ...animalLots(a).map(id => "Lote " + id), a.breed,
    a.sex === "F" ? "Fêmea" : a.sex === "M" ? "Macho" : a.sex,
    hasInfo(a.age) && a.age + " meses", a.origin, a.from,
    a.arrival && "Entrada " + date(a.arrival)
  ].filter(Boolean);
}

function animalsWithTag(tag) {
  const key = tag.trim().toUpperCase();
  return key ? db.animals.filter(a => animalTag(a).toUpperCase() === key) : [];
}

function newAnimalId(tag) {
  let key = tag;
  let sequence = 1;
  while (find(key)) key = tag + " [" + (++sequence) + "]";
  return key;
}

function animalDescription(animal) {
  const weight = last(animal);
  return [animalLabel(animal), ...animalTraits(animal),
    weight && weight.kg + " kg em " + date(weight.day)].filter(Boolean).join(" · ");
}

function chooseAnimal(matches, select) {
  modal('<h2>Selecione a ficha do animal</h2>' + matches.map((a,i) =>
    `<p><button type="button" data-choice="${i}">${esc(animalDescription(a))}</button></p>`
  ).join(""));
  $("#modalbody").querySelectorAll("[data-choice]").forEach(b => b.onclick = () => {
    $("#modal").close();
    select(matches[Number(b.dataset.choice)]);
  });
}

function find(id) {
  return db.animals.find((a) => a.id === id.trim().toUpperCase());
}

const hasInfo = (value) =>
  value !== undefined && value !== null && String(value).trim() !== "";

function vaccinationBadge(next) {
  if (!next) return '';
  const day = today();
  const status = next < day ? 'pending' : next === day ? 'today' : 'scheduled';
  const label = {pending: 'Pendente', today: 'Prevista para hoje', scheduled: 'Agendado'}[status];
  return `<span class="pill vaccine-status vaccine-${status}">${label}</span>`;
}

function validDate(value) {
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const parsed = new Date(value + "T12:00:00Z");
  return Number.isFinite(parsed.getTime()) && parsed.toISOString().slice(0, 10) === value;
}

const money = value => hasInfo(value) ? Number(value).toLocaleString('pt-BR', {style:'currency',currency:'BRL'}) : 'Não informado';

function animalDetail(label, value) {
  return `<div><dt>${label}</dt><dd>${esc(hasInfo(value) ? value : "Não informado")}</dd></div>`;
}

function animalSheetHeader(animal) {
  return `<div class="animal-sheet-header">
    <h2>Brinco ${esc(animalTag(animal))}</h2>
    <dl class="animal-details animal-sheet-identifiers">
      ${animalDetail("Cor do Brinco", animal.tagColor || "Não informada")}
      ${animalDetail("Nº do Lote", animalLots(animal).join(", "))}
    </dl>
  </div>`;
}

function animalSheetDetails(animal, latestWeight) {
  return `<dl class="animal-details">
    ${animalDetail("Idade (Em meses)", hasInfo(animal.age) ? animal.age + " meses" : "")}
    ${animalDetail("Categoria", cat(animal))}
    ${animalDetail("Raça", animal.breed)}
    ${animalDetail("Sexo", animal.sex === "F" ? "Fêmea" : animal.sex === "M" ? "Macho" : "")}
    ${animalDetail("Propriedade de Origem", animal.from)}
    ${animalDetail("Origem", animal.origin)}
    ${animalDetail("Data de entrada", animal.arrival ? date(animal.arrival) : "")}
    ${animalDetail("Último peso", latestWeight ? latestWeight.kg + " kg" : "")}
    ${animalDetail("Preço do Kilo de Entrada", money(animal.entryPriceKg))}
    ${animalDetail("Preço do Kilo de Saída", money(animal.exit?.priceKg))}
  </dl>`;
}

function bathHistory(animal) {
  const baths = [...(animal.baths || [])].sort((a,b)=>a.day.localeCompare(b.day));
  return `<section><h3>Histórico de banhos</h3>${baths.length ? baths.map(b=>`<div class="row"><span>${date(b.day)}</span><span>Gado banhado</span></div>`).join('') : '<p>Nenhum banho registrado.</p>'}</section>`;
}

const TAG_COLORS = ["Vermelho", "Azul", "Amarelo", "Laranja", "Verde", "Outro"];
const NO_TAG_COLOR = "sem-cor";

function tagColorValue(animal) {
  return animal.tagColor || NO_TAG_COLOR;
}

function tagColorChoices(candidates, creating = false) {
  if (creating) return TAG_COLORS;
  if (candidates.length < 2) return [];
  return [...new Set(candidates.map(tagColorValue))];
}

function updateTagColorSelect(select, choices, selected = "") {
  select.disabled = !choices.length;
  const colors = [...new Set([...choices, ...TAG_COLORS])];
  const placeholder = choices.length ? "Selecione a cor" : "Cor não necessária";
  select.innerHTML = `<option value="" disabled>${placeholder}</option>` + colors.map(color =>
    `<option value="${esc(color)}"${choices.includes(color) ? "" : " disabled"}>${color === NO_TAG_COLOR ? "Sem cor registrada" : esc(color)}</option>`,
  ).join("");
  select.value = choices.includes(selected) ? selected : "";
}

const AGE_RANGES = ['0 a 12', '13 a 24', '25 a 36', '37+'];
const BREEDS = ['Angus preto', 'Angus vermelho', 'Hereford', 'Braford', 'Brangus', 'Charolês', 'Devon', 'Outros'];
function ageMinimum(value) { return Number(String(value).split(' ')[0].replace('+', '')); }
function validAge(value) {
  return AGE_RANGES.includes(String(value)) || (hasInfo(value) && Number.isFinite(Number(value)) && Number(value) >= 0);
}
function profileSelect(id, label, options) {
  return `<div><label for="${id}">${label}</label><select id="${id}"><option value="">Não informado</option>${options.map(value=>`<option>${esc(value)}</option>`).join('')}</select></div>`;
}
function fillProfileSelect(id, value) {
  const select = $('#'+id);
  select.querySelectorAll('[data-legacy]').forEach(option => option.remove());
  // Preserva valores históricos sem convertê-los silenciosamente.
  if (hasInfo(value) && ![...(select.options || [])].some(option=>option.value===String(value))) {
    select.insertAdjacentHTML('beforeend', `<option data-legacy value="${esc(value)}">${esc(value)} (registro anterior)</option>`);
  }
  select.value = value ?? '';
}
