// Inicialização e eventos globais
let loginAttempt = 0;
let restoreAttempt = 0;

$("#settings").onclick = () => {
  if (!canManageAnimal()) return;
  modal(
    '<h2>Dados e segurança</h2><p>Os registros ficam neste navegador. Baixe uma cópia de segurança para guardar os dados ou transferi-los para outro aparelho.</p><p id="pin-info">Verifique a senha de proteção para editar ou excluir registros nesta sessão.</p><div class="actions"><button id="backup">Baixar cópia de segurança</button><button id="pin">Verificar senha</button></div><h3>Restaurar cópia de segurança</h3><label for="restore">Substituir todos os dados locais</label><input type="file" id="restore" accept=".json,application/json"><p>Guarde a cópia em um local seguro. Limpar os dados do navegador pode apagar os registros.</p><h3>Dados fictícios para teste</h3><p>Substitui todos os animais e lotes atuais por exemplos variados.</p><button id="test-data">Substituir por exemplos fictícios</button>',
  );
  $("#test-data").onclick = () => replaceWithTestData();
  $("#backup").onclick = () =>
    download(
      "campo-backup-" + today() + ".json",
      JSON.stringify(db, null, 2),
      "application/json",
    );
  $("#pin").onclick = async () => {
    if (editUnlocked)
      toast("Edição e exclusão já estão liberadas nesta sessão.");
    else await authorize();
  };
  if (currentRole === "tecnico") {
    $("#pin-info").remove();
    $("#pin").remove();
  }
  const restore = $("#restore");
  restore.onchange = async (e) => {
    const attempt = ++restoreAttempt;
    const fromDialog = $("#modal").open;
    const active = () => attempt === restoreAttempt && canManageAnimal();
    try {
      const file = e.target.files[0];
      if (!file) return;
      e.target.value = "";
      const text = await file.text();
      if (!active() || $("#restore") !== restore || (fromDialog && !$("#modal").open)) return;
      const imported = JSON.parse(text);
      const restored = validateBackup(imported, {normalizeLots: true});
      if (
        (await authorize()) && active() &&
        confirm("Substituir os registros locais por esta cópia?")
      ) {
        const previous = db;
        db = restored;
        try { save(); } catch (error) { db = previous; throw error; }
        $("#modal").close();
        render();
      }
    } catch (error) {
      if (active()) toast(error instanceof SyntaxError ? "Arquivo JSON inválido. Selecione uma cópia de segurança." : error.message || "Não foi possível restaurar o backup.");
    }
  };
};

document.querySelectorAll("[data-tab]").forEach(
  (b) =>
    (b.onclick = () => {
      tab = b.dataset.tab;
      render();
    }),
);

async function enterFarm(e) {
  e.preventDefault();
  const attempt = ++loginAttempt;
  if (storageError) {
    $("#login-error").textContent = "Não foi possível ler os dados locais. Os registros originais foram preservados. Baixe uma cópia para recuperação antes de limpar os dados do navegador.";
    if (storedData) download("campo-recuperacao.json", storedData, "application/json");
    return;
  }
  const user = $("#login-user").value.trim().toLowerCase();
  let digest;
  try {
    digest = await hash($("#login-password").value);
  } catch {
    if (attempt === loginAttempt)
      $("#login-error").textContent = "Não foi possível verificar o login. Tente novamente.";
    return;
  }
  if (attempt !== loginAttempt) return;
  if (Object.hasOwn(LOGIN_HASHES, user) && digest === LOGIN_HASHES[user]) {
    signedIn = true;
    currentRole = user;
    editUnlocked = user === "tecnico";
    document.body.classList.add("signed-in");
    $("#login-password").value = "";
    $("#login-error").textContent = "";
    tab = "consulta";
    render();
  } else {
    $("#login-error").textContent = "Login ou senha incorretos.";
    $("#login-password").value = "";
    $("#login-password").focus();
  }
}

$("#login-form").onsubmit = enterFarm;
$("#login-enter").onclick = enterFarm;
$("#login-form").onkeydown = e => {
  if (e.key === "Enter" && !e.isComposing) enterFarm(e);
};
$("#login-enter").disabled = false;

$("#logout").onclick = () => {
  loginAttempt++;
  restoreAttempt++;
  signedIn = false;
  currentRole = null;
  editUnlocked = false;
  if ($("#modal").open) $("#modal").close();
  document.body.classList.remove("signed-in");
  for (const id of ["#modalbody", "#view", "#stats", "#toast"]) $(id).textContent = "";
  if (typeof activeDownloadUrl !== "undefined" && activeDownloadUrl) {
    URL.revokeObjectURL(activeDownloadUrl);
    activeDownloadUrl = null;
  }
  $("#login-form").reset();
  $("#login-error").textContent = "";
  $("#login-user").focus();
};

$("#login-error").textContent = "";
if (!storageError) {
  try { db = validateBackup(db, {normalizeLots: true}); } catch (error) { storageError = error; }
}
if (storageError) {
  $("#login-error").textContent = "Os dados locais não puderam ser lidos. Entre para obter uma cópia de recuperação.";
}
