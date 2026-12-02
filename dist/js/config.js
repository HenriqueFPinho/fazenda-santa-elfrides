// Configuração e estado local

let storageError = null;
let storedData = null;
let db = {animals: [], session: []};
const STORAGE_KEY = "campo-v1";
try {
  storedData = localStorage.getItem(STORAGE_KEY);
  if (storedData) db = JSON.parse(storedData);
  if (!db || !Array.isArray(db.animals) || !Array.isArray(db.session)) throw Error("Formato inválido.");
} catch (error) {
  storageError = error;
  db = {animals: [], session: []};
}

class StorageConflictError extends Error {
  constructor() {
    super("Os registros mudaram em outra aba. Recarregue o site antes de continuar.");
  }
}

function persist(data) {
  if (localStorage.getItem(STORAGE_KEY) !== storedData) throw new StorageConflictError();
  const snapshot = JSON.stringify(data);
  localStorage.setItem(STORAGE_KEY, snapshot);
  storedData = snapshot;
}

function storageWriteMessage(error, fallback) {
  return error instanceof StorageConflictError ? error.message : fallback;
}

let tab = "consulta";

const PROFILE_FIELDS = ["age", "sex", "breed", "arrival", "origin", "from", "entryPriceKg", "lot"];

let signedIn = false;

let editUnlocked = false;

let currentRole = null;

const SECURITY_HASH =
  "688e86ef1bc1bf27cac386b180b23cf3c8bb3d50b634c69a5d38bb8283438772";

const LOGIN_HASH = "03ac674216f3e15c761ee1a5e255f067953623c8b388b4459e13f978d7c846f4";

const LOGIN_HASHES = {admin: LOGIN_HASH, 'tecnico': '9a7d2d43f18e7692d82d13422f6c7c11aff4b62b7a546ea48786a98c9c97762a', 'operador': '8ee28b2718a9dbebe49602d39cdf452254622aca8669718b8d0621776a20aba5', 'visual': '4b9a7f50c0bb198c6f5414c5a8459f5d216d34ab521ea94c060ea35cac66f900'};

const DEPARTED_MESSAGE =
  "O animal verificado não pode mais ter informações alteradas, pois não está presente no campo. Caso necessário, entre em contato com a equipe responsável pelo sistema.";
