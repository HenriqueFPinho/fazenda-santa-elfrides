// Componentes e navegação

function save() {
  if (!canManageAnimal()) throw Error("Perfil sem permissão de gravação.");
  persist(db);
  stats();
}

let toastTimer;
function toast(s) {
  clearTimeout(toastTimer);
  $("#toast").textContent = s;
  $("#toast").style.display = "block";
  toastTimer = setTimeout(() => ($("#toast").style.display = "none"), 3500);
}

function stats() {
  $("#stats").innerHTML =
    `<div class="stat"><span>ANIMAIS CADASTRADOS</span><b>${db.animals.length}</b></div><div class="stat"><span>PESAGENS REGISTRADAS</span><b>${db.animals.reduce((n, a) => n + a.weights.length, 0)}</b></div><div class="stat"><span>DOSES A VENCER / VENCIDAS</span><b>${due()}</b></div>`;
}

function modal(s) {
  $("#modal-close").textContent = "Fechar";
  $("#modal-close").hidden = false;
  $("#modalbody").innerHTML = s;
  $("#modal").scrollTop = 0;
  if (!$("#modal").open) $("#modal").showModal();
}

function field(id, label, type = "text", value = "") {
  return `<div><label for="${id}">${label}</label><input id="${id}" type="${type}" value="${esc(value)}"></div>`;
}

function render() {
  const visual = currentRole === "visual";
  const allowed = ["consulta", "campo", "lotes"];
  if (visual && !allowed.includes(tab)) tab = "consulta";
  $("#settings").hidden = visual;
  document.querySelectorAll("[data-tab]").forEach(b => b.hidden = visual && !allowed.includes(b.dataset.tab));
  stats();
  document
    .querySelectorAll("[data-tab]")
    .forEach((b) => b.classList.toggle("active", b.dataset.tab === tab));
  $("#title").textContent = {
    consulta: "Registros do Rebanho",
    sessao: "🐄 Pesagem em sequência",
    individual: "📋 Registro individual",
    campo: "🌾 Campo",
    lotes: "📦 Lotes",
  }[tab];
  $("#subtitle").textContent = {
    consulta: "Histórico dos animais",
    sessao: "Registre, confirme e siga para o próximo animal.",
    individual: "Cadastre uma entrada ou complete o histórico de um animal.",
    campo: "Todos os animais e seus históricos, em um só lugar.",
    lotes: "Entradas, animais e resultados de cada lote.",
  }[tab];
  if (tab === "lotes") { renderLots(); return; }
  if (tab === "campo") {
    renderCampo();
    return;
  }
  if (tab === "consulta") {
    $("#view").innerHTML =
      `<div class="card"><h2>Consultar animal</h2><div id="animal-search" role="search"><div class="fields">${field("search", "Número do brinco")}<div><label for="search-color">Cor do brinco</label><select id="search-color" disabled></select></div></div><div class="actions"><button type="button" class="primary" id="searchbtn">Buscar animal</button></div></div>${animalLotPicker()}<div id="result" class="empty"><i>◉</i>O histórico de cada animal, em um só lugar.</div></div>`;
    const syncSearchColors = () => {
      const tag = $("#search").value.trim().toUpperCase();
      updateTagColorSelect($("#search-color"), tagColorChoices(animalsWithTag(tag)));
    };
    syncSearchColors();
    $("#searchbtn").onclick = () => lookup();
    $("#search").oninput = syncSearchColors;
    $("#search").onkeydown = e => {
      if (e.key === "Enter" && !e.isComposing) { e.preventDefault(); lookup(); }
    };
    $("#animal-search").oninput = () => {
      $("#pick-lot").value = "";
      $("#pick-animal").innerHTML = '<option value="">Selecione primeiro um lote</option>';
      $("#pick-animal").disabled = true;
      $("#result").textContent = "";
    };
    bindLotPicker(member => {
      $("#search").value = member ? animalTag(member) : "";
      syncSearchColors();
      $("#result").textContent = "";
      if (member) lookup(member);
    });
    return;
  }
  $("#view").innerHTML =
    `<div class="grid ${tab === "individual" ? "individual-grid" : ""}"><form class="card" id="entry"><div class="row"><h2>${tab === "sessao" ? "Próximo animal" : "Dados do registro"}</h2>${tab === "individual" && currentRole === "tecnico" ? '<button type="button" id="merge-animals">Vincular cadastros</button>' : ""}</div>
      <label><input type="checkbox" id="new-animal">Novo cadastro</label>
      ${field("brinco", "Brinco do animal")}
      <label for="tag-color">Cor do brinco</label>
      <select id="tag-color" disabled></select>
      <p id="tag-hint" aria-live="polite"></p>
      <button type="button" id="verify">Verificar brinco</button>
      ${animalLotPicker()}${tab === "sessao" ? `<div class="fields">${field("weight", "Peso (kg)", "number")}${field("day", "Data", "date", db.lastWeighingDay || today())}</div>` : ""}${tab === "sessao" ? '<label id="complete-option" hidden><input type="checkbox" id="complete-profile">Completar cadastro</label>' : ""}<div id="profile-fields" ${tab === "sessao" ? "hidden" : ""}>${profileFields()}</div><label><input type="checkbox" id="vaccinated">${tab === "sessao" ? "Vacinado nesta pesagem" : "Adicionar vacinação"}</label><div id="vfields" hidden>${tab === "sessao" ? '<label><input type="checkbox" id="repeat-vaccine">Aplicar na próxima pesagem</label>' : ""}${field("vname", "Nome da vacina")}<div class="fields">${tab === "individual" ? field("vday", "Data que foi realizada", "date", today()) : ""}${field("next", "Próxima dose (opcional)", "date")}</div></div>${tab === "sessao" ? '<label><input type="checkbox" id="bathed">Gado banhado</label>' : ""}<div class="actions"><button class="primary" id="save-entry" type="submit">Registrar</button></div></form>${tab === "sessao" ? '<div class="card"><h2>Nesta sessão</h2><div id="sessionrows"></div></div>' : ""}</div>`;
  if (tab === "individual" && currentRole === "tecnico") $("#merge-animals").onclick = openAnimalMerge;
  $("#profile-legend").onclick = showProfileLegend;
  $("#entryPriceKg").min = "0";
  $("#entryPriceKg").step = ".01";
  if (tab === "sessao") {
    $("#weight").min = ".01";
    $("#weight").step = ".01";
    $("#weight").required = true;
    $("#day").required = true;
    $("#day").onchange = () => {
      if ($("#day").value) {
        const previous = db.lastWeighingDay;
        db.lastWeighingDay = $("#day").value;
        try { save(); } catch (error) {
          db.lastWeighingDay = previous;
          toast(storageWriteMessage(error, "Não foi possível salvar a data."));
        }
      }
    };
  }
  $("#vaccinated").onchange = () => {
    const checked = $("#vaccinated").checked;
    $("#vfields").hidden = !checked;
    $("#vfields").querySelectorAll("input").forEach(input => input.disabled = !checked);
    $("#vname").required = checked;
    if (tab === "individual") $("#vday").required = checked;
    if (tab === "sessao" && checked && db.sessionVaccine) {
      $("#vname").value = db.sessionVaccine.name;
      $("#next").value = db.sessionVaccine.next;
      $("#repeat-vaccine").checked = true;
    }
  };
  if (tab === "sessao") {
    $("#repeat-vaccine").checked = Boolean(db.sessionVaccine);
    const rememberVaccine = () => {
      const previous = db.sessionVaccine;
      if ($("#repeat-vaccine").checked) {
        db.sessionVaccine = {
          name: $("#vname").value,
          next: $("#next").value,
        };
      } else {
        delete db.sessionVaccine;
      }
      try { save(); } catch (error) {
        db.sessionVaccine = previous;
        toast(storageWriteMessage(error, "Não foi possível salvar a preferência da vacina."));
      }
    };
    $("#repeat-vaccine").onchange = rememberVaccine;
    for (const id of ["vname", "next"]) {
      $("#" + id).oninput = () => {
        if ($("#repeat-vaccine").checked) rememberVaccine();
      };
    }
  }
  const controls = [
    ...$("#entry").querySelectorAll("input,select,#save-entry"),
  ].filter((el) => !["brinco","tag-color","new-animal","pick-lot","pick-animal"].includes(el.id));
  const lock = () => {
    if ($("#brinco").dataset.verified) {
      if (tab === "sessao") { $("#weight").value = ""; $("#bathed").checked = false; }
      $("#vaccinated").checked = false;
      $("#vfields").hidden = true;
      $("#vname").required = false;
      $("#vname").value = "";
      $("#next").value = "";
      if (tab === "individual") { $("#vday").required = false; $("#vday").value = today(); }
    }
    if (tab === "sessao") {
      $("#complete-option").hidden = true;
      $("#complete-profile").checked = false;
      $("#profile-fields").hidden = true;
    }
    controls.forEach((el) => (el.disabled = true));
    delete $("#brinco").dataset.recordId;
    delete $("#brinco").dataset.verified;
    delete $("#brinco").dataset.color;
  };
  const syncEntryColors = (selectedColor = "") => {
    const creating = $("#new-animal").checked;
    const tag = $("#brinco").value.trim().toUpperCase();
    const choices = tagColorChoices(animalsWithTag(tag), creating);
    $("#brinco").required = creating;
    $("#tag-color").required = choices.length > 0;
    updateTagColorSelect($("#tag-color"), choices, selectedColor);
    const hint = $("#tag-hint");
    if (creating) hint.textContent = "Número e cor são obrigatórios.";
    else if (choices.length) hint.textContent = "Número repetido. Selecione a cor do brinco.";
    else hint.textContent = "Digite o número ou escolha pelo lote.";
  };
  lock();
  syncEntryColors();
  function resetEntry(selectedColor = "") {
    lock();
    syncEntryColors(selectedColor);
    $("#pick-lot").value = "";
    $("#pick-animal").innerHTML = '<option value="">Selecione primeiro um lote</option>';
    $("#pick-animal").disabled = true;
  }
  $("#tag-color").onchange = () => resetEntry($("#tag-color").value);
  $("#new-animal").onchange = () => resetEntry();
  $("#brinco").oninput = () => {
    const sameDraft = $("#new-animal").checked && !$("#brinco").dataset.verified;
    resetEntry(sameDraft ? $("#tag-color").value : "");
  };
  bindLotPicker(member => {
    lock();
    $("#brinco").value = member ? animalTag(member) : "";
    $("#new-animal").checked = false;
    syncEntryColors();
    if (member) verifyTag(member);
  });
  $("#verify").onclick = () => verifyTag();
  function verifyTag(selected) {
    const id = $("#brinco").value.trim().toUpperCase();
    const creating = $("#new-animal").checked;
    if (!id && !creating) {
      $("#entry .animal-lot-picker").open = true;
      $("#pick-lot").focus();
      return;
    }
    if (creating && /\[\d+\]$/.test(id)) {
      toast("Informe somente o brinco, sem a numeração entre colchetes.");
      $("#brinco").focus();
      return;
    }
    if (!id) {
      toast("⚠️ Informe o brinco do animal.");
      $("#brinco").focus();
      return;
    }
    $("#brinco").value = id;
    const candidates = animalsWithTag(id);
    const choices = tagColorChoices(candidates, creating);
    const color = $("#tag-color");
    const selectedAnimal = !creating && candidates.includes(selected) ? selected : null;
    updateTagColorSelect(color, choices, selectedAnimal ? tagColorValue(selectedAnimal) : color.value);
    const matches = choices.length ? candidates.filter(animal => tagColorValue(animal) === color.value) : candidates;
    if (!creating && !selectedAnimal && matches.length > 1) return chooseAnimal(matches, verifyTag);
    const animal = creating ? undefined : selectedAnimal || matches[0];
    const problem = tagProblem(animal, choices, color.value, creating);
    if (problem) {
      lock();
      toast(`⚠️ ${problem}`);
      (color.disabled ? $("#brinco") : color).focus();
      return;
    }
    const draft = $("#brinco").dataset;
    if (draft.verified && (draft.recordId !== (animal?.id || "") || draft.color !== color.value)) lock();
    $("#tag-hint").textContent = animal
      ? animalDescription(animal) + (animal.weights.length ? "" : " · Sem pesagem anterior")
      : "Novo cadastro · " + id + " · " + color.value;
    $("#brinco").dataset.recordId = animal?.id || "";
    $("#brinco").dataset.color = $("#tag-color").value;
    $("#brinco").dataset.verified = id;
    for (const k of visibleProfileKeys()) {
      if (["age","breed","origin"].includes(k)) fillProfileSelect(k, animal?.[k]);
      else $("#" + k).value = animal?.[k] ?? "";
    }
    if (tab === "sessao") {
      $("#complete-option").hidden = !visibleProfileKeys().some(k => !hasInfo(animal?.[k]));
      $("#complete-profile").checked = false;
      $("#profile-fields").hidden = true;
      if (!animal) { $("#complete-profile").checked = true; $("#profile-fields").hidden = false; }
      $("#complete-profile").onchange = () => {
        $("#profile-fields").hidden = !$("#complete-profile").checked;
        refreshProfileLocks();
      };
    }
    refreshProfileLocks();
    if (tab === "individual" && canReturnAnimal(animal)) {
      offerAnimalReturn(animal, verifyTag);
      return;
    }
    if (registrationBlocked(animal, editUnlocked)) {
      showDepartedMessage();
      return;
    }
    (tab === "sessao" ? $("#weight") : $("#age")).focus();
  };
  $("#brinco").onkeydown = (e) => {
    if (e.key === "Enter" && !e.isComposing) {
      e.preventDefault();
      $("#verify").click();
    }
  };
  $("#entry").onsubmit = submit;
  sessionRows();
}

function bindLotPicker(onSelect) {
  $("#pick-lot").onchange = () => {
    onSelect(null);
    const members = allLots().find(lot=>lot.id === $("#pick-lot").value)?.animals || [];
    $("#pick-animal").innerHTML = '<option value="">' + (members.length ? 'Selecione um animal' : 'Nenhum animal neste lote') + '</option>' +
      members.map(animal=>`<option value="${esc(animal.id)}">${esc(animalDescription(animal))} · ${statusLabel(animalStatus(animal))}</option>`).join('');
    $("#pick-animal").disabled = !members.length;
  };
  $("#pick-animal").onchange = () => {
    const id = $("#pick-animal").value;
    const member = allLots().find(lot=>lot.id === $("#pick-lot").value)?.animals.find(animal=>animal.id === id);
    onSelect(member);
  };
}
