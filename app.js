/* ============================================================
   Um Ano na Palavra — lógica do app
   Tudo fica salvo no próprio celular (localStorage).
   ============================================================ */
"use strict";

const STORE_KEY = "anoPalavra";           // mesmo nome usado no artefato
/* Versões da Bíblia no YouVersion: código usado nos links. Se uma versão não
   tiver áudio lá, ponha audio: false; o botão Ouvir usa a NVI. */
const VERSAO_PADRAO = "NVI";
const VERSOES = {
  NVI: { id: 129,  nome: "Nova Versão Internacional" },
  NAA: { id: 1840, nome: "Nova Almeida Atualizada" },
  ARA: { id: 1608, nome: "Almeida Revista e Atualizada" },
  ARC: { id: 212,  nome: "Almeida Revista e Corrigida" },
  NVT: { id: 1930, nome: "Nova Versão Transformadora" },
};
const VERSAO_DEVOCIONAL = "NVI";   // versão usada para escrever os devocionais
const MS_DAY = 86400000;

const $ = (id) => document.getElementById(id);

/* ---------- planos de leitura (arquivos em data/planos/, feitos por scripts/gerar_planos.py) ---------- */

const PADRAO = "padrao-365";   // plano de quem começou antes de haver vários planos

/* Planos que já têm devocional (texto e áudio). Para acrescentar um plano novo,
   ponha o id dele aqui depois de gerar data/devocionais/<id>.json e audio/<id>/
   (veja o README, "Devocionais de outros planos"). */
const DEVO_PLANOS = ["padrao-365", "cronologico-365", "canonico-365"];
// o plano padrão de 1 ano usa os caminhos antigos; os outros, uma pasta por plano
const devoJsonPath = (id) => (id === PADRAO ? "data/devocionais.json" : "data/devocionais/" + id + ".json");
const audioDir = (id) => (id === PADRAO ? "audio/" : "audio/" + id + "/");
const METODOS = [
  { id: "padrao", nome: "Método Um Ano na Palavra", selo: "Método do autor", ritmos: [365, 182, 91], inicial: 365,
    linha: "Antigo e Novo Testamento, Salmos e Provérbios todo dia",
    tempo: { 365: "cerca de 4 capítulos por dia (15 a 20 min)", 182: "cerca de 8 capítulos por dia (35 min)", 91: "cerca de 14 capítulos por dia (1 hora)" } },
  { id: "cronologico", nome: "Cronológico", ritmos: [365, 182, 91], inicial: 365,
    linha: "A Bíblia na ordem em que os fatos aconteceram",
    tempo: { 365: "cerca de 3 capítulos por dia (15 min)", 182: "cerca de 6 a 7 capítulos por dia (30 min)", 91: "cerca de 13 capítulos por dia (1 hora)" } },
  { id: "canonico", nome: "Do começo ao fim", ritmos: [365, 182, 91], inicial: 365,
    linha: "De Gênesis a Apocalipse, livro após livro",
    tempo: { 365: "cerca de 3 capítulos por dia (15 min)", 182: "cerca de 6 a 7 capítulos por dia (30 min)", 91: "cerca de 13 capítulos por dia (1 hora)" } },
  // por Testamento: o ritmo é escolhido no próprio cartão
  { id: "at", nome: "Antigo Testamento", testamento: true, ritmos: [90, 180, 365], inicial: 180, intenso: 90,
    linha: "De Gênesis a Malaquias · 929 capítulos",
    tempo: { 90: "≈ 10 capítulos · 45–55 min", 180: "≈ 5 capítulos · 20–25 min", 365: "≈ 2 a 3 capítulos · 10–15 min" } },
  { id: "nt", nome: "Novo Testamento", testamento: true, ritmos: [90, 180, 365], inicial: 90,
    linha: "De Mateus a Apocalipse · 260 capítulos",
    tempo: { 90: "≈ 3 capítulos · 12–15 min", 180: "≈ 1 a 2 capítulos · 6–8 min", 365: "≈ 1 capítulo ou metade · 3–5 min" } },
];
const RITMOS = {
  365: { nome: "Em 1 ano", vezes: "Leitura da Bíblia 1 vez por ano" },
  182: { nome: "Em 6 meses", vezes: "Leitura da Bíblia 2 vezes por ano" },
  91:  { nome: "Em 3 meses", vezes: "Leitura da Bíblia 4 vezes por ano" },
  180: { nome: "Em 6 meses" },
  90:  { nome: "Em 3 meses" },
};
const ritmoCurto = (d) => RITMOS[d].nome.replace("Em ", "");
const selosDe = (m) => [m.selo, DEVO_PLANOS.some((id) => id.startsWith(m.id + "-")) ? "Devocional" : ""].filter(Boolean);
const metodoDe = (id) => METODOS.find((m) => m.id === id.split("-")[0]) || METODOS[0];
const diasDe = (id) => Number(id.split("-")[1]);
const planoValido = (id) => typeof id === "string" && METODOS.some((m) => m.ritmos.some((r) => id === m.id + "-" + r));
function nomePlano(id) {
  const d = diasDe(id);
  return metodoDe(id).nome + " · " + ritmoCurto(d);
}

// os 66 livros: código do YouVersion | sigla | nome | quantidade de capítulos
const LIVROS = (
  "GEN|Gn|Gênesis|50;EXO|Êx|Êxodo|40;LEV|Lv|Levítico|27;NUM|Nm|Números|36;DEU|Dt|Deuteronômio|34;" +
  "JOS|Js|Josué|24;JDG|Jz|Juízes|21;RUT|Rt|Rute|4;1SA|1Sm|1 Samuel|31;2SA|2Sm|2 Samuel|24;" +
  "1KI|1Rs|1 Reis|22;2KI|2Rs|2 Reis|25;1CH|1Cr|1 Crônicas|29;2CH|2Cr|2 Crônicas|36;EZR|Ed|Esdras|10;" +
  "NEH|Ne|Neemias|13;EST|Et|Ester|10;JOB|Jó|Jó|42;PSA|Sl|Salmos|150;PRO|Pv|Provérbios|31;" +
  "ECC|Ec|Eclesiastes|12;SNG|Ct|Cânticos|8;ISA|Is|Isaías|66;JER|Jr|Jeremias|52;LAM|Lm|Lamentações|5;" +
  "EZK|Ez|Ezequiel|48;DAN|Dn|Daniel|12;HOS|Os|Oseias|14;JOL|Jl|Joel|3;AMO|Am|Amós|9;" +
  "OBA|Ob|Obadias|1;JON|Jn|Jonas|4;MIC|Mq|Miqueias|7;NAM|Na|Naum|3;HAB|Hc|Habacuque|3;" +
  "ZEP|Sf|Sofonias|3;HAG|Ag|Ageu|2;ZEC|Zc|Zacarias|14;MAL|Ml|Malaquias|4;MAT|Mt|Mateus|28;" +
  "MRK|Mc|Marcos|16;LUK|Lc|Lucas|24;JHN|Jo|João|21;ACT|At|Atos|28;ROM|Rm|Romanos|16;" +
  "1CO|1Co|1 Coríntios|16;2CO|2Co|2 Coríntios|13;GAL|Gl|Gálatas|6;EPH|Ef|Efésios|6;PHP|Fp|Filipenses|4;" +
  "COL|Cl|Colossenses|4;1TH|1Ts|1 Tessalonicenses|5;2TH|2Ts|2 Tessalonicenses|3;1TI|1Tm|1 Timóteo|6;2TI|2Tm|2 Timóteo|4;" +
  "TIT|Tt|Tito|3;PHM|Fm|Filemom|1;HEB|Hb|Hebreus|13;JAS|Tg|Tiago|5;1PE|1Pe|1 Pedro|5;" +
  "2PE|2Pe|2 Pedro|3;1JN|1Jo|1 João|5;2JN|2Jo|2 João|1;3JN|3Jo|3 João|1;JUD|Jd|Judas|1;" +
  "REV|Ap|Apocalipse|22"
).split(";").map((l) => { const [u, sigla, n, caps] = l.split("|"); return { u, sigla, n, caps: Number(caps) }; });
const LIVRO = Object.fromEntries(LIVROS.map((l) => [l.u, l]));

const NT = new Set("MAT MRK LUK JHN ACT ROM 1CO 2CO GAL EPH PHP COL 1TH 2TH 1TI 2TI TIT PHM HEB JAS 1PE 2PE 1JN 2JN 3JN JUD REV".split(" "));
const secOf = (u) => (u === "PSA" ? "ps" : u === "PRO" ? "pv" : NT.has(u) ? "nt" : "at");

let PLAN = [];        // um item por dia; cada dia é uma lista de leituras (vazia = dia livre)
let TOTAL = 365;
// state.checks: { "dia:chave": 1 }, ex.: "4:at0". Os outros planos ficam guardados em state.guardados
// versao: versão da Bíblia nos links; ultimo: último capítulo aberto na aba Bíblia ({u, c})
let state = { plano: PADRAO, start: null, checks: {}, guardados: {}, versao: VERSAO_PADRAO, ultimo: null };

/* Os planos por Testamento não têm devocional próprio: reaproveitam os do Do começo ao fim
   (assim que "canonico-365" entrar em DEVO_PLANOS). */
const DEVO_TESTAMENTOS = "canonico-365";
const ehTestamento = (id) => !!metodoDe(id).testamento;
/** de que plano vêm os devocionais (texto e áudio) do plano id; null = não tem */
function fonteDevo(id) {
  if (DEVO_PLANOS.includes(id)) return id;
  return ehTestamento(id) && DEVO_PLANOS.includes(DEVO_TESTAMENTOS) ? DEVO_TESTAMENTOS : null;
}
const hasDevo = () => !!fonteDevo(state.plano);
let cur = 0;           // dia que está na tela (0 = Dia 1)
let tab = "hoje";
let lastToday = null;  // para perceber a virada do dia com o app aberto

/* ---------- datas ---------- */

function ymd(d) {
  return d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") + "-" + String(d.getDate()).padStart(2, "0");
}
function parseYmd(s) {
  const [y, m, d] = s.split("-").map(Number);
  return new Date(y, m - 1, d);
}
/** índice do dia de hoje no plano (pode ser negativo antes do início, ou > 364 depois do fim) */
function todayIdx() {
  const hoje = parseYmd(ymd(new Date()));
  return Math.round((hoje - parseYmd(state.start)) / MS_DAY);
}
const clamp = (i) => Math.max(0, Math.min(TOTAL - 1, i));
function dateOf(i) {
  const d = parseYmd(state.start);
  d.setDate(d.getDate() + i);
  return d;
}
function fmtDate(d) {
  const s = d.toLocaleDateString("pt-BR", { weekday: "long", day: "numeric", month: "long", year: "numeric" });
  return s.charAt(0).toUpperCase() + s.slice(1);
}
const plural = (n, um, varios) => n + " " + (n === 1 ? um : varios);

/* ---------- leituras ---------- */

function refLabel(p) {
  if (p.a && p.f) return p.n + " " + p.c + ":" + p.a + "-" + p.f + ":" + p.b;  // Êxodo 11:1-12:21
  if (p.a) return p.n + " " + p.c + ":" + p.a + "-" + p.b;                     // Mateus 5:1-24
  if (p.f) return p.n + " " + p.c + "-" + p.f;                                 // Gênesis 1-4
  return p.n + " " + p.c;
}
function readUrl(p) {
  // trechos de vários capítulos abrem no primeiro; dali a pessoa segue lendo
  return bibleUrl("bible", state.versao, p.u + "." + p.c + (p.a && !p.f ? "." + p.a + "-" + p.b : ""));
}
const versaoAudio = () => (VERSOES[state.versao].audio === false ? VERSAO_PADRAO : state.versao);
function listenUrl(p) {
  return bibleUrl("audio-bible", versaoAudio(), p.u + "." + p.c);
}
function bibleUrl(tipo, versao, ref) {
  return "https://www.bible.com/" + tipo + "/" + VERSOES[versao].id + "/" + ref + "." + versao;
}

/** todas as leituras de um dia, cada uma com sua chave de marcação: seção + posição (at0, at1, nt0, ps0, pv0) */
function dayItems(i) {
  const n = {};
  return (PLAN[i] || []).map((p) => {
    const sec = secOf(p.u);
    n[sec] = (n[sec] || 0) + 1;
    return { sec, key: sec + (n[sec] - 1), p };
  });
}
const isFree = (i) => !(PLAN[i] && PLAN[i].length);
/** -1 = dia livre, 0 = nada lido, 1 = em andamento, 2 = concluído */
function dayStatus(i) {
  const it = dayItems(i);
  if (!it.length) return -1;
  const n = it.filter((x) => state.checks[i + ":" + x.key]).length;
  return n === 0 ? 0 : n === it.length ? 2 : 1;
}
function doneCount() {
  let n = 0;
  for (let i = 0; i < TOTAL; i++) if (dayStatus(i) === 2) n++;
  return n;
}
/** quantos dias do plano têm leitura */
function readingDays() {
  let n = 0;
  for (let i = 0; i < TOTAL; i++) if (!isFree(i)) n++;
  return n;
}
/** dias seguidos concluídos até hoje (se hoje ainda não terminou, conta até ontem; dias livres não quebram) */
function streak() {
  const t = todayIdx();
  if (t < 0) return 0;
  let s = 0;
  for (let i = clamp(t); i >= 0; i--) {
    const st = dayStatus(i);
    if (st === 2) s++;
    else if (st === -1 || i === t) continue;
    else break;
  }
  return s;
}

/* ---------- salvar ---------- */

/** antes de haver vários planos, o Salmo e o Provérbio do dia eram "ps" e "pv"; agora são "ps0" e "pv0" */
function migrateChecks(checks) {
  const out = {};
  for (const [k, v] of Object.entries(checks || {})) {
    if (!v) continue;
    out[/:(ps|pv)$/.test(k) ? k + "0" : k] = 1;
  }
  return out;
}

/** o plano salvo não existe mais no app (M'Cheyne, Navegadores): guarda o progresso dele
    e passa para o Método Um Ano na Palavra, sem misturar as marcações dos dois */
function sairDePlanoRemovido() {
  state.guardados[state.plano] = { start: state.start, checks: state.checks };
  const g = state.guardados[PADRAO];
  delete state.guardados[PADRAO];
  state.plano = PADRAO;
  state.start = g ? g.start : ymd(new Date());
  state.checks = g ? g.checks : {};
}

function load() {
  try {
    const s = JSON.parse(localStorage.getItem(STORE_KEY) || "null");
    if (s && s.start) {
      const antigo = !s.plano;   // salvo antes de haver vários planos: é o plano padrão
      state = {
        plano: s.plano || PADRAO,
        start: s.start,
        checks: antigo ? migrateChecks(s.checks) : s.checks || {},
        guardados: s.guardados && typeof s.guardados === "object" ? s.guardados : {},
        versao: VERSOES[s.versao] ? s.versao : VERSAO_PADRAO,
        ultimo: s.ultimo && LIVRO[s.ultimo.u] ? s.ultimo : null,
      };
      const removido = !planoValido(state.plano);
      if (removido) sairDePlanoRemovido();
      if (antigo || removido) save();
    }
  } catch (e) { /* dado corrompido: começa do zero */ }
}

async function loadPlan(id) {
  const fonte = fonteDevo(id);
  const [res, devos, resFonte] = await Promise.all([
    fetch("data/planos/" + id + ".json"),
    !fonte ? Promise.resolve({})
      // versão paga: os devocionais vêm da pasta privada do Supabase (conta.js)
      : Conta.ativa ? Conta.baixarJson(devoJsonPath(fonte))
      : fetch(devoJsonPath(fonte)).then((r) => (r.ok ? r.json() : {})).catch(() => ({})),
    fonte && fonte !== id ? fetch("data/planos/" + fonte + ".json") : null,
  ]);
  if (!res.ok || (resFonte && !resFonte.ok)) throw new Error("plano");
  const plano = await res.json();
  DEVO_DIAS = resFonte ? casarDevocionais(plano, await resFonte.json()) : null;
  PLAN = plano;
  TOTAL = PLAN.length;
  DEVOS = devos;
  devoPick = 0;
  audioDay = null;   // o áudio carregado era do plano anterior
}
function save() {
  try { localStorage.setItem(STORE_KEY, JSON.stringify(state)); } catch (e) { /* sem espaço */ }
}
function askPersistentStorage() {
  if (navigator.storage && navigator.storage.persist) navigator.storage.persist().catch(() => {});
}

/* ---------- desenho da aba Hoje ---------- */

const SEC_NAMES = { at: "Antigo Testamento", nt: "Novo Testamento", ps: "Salmos", pv: "Provérbios" };

function icon(id, cls) {
  return '<svg class="icon' + (cls ? " " + cls : "") + '" aria-hidden="true"><use href="#' + id + '"/></svg>';
}

function readingRow(x) {
  const on = !!state.checks[cur + ":" + x.key];
  const ref = refLabel(x.p);
  const refNoBreak = ref.replace(/ /g, " "); // não quebra "1 Tessalonicenses 1" no meio
  return (
    '<div class="reading">' +
      '<button class="check" type="button" data-k="' + x.key + '" aria-pressed="' + on + '" aria-label="Marcar ' + ref + ' como lido">' +
        "<i>" + icon("i-check") + "</i>" +
      "</button>" +
      '<span class="ref' + (on ? " done" : "") + '">' + refNoBreak + "</span>" +
      '<span class="links">' +
        '<a class="lnk" href="' + readUrl(x.p) + '" target="_blank" rel="noopener" aria-label="Ler ' + ref + ' na ' + state.versao + '">' + icon("i-read") + "Ler</a>" +
        '<a class="lnk" href="' + listenUrl(x.p) + '" target="_blank" rel="noopener" aria-label="Ouvir ' + ref + ' na ' + versaoAudio() + '">' + icon("i-listen") + "Ouvir</a>" +
      "</span>" +
    "</div>"
  );
}

function section(sec, items) {
  if (!items.length) return "";
  return '<section class="sec ' + sec + '" aria-label="' + SEC_NAMES[sec] + '">' +
    '<h2 class="label">' + SEC_NAMES[sec] + "</h2>" + items.map(readingRow).join("") + "</section>";
}

function renderHoje() {
  const t = todayIdx();

  $("dayN").textContent = "Dia " + (cur + 1) + " de " + TOTAL;
  $("dayD").textContent = fmtDate(dateOf(cur));
  $("prev").disabled = cur === 0;
  $("next").disabled = cur === TOTAL - 1;
  $("todayBtn").classList.toggle("hide", t < 0 || clamp(t) === cur);

  const done = doneCount(), total = readingDays();
  const pct = Math.round((done / total) * 100);
  $("barFill").style.width = ((done / total) * 100).toFixed(1) + "%";
  $("bar").setAttribute("aria-valuenow", pct);
  const s = streak();
  $("stats").textContent = plural(done, "dia concluído", "dias concluídos") + " · " + plural(s, "dia seguido", "dias seguidos");

  // avisos: antes do início, depois do fim e dia livre
  const notice = $("notice");
  if (t < 0) {
    notice.innerHTML = "<strong>Começa em " + plural(-t, "dia", "dias") + "</strong><p>Enquanto isso, veja como será o primeiro dia.</p>";
    notice.classList.remove("hide");
  } else if (done === total) {
    const oque = ehTestamento(state.plano) ? "o " + metodoDe(state.plano).nome + " inteiro" : "a Bíblia inteira";
    notice.innerHTML = "<strong>Parabéns! Você concluiu o plano.</strong><p>Foram " + TOTAL + " dias com " + oque + ". Glória a Deus por cada página!</p>" + botaoRecomecar;
    notice.classList.remove("hide");
  } else if (t >= TOTAL) {
    notice.innerHTML = "<strong>O plano chegou ao último dia</strong><p>" + (total - done === 1 ? "Falta 1 dia" : "Faltam " + (total - done) + " dias") + " para concluir. Continue no seu ritmo ou, se preferir, recomece.</p>" + botaoRecomecar;
    notice.classList.remove("hide");
  } else if (isFree(cur)) {
    notice.innerHTML = "<strong>Dia livre</strong><p>Hoje não tem leitura nova. Aproveite para pôr em dia o que ficou para trás, ou para reler um trecho que marcou você.</p>";
    notice.classList.remove("hide");
  } else {
    notice.classList.add("hide");
  }

  const rec = notice.querySelector("[data-recomecar]");
  if (rec) rec.onclick = recomecar;

  // blocos coloridos
  const items = dayItems(cur);
  const of = (sec) => items.filter((x) => x.sec === sec);
  let html = section("at", of("at")) + section("nt", of("nt"));
  html += of("ps").length && of("pv").length
    ? '<div class="pair">' + section("ps", of("ps")) + section("pv", of("pv")) + "</div>"
    : section("ps", of("ps")) + section("pv", of("pv"));
  $("readings").innerHTML = html;
  $("audioNota").classList.toggle("hide", versaoAudio() === state.versao || isFree(cur));
  $("readings").querySelectorAll(".check").forEach((b) => (b.onclick = () => toggle(b.dataset.k)));

  const ok = dayStatus(cur) === 2;
  $("allOk").classList.toggle("hide", !ok);
  $("allOk").querySelector("span").textContent =
    cur === t ? "Leitura de hoje concluída! Glória a Deus." : "Leitura do dia " + (cur + 1) + " concluída! Glória a Deus.";

  const soLeitura = hasDevo() && !!DEVO_DIAS && !devoList(cur).length;
  $("devoBtn").classList.toggle("hide", !hasDevo() || soLeitura);
  $("soLeitura").classList.toggle("hide", !soLeitura);
  $("soLeitura").textContent = textoSoLeitura();
  $("devoBtnText").textContent = cur === t ? "Devocional de hoje" : "Devocional do dia " + (cur + 1);
}

const botaoRecomecar = '<button class="btn-main" type="button" data-recomecar>Recomeçar</button>';

function recomecar() {
  if (!confirm("Recomeçar o plano do dia 1, a partir de hoje? As marcações deste plano serão apagadas.")) return;
  state.checks = {};
  state.start = ymd(new Date());
  save();
  cur = 0;
  devoPick = 0;
  showTab("hoje");
  autoCacheAudios();
}

function toggle(key) {
  const k = cur + ":" + key;
  if (state.checks[k]) delete state.checks[k];
  else state.checks[k] = 1;
  save();
  renderHoje();
}

/* ============================================================
   Aba Devocional
   ============================================================ */

let DEVOS = {};          // devocionais do plano atual: { "1": {...}, "2": {...} }
const AUDIO_CACHE = "audios-v1";

function esc(s) {
  return String(s ?? "").replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
}
function paras(s) {
  return String(s || "").split(/\n+/).filter(Boolean).map((p) => "<p>" + esc(p) + "</p>").join("");
}
function verseUrl(v) {
  return bibleUrl("bible", state.versao, v.u + "." + v.c + "." + v.v + (v.ate ? "-" + v.ate : ""));
}

/* Nos planos por Testamento, um dia pode ter nenhum, um ou mais devocionais.
   DEVO_DIAS[dia] = os devocionais daquele dia; null = plano comum (um por dia).
   "j" é sempre o número do devocional na fonte (0 = o primeiro); "i", o dia do plano. */
let DEVO_DIAS = null;
let devoPick = 0;        // qual dos devocionais do dia está na tela

const capitulosDe = (leituras) => leituras.flatMap((p) =>
  Array.from({ length: (p.f || p.c) - p.c + 1 }, (_, k) => p.u + "." + (p.c + k)));

/** cada devocional vai para o dia em que a pessoa termina de ler o trecho dele (nunca se repete) */
function casarDevocionais(plano, fonte) {
  const ultimoDia = {};
  plano.forEach((leituras, i) => capitulosDe(leituras).forEach((c) => (ultimoDia[c] = i)));
  const dias = plano.map(() => []);
  fonte.forEach((leituras, j) => {
    const caps = capitulosDe(leituras);
    if (!(caps[0] in ultimoDia)) return;   // começa no outro Testamento
    const dia = Math.max(...caps.filter((c) => c in ultimoDia).map((c) => ultimoDia[c]));
    dias[dia].push({ j, ref: leituras.map(refLabel).join("; ") });
  });
  return dias;
}

const devoAt = (j) => (hasDevo() ? DEVOS[String(j + 1)] : undefined);
/** devocionais do dia i: [{ j, ref }] (ref só nos planos por Testamento) */
const devoList = (i) => (!hasDevo() ? [] : (DEVO_DIAS ? DEVO_DIAS[i] || [] : [{ j: i }]).filter((x) => devoAt(x.j)));
const devoAtual = () => devoList(cur)[devoPick] || devoList(cur)[0];
const devoOf = (i) => { const x = i === cur ? devoAtual() : devoList(i)[0]; return x && devoAt(x.j); };
const textoSoLeitura = () => (cur === todayIdx() ? "Hoje é dia só de leitura" : "Dia só de leitura");
const audioPath = (i) => audioDir(fonteDevo(state.plano)) + "dia-" + String(i + 1).padStart(3, "0") + ".mp3";
/** endereço para baixar o áudio: no site aberto é o próprio arquivo; na versão paga, um link temporário.
    No aparelho ele fica guardado sempre com o nome de audioPath, para achar sem internet. */
const audioFetchUrl = async (i) => (Conta.ativa ? Conta.urlAssinada(audioPath(i)) : new URL(audioPath(i), location.href).href);

function renderDevo() {
  const d = devoOf(cur);
  $("devoLabel").textContent = "Devocional · Dia " + (cur + 1);
  $("devoPrev").disabled = cur === 0;
  $("devoNext").disabled = cur === TOTAL - 1;
  const el = $("devo");
  if (!d) {
    el.innerHTML =
      DEVO_DIAS
        ? '<h1 class="devo-title">' + textoSoLeitura() + "</h1>" +
          '<p class="muted">O próximo devocional aparece no dia em que você terminar o trecho dele. As leituras estão na aba Hoje.</p>'
        : '<h1 class="devo-title">Em preparação</h1>' +
          '<p class="muted">O devocional deste dia ainda não está pronto. As leituras do dia continuam na aba Hoje.</p>';
    $("player").classList.add("hide");
    document.body.classList.remove("with-player");
    return;
  }
  el.innerHTML =
    '<h1 class="devo-title">' + esc(d.titulo) + "</h1>" +
    outrosDevos() +
    '<h2 class="label devo-lab">' + (DEVO_DIAS ? "O que você leu: " + esc(devoAtual().ref) : "O que você leu hoje") + "</h2>" + paras(d.resumo) +
    '<div class="key-verse">' +
      '<span class="label">Versículo-chave</span>' +
      "<strong>" + esc(d.versiculo.ref) + ' <span class="badge">' + VERSAO_DEVOCIONAL + "</span></strong>" +
      '<a href="' + verseUrl(d.versiculo) + '" target="_blank" rel="noopener">' + icon("i-read") + "ler na " + state.versao + "</a>" +
    "</div>" +
    '<h2 class="label devo-lab">Reflexão</h2>' + paras(d.reflexao) +
    '<h2 class="label devo-lab">Para aprender mais</h2>' + paras(d.curiosidade) +
    '<h2 class="label devo-lab">Para viver hoje</h2>' + paras(d.aplicacao) +
    '<div class="prayer"><h2 class="label">Vamos orar</h2>' + paras(d.oracao) + "</div>" +
    '<div class="question"><h2 class="label">Para meditar ao longo do dia</h2>' + paras(d.pergunta) + "</div>";
  el.querySelectorAll("[data-pick]").forEach((b) => (b.onclick = () => {
    devoPick = Number(b.dataset.pick);
    renderDevo();
    window.scrollTo(0, 0);
  }));
  $("player").classList.remove("hide");
  document.body.classList.add("with-player");
  preparePlayer();
}

/** quando o dia tem mais de um devocional: links para os outros */
function outrosDevos() {
  const lista = devoList(cur);
  if (lista.length < 2) return "";
  const x = devoAtual();
  return '<div class="more-devos"><p class="hint">Este dia tem ' + lista.length + " devocionais. Veja também:</p>" +
    lista.map((y, k) => (y.j === x.j ? "" :
      '<button type="button" class="link-btn" data-pick="' + k + '">' + esc(devoAt(y.j).titulo) + " · " + esc(y.ref) + "</button>")).join("") + "</div>";
}

/* ---------- player de áudio ---------- */

const audio = new Audio();
audio.preload = "metadata";
let audioDay = null;      // de que devocional é o áudio carregado
let audioObjectUrl = null;
let speaking = false;     // plano B: voz do celular

function fmtTime(s) {
  if (!isFinite(s) || s < 0) s = 0;
  s = Math.floor(s);
  return Math.floor(s / 60) + ":" + String(s % 60).padStart(2, "0");
}

function setPlayIcon(playing) {
  $("playBtn").innerHTML = icon(playing ? "i-pause" : "i-play");
  $("playBtn").setAttribute("aria-label", playing ? "Pausar devocional" : "Ouvir devocional");
}

function stopAudio() {
  audio.pause();
  stopSpeech();
  setPlayIcon(false);
}

/** aponta o player para o áudio do devocional na tela (sem tocar) */
function preparePlayer() {
  const { j } = devoAtual();
  if (audioDay === j) return;
  stopAudio();
  audioDay = j;
  if (audioObjectUrl) { URL.revokeObjectURL(audioObjectUrl); audioObjectUrl = null; }
  audio.removeAttribute("src");
  audio.load();
  $("seek").value = 0;
  $("seek").disabled = true;
  $("tNow").textContent = "0:00";
  $("tTotal").textContent = "--:--";
  $("playerNote").classList.add("hide");
}

/** procura o áudio guardado no aparelho; se não tiver, usa o da internet */
async function audioSource(i) {
  const url = new URL(audioPath(i), location.href).href;
  try {
    if ("caches" in window) {
      const hit = await caches.match(url);
      if (hit) {
        audioObjectUrl = URL.createObjectURL(await hit.blob());
        return audioObjectUrl;
      }
    }
  } catch (e) { /* sem cache */ }
  if (!navigator.onLine) return null;
  try { return await audioFetchUrl(i); } catch (e) { return null; }
}

async function togglePlay() {
  if (speaking) { stopSpeech(); return; }
  if (!audio.paused) { audio.pause(); return; }
  if (!audio.src) {
    const src = await audioSource(devoAtual().j);
    if (!src) { speakDevo(); return; }
    audio.src = src;
  }
  try {
    await audio.play();
  } catch (e) {
    // não deu para tocar o MP3 (sem internet ou arquivo faltando): usa a voz do celular
    speakDevo();
  }
}

function setupMediaSession() {
  if (!("mediaSession" in navigator)) return;
  const d = devoOf(cur);
  navigator.mediaSession.metadata = new MediaMetadata({
    title: d ? d.titulo : "Devocional",
    artist: "Um Ano na Palavra · Dia " + (cur + 1),
    artwork: [{ src: "icons/logo.svg", sizes: "112x112", type: "image/svg+xml" }],
  });
  const ms = navigator.mediaSession;
  ms.setActionHandler("play", () => audio.play());
  ms.setActionHandler("pause", () => audio.pause());
  ms.setActionHandler("seekbackward", () => (audio.currentTime = Math.max(0, audio.currentTime - 15)));
  ms.setActionHandler("seekforward", () => (audio.currentTime = Math.min(audio.duration || 0, audio.currentTime + 15)));
  try {
    ms.setActionHandler("seekto", (e) => (audio.currentTime = e.seekTime));
  } catch (e) { /* navegador antigo */ }
}

function bindAudio() {
  audio.addEventListener("play", () => { setPlayIcon(true); setupMediaSession(); });
  audio.addEventListener("pause", () => setPlayIcon(false));
  audio.addEventListener("ended", () => setPlayIcon(false));
  audio.addEventListener("loadedmetadata", () => {
    $("tTotal").textContent = fmtTime(audio.duration);
    $("seek").disabled = false;
  });
  audio.addEventListener("timeupdate", () => {
    if (!audio.duration) return;
    if (!seeking) $("seek").value = Math.round((audio.currentTime / audio.duration) * 1000);
    $("tNow").textContent = fmtTime(audio.currentTime);
    if ("mediaSession" in navigator && navigator.mediaSession.setPositionState) {
      try {
        navigator.mediaSession.setPositionState({ duration: audio.duration, position: audio.currentTime, playbackRate: 1 });
      } catch (e) { /* ignora */ }
    }
  });
  let seeking = false;
  const seek = $("seek");
  seek.addEventListener("input", () => {
    seeking = true;
    if (audio.duration) $("tNow").textContent = fmtTime((seek.value / 1000) * audio.duration);
  });
  seek.addEventListener("change", () => {
    if (audio.duration) audio.currentTime = (seek.value / 1000) * audio.duration;
    seeking = false;
  });
  $("playBtn").onclick = togglePlay;
}

/* ---------- plano B: voz do celular (Web Speech API) ---------- */

function devoSpeechText(d) {
  return [
    d.titulo + ".",
    "O que você leu hoje.", d.resumo,
    "Versículo-chave: " + d.versiculo.ref + ".",
    "Reflexão.", d.reflexao,
    "Para aprender mais.", d.curiosidade,
    "Para viver hoje.", d.aplicacao,
    "Vamos orar.", d.oracao,
    "Para meditar ao longo do dia.", d.pergunta,
  ].join("\n");
}

function speakDevo() {
  const d = devoOf(cur);
  const note = $("playerNote");
  if (!d || !("speechSynthesis" in window)) {
    note.textContent = "Áudio indisponível sem internet.";
    note.classList.remove("hide");
    return;
  }
  const voices = speechSynthesis.getVoices();
  const voice = voices.find((v) => /pt[-_]BR/i.test(v.lang)) || voices.find((v) => /^pt/i.test(v.lang));
  const pieces = devoSpeechText(d).match(/[^.!?\n]+[.!?]*/g) || [];
  speechSynthesis.cancel();
  speaking = true;
  setPlayIcon(true);
  note.textContent = navigator.onLine ? "Áudio indisponível agora: lendo com a voz do celular." : "Sem internet: lendo com a voz do celular.";
  note.classList.remove("hide");
  pieces.forEach((txt, k) => {
    if (!txt.trim()) return;
    const u = new SpeechSynthesisUtterance(txt.trim());
    u.lang = "pt-BR";
    if (voice) u.voice = voice;
    u.rate = 0.95;
    if (k === pieces.length - 1) u.onend = () => { speaking = false; setPlayIcon(false); };
    speechSynthesis.speak(u);
  });
}

function stopSpeech() {
  if ("speechSynthesis" in window) speechSynthesis.cancel();
  if (speaking) { speaking = false; setPlayIcon(false); }
}

/* ---------- áudios guardados no aparelho ---------- */

/** guarda no aparelho os áudios dos dias pedidos (se ainda não estiverem guardados) */
async function cacheAudios(days) {
  if (!("caches" in window) || !navigator.onLine) return 0;
  const cache = await caches.open(AUDIO_CACHE);
  let ok = 0;
  for (const i of days.filter((d) => d >= 0 && d < TOTAL).flatMap((d) => devoList(d).map((x) => x.j))) {
    const url = new URL(audioPath(i), location.href).href;
    if (await cache.match(url)) { ok++; continue; }
    try {
      const res = await fetch(await audioFetchUrl(i));
      if (res.ok) { await cache.put(url, res); ok++; }
    } catch (e) { /* sem internet */ }
  }
  return ok;
}

/** apaga do aparelho os áudios de dias que já passaram (para não ocupar espaço) */
async function pruneAudios() {
  if (!("caches" in window)) return;
  const fonte = fonteDevo(state.plano);
  const cache = await caches.open(AUDIO_CACHE);
  const daqui = fonte && new URL(audioDir(fonte), location.href).href;
  const manter = new Set();
  for (let i = Math.max(0, todayIdx() - 1); i < TOTAL; i++) {
    (DEVO_DIAS ? DEVO_DIAS[i] : [{ j: i }]).forEach((x) => manter.add(x.j));
  }
  for (const req of await cache.keys()) {
    const m = req.url.match(/dia-(\d{3})\.mp3$/);
    if (!m) continue;
    // de outro plano (a pessoa trocou de plano) ou de dia que já passou
    const outroPlano = req.url.slice(0, req.url.lastIndexOf("/") + 1) !== daqui;
    if (outroPlano || !manter.has(Number(m[1]) - 1)) await cache.delete(req);
  }
}

/** automático: hoje e os próximos 2 dias */
function autoCacheAudios() {
  const t = clamp(todayIdx());
  pruneAudios().then(() => cacheAudios([t, t + 1, t + 2])).catch(() => {});
}

/* ============================================================
   Aba Progresso: quadro Jornada
   ============================================================ */

/** lido, hoje, pendente (passou e não leu) ou próximo */
function situacao(i, t) {
  const st = dayStatus(i);
  if (st === 2) return "lido";
  if (i === t) return "hoje";
  return i < t && st !== -1 ? "pendente" : "prox";
}

function quadradinho(i, t) {
  const s = situacao(i, t);
  const nome = { lido: "lido", hoje: "hoje", pendente: "pendente", prox: "a ler" }[s];
  return '<button type="button" data-i="' + i + '" class="q ' + s + '" aria-label="Dia ' + (i + 1) + ", " + nome +
    (i === t && s === "lido" ? ", hoje" : "") + '">' + (i + 1) + "</button>";
}

/** um item por livro do plano, na ordem em que aparece; total e lidas contam leituras */
function livrosDoPlano() {
  const m = new Map();
  for (let i = 0; i < TOTAL; i++) {
    for (const x of dayItems(i)) {
      if (!m.has(x.p.u)) m.set(x.p.u, { u: x.p.u, total: 0, lidas: 0, caps: {}, capsLidos: {} });
      const l = m.get(x.p.u), lido = !!state.checks[i + ":" + x.key];
      l.total++;
      if (lido) l.lidas++;
      capitulosDe([x.p]).forEach((c) => {
        l.caps[c] = (l.caps[c] || 0) + 1;
        if (lido) l.capsLidos[c] = (l.capsLidos[c] || 0) + 1;
      });
    }
  }
  return [...m.values()];
}

/** no Método Um Ano na Palavra, Provérbios é lido várias vezes: quantas voltas completas já foram */
function voltasDe(l) {
  const caps = Object.keys(l.caps);
  if (l.u !== "PRO" || Math.max(...Object.values(l.caps)) < 2) return 0;
  return Math.min(...caps.map((c) => l.capsLidos[c] || 0));
}

function livroTag(l) {
  const s = l.lidas === l.total ? "lido" : l.lidas ? "lendo" : "nao";
  const voltas = voltasDe(l);
  const nome = { lido: "lido", lendo: "em leitura", nao: "não começado" }[s] + (voltas ? ", " + plural(voltas, "volta", "voltas") : "");
  return '<li class="lv ' + s + " " + secOf(l.u) + '" title="' + LIVRO[l.u].n + '"><span aria-hidden="true">' + LIVRO[l.u].sigla +
    (voltas ? " ×" + voltas : "") + '</span><span class="sr-only">' + LIVRO[l.u].n + ", " + nome + "</span></li>";
}

let verTodos = false;   // grade completa aberta

function renderProgresso() {
  const done = doneCount(), total = readingDays();
  const t = todayIdx(), dia = clamp(t);
  $("anelPct").textContent = Math.round((done / total) * 100) + "%";
  $("anel").style.strokeDashoffset = 100 - (done / total) * 100;
  $("jDia").textContent = "Dia " + (dia + 1) + " de " + TOTAL;
  const livros = [...new Set((PLAN[dia] || []).map((p) => p.n))];
  $("jLendo").textContent = livros.length ? "Lendo " + livros.join(", ").replace(/, ([^,]*)$/, " e $1") : "Dia livre";

  const sem = Math.floor(dia / 7);
  $("jSemana").textContent = "Semana " + (sem + 1);
  let html = "";
  for (let i = sem * 7; i < Math.min(TOTAL, sem * 7 + 7); i++) html += quadradinho(i, t);
  $("jDias").innerHTML = html;
  $("jLivros").innerHTML = livrosDoPlano().map(livroTag).join("");
  $("recomecarBtn").classList.toggle("hide", !(t >= TOTAL || done === total));

  $("verTodosBtn").textContent = verTodos ? "Esconder os dias" : "Ver todos os dias";
  $("verTodosBtn").setAttribute("aria-expanded", verTodos);
  $("todosDias").classList.toggle("hide", !verTodos);
  if (verTodos) {
    html = "";
    let mes = "";
    for (let i = 0; i < TOTAL; i++) {
      const m = dateOf(i).toLocaleDateString("pt-BR", { month: "long", year: "numeric" });
      if (m !== mes) {
        html += (mes ? "</div>" : "") + "<h3>" + m.charAt(0).toUpperCase() + m.slice(1) + '</h3><div class="dias">';
        mes = m;
      }
      html += quadradinho(i, t);
    }
    $("todosDias").innerHTML = html + "</div>";
  }
  $("tab-progresso").querySelectorAll(".q").forEach((b) => (b.onclick = () => { goTo(Number(b.dataset.i)); showTab("hoje"); }));
}

/* ============================================================
   Aba Bíblia: leitura livre. O texto abre no YouVersion (o app não guarda a Bíblia).
   ============================================================ */

let bibliaLivro = null;   // livro aberto na grade de capítulos (null = lista de livros)

const semAcento = (s) => s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
const capLink = (u, c, cls, texto) =>
  '<a class="' + cls + '" href="' + bibleUrl("bible", state.versao, u + "." + c) + '" target="_blank" rel="noopener" data-u="' + u +
  '" data-c="' + c + '" aria-label="' + LIVRO[u].n + " " + c + '">' + texto + "</a>";

/** "João 3" -> { nome: "joao", cap: 3 }; "1 João" -> { nome: "1joao", cap: 0 } */
function lerBusca(texto) {
  const s = semAcento(texto).trim();
  const m = s.match(/^(.*[^\d\s])\s*(\d+)$/);
  return { nome: (m ? m[1] : s).replace(/\s+/g, ""), cap: m ? Number(m[2]) : 0 };
}

function renderBiblia() {
  const l = bibliaLivro && LIVRO[bibliaLivro];
  $("bibliaLista").classList.toggle("hide", !!l);
  $("bibliaCaps").classList.toggle("hide", !l);
  $("bibliaTitulo").textContent = l ? l.n : "Bíblia";
  $("bibliaVoltar").classList.toggle("hide", !l);
  $("bibliaVersao").textContent = "Abre no YouVersion, na versão " + state.versao + ".";
  const ult = state.ultimo;
  $("bibliaContinuar").innerHTML = ult
    ? capLink(ult.u, ult.c, "btn-main", icon("i-read") + "<span>Continuar: " + LIVRO[ult.u].n + " " + ult.c + "</span>") : "";
  if (l) {
    $("bibliaCaps").innerHTML = Array.from({ length: l.caps }, (_, k) => capLink(l.u, k + 1, "cap", k + 1)).join("");
  } else {
    const { nome, cap } = lerBusca($("bibliaBusca").value);
    const bate = (x) => {
      const n = semAcento(x.n);
      return n.replace(/\s/g, "").startsWith(nome) || n.split(" ").pop().startsWith(nome) || semAcento(x.sigla) === nome;
    };
    const achados = LIVROS.filter(bate);
    const item = (x, sec) => cap && cap <= x.caps
      ? capLink(x.u, cap, "livro " + sec, "<span>" + x.n + " " + cap + "</span>" + icon("i-read"))
      : '<button type="button" class="livro ' + sec + '" data-livro="' + x.u + '">' + x.n + "</button>";
    const grupo = (titulo, sec, lista) => !lista.length ? "" :
      '<h2 class="label group-label">' + titulo + '</h2><div class="livros">' + lista.map((x) => item(x, sec)).join("") + "</div>";
    $("bibliaLivros").innerHTML = achados.length
      ? grupo("Antigo Testamento", "at", achados.filter((x) => !NT.has(x.u))) + grupo("Novo Testamento", "nt", achados.filter((x) => NT.has(x.u)))
      : '<p class="muted">Nenhum livro encontrado. Confira o nome e tente de novo.</p>';
  }
  $("tab-biblia").querySelectorAll("[data-livro]").forEach((b) => (b.onclick = () => abrirLivro(b.dataset.livro)));
  $("tab-biblia").querySelectorAll("a[data-u]").forEach((x) => (x.onclick = () => {
    state.ultimo = { u: x.dataset.u, c: Number(x.dataset.c) };
    save();
    setTimeout(renderBiblia, 300);   // depois de o link abrir, atualiza o "Continuar"
  }));
}

function abrirLivro(u) {
  bibliaLivro = u;
  renderBiblia();
  window.scrollTo(0, 0);
}

/* ============================================================
   Aba Ajustes
   ============================================================ */

const BACKUP_KEY = "anoPalavraBackup";

function renderAjustes() {
  $("versaoOpts").innerHTML = Object.keys(VERSOES).map((v) => optHtml("versao", v, v, VERSOES[v].nome, v === state.versao)).join("");
  $("versaoOpts").querySelectorAll("input").forEach((r) => (r.onchange = () => { state.versao = r.value; save(); renderAjustes(); }));
  $("planInfo").textContent = nomePlano(state.plano);
  $("startEdit").value = state.start;
  $("markUntil").max = TOTAL;
  if (!$("markUntil").value) $("markUntil").value = Math.max(1, Math.min(TOTAL, todayIdx()));
  const last = localStorage.getItem(BACKUP_KEY);
  $("backupInfo").textContent = last
    ? "Último backup: " + new Date(last).toLocaleDateString("pt-BR", { day: "numeric", month: "long", year: "numeric" }) + "."
    : "Você ainda não fez nenhum backup.";
  $("audioSection").classList.toggle("hide", !hasDevo());
  if (hasDevo()) updateAudioSize();
  $("contaSection").classList.toggle("hide", !Conta.ativa);
  if (Conta.ativa) {
    const c = Conta.info();
    $("contaEmail").textContent = c.email;
    $("contaValidade").textContent = c.ativoAte
      ? "Seu acesso vale até " + c.ativoAte + ". Não há cobrança automática."
      : "";
  }
}

function flash(btn, msg) {
  const old = btn.textContent;
  btn.textContent = msg;
  btn.disabled = true;
  setTimeout(() => { btn.textContent = old; btn.disabled = false; }, 1800);
}

function exportBackup() {
  const data = {
    app: "um-ano-na-palavra", versao: 2, exportadoEm: new Date().toISOString(),
    plano: state.plano, start: state.start, checks: state.checks, guardados: state.guardados,
    versaoBiblia: state.versao,
  };
  const blob = new Blob([JSON.stringify(data, null, 1)], { type: "application/json" });
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = "um-ano-na-palavra-backup-" + ymd(new Date()) + ".json";
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 2000);
  localStorage.setItem(BACKUP_KEY, new Date().toISOString());
  renderAjustes();
}

async function importBackup(file) {
  const msg = $("importMsg");
  try {
    const data = JSON.parse(await file.text());
    if (!data || typeof data.start !== "string" || typeof data.checks !== "object" || !/^\d{4}-\d{2}-\d{2}$/.test(data.start)) {
      throw new Error("formato");
    }
    const limpa = (obj) => {
      const out = {};
      for (const [k, v] of Object.entries(obj || {})) if (v && /^\d{1,3}:[a-z]{2}\d{0,2}$/.test(k)) out[k] = 1;
      return out;
    };
    const antigo = !data.plano;   // backup de antes dos vários planos
    const plano = data.plano || PADRAO;
    const checks = antigo ? migrateChecks(limpa(data.checks)) : limpa(data.checks);
    if (!confirm("Trocar o progresso deste aparelho pelo do arquivo? (" + nomePlano(planoValido(plano) ? plano : PADRAO) + ", " + Object.keys(checks).length + " leituras marcadas)")) return;
    const guardados = {};
    for (const [id, g] of Object.entries(data.guardados || {})) {
      if (planoValido(id) && g && /^\d{4}-\d{2}-\d{2}$/.test(g.start)) guardados[id] = { start: g.start, checks: limpa(g.checks) };
    }
    state = { ...state, plano, start: data.start, checks, guardados };
    if (VERSOES[data.versaoBiblia]) state.versao = data.versaoBiblia;
    if (!planoValido(plano)) sairDePlanoRemovido();
    save();
    await loadPlan(state.plano);
    cur = clamp(todayIdx());
    msg.textContent = "Progresso restaurado.";
  } catch (e) {
    msg.textContent = "Não consegui ler esse arquivo. Escolha um backup do app (.json).";
  }
  renderAjustes();
}

function markDaysDone() {
  const n = Math.max(0, Math.min(TOTAL, Number($("markUntil").value) || 0));
  if (!n) return;
  if (!confirm("Marcar como concluídas todas as leituras do dia 1 ao dia " + n + "?")) return;
  for (let i = 0; i < n; i++) dayItems(i).forEach((x) => (state.checks[i + ":" + x.key] = 1));
  save();
  flash($("markBtn"), "Pronto, " + plural(n, "dia marcado", "dias marcados"));
}

function saveStart() {
  const v = $("startEdit").value;
  if (!v) return;
  state.start = v;
  save();
  cur = clamp(todayIdx());
  flash($("saveStartBtn"), "Data salva");
}

function nextDays(n) {
  const t = clamp(todayIdx());
  return Array.from({ length: n }, (_, k) => t + k).filter((i) => i < TOTAL && devoList(i).length);
}

async function updateAudioSize() {
  const info = $("audioInfo");
  const days = nextDays(7);
  if (!days.length) { info.textContent = "Os áudios ainda não estão prontos."; return; }
  if (!navigator.onLine) { info.textContent = "Conecte-se à internet para ver o tamanho."; return; }
  let bytes = 0, found = 0;
  await Promise.all(days.flatMap((d) => devoList(d).map((x) => x.j)).map(async (i) => {
    try {
      const r = await fetch(await audioFetchUrl(i), { method: "HEAD" });
      if (r.ok) { found++; bytes += Number(r.headers.get("content-length")) || 0; }
    } catch (e) { /* sem internet */ }
  }));
  info.textContent = found
    ? plural(found, "áudio", "áudios") + " dos próximos 7 dias: cerca de " + (bytes / 1048576).toFixed(1).replace(".", ",") + " MB."
    : "Os áudios ainda não estão prontos.";
}

async function downloadAudios() {
  const btn = $("audioBtn");
  btn.disabled = true;
  btn.textContent = "Baixando…";
  const days = nextDays(7);
  const ok = await cacheAudios(days);
  btn.disabled = false;
  btn.innerHTML = icon("i-listen") + "Baixar áudios";
  $("audioInfo").textContent = ok
    ? plural(ok, "áudio guardado", "áudios guardados") + " neste aparelho."
    : "Não foi possível baixar agora. Confira a internet.";
}

/* ============================================================
   Abas e navegação
   ============================================================ */

const ABAS = ["hoje", "devocional", "biblia", "progresso", "ajustes"];

function showTab(name) {
  if (name === "devocional" && !hasDevo()) name = "hoje";
  if (name !== "devocional") stopAudio();
  tab = name;
  ABAS.forEach((t) => $("tab-" + t).classList.toggle("hide", t !== name));
  document.querySelectorAll(".tab").forEach((b) => {
    if (b.dataset.tab === name) b.setAttribute("aria-current", "page");
    else b.removeAttribute("aria-current");
  });
  const comPlayer = name === "devocional" && !!devoOf(cur);
  document.body.classList.toggle("with-player", comPlayer);
  $("player").classList.toggle("hide", !comPlayer);
  if (name === "hoje") renderHoje();
  if (name === "devocional") renderDevo();
  if (name === "biblia") { bibliaLivro = null; $("bibliaBusca").value = ""; renderBiblia(); }
  if (name === "progresso") { verTodos = false; renderProgresso(); }
  if (name === "ajustes") renderAjustes();
  window.scrollTo(0, 0);
}

function goTo(i) {
  cur = clamp(i);
  devoPick = 0;
  stopAudio();
  if (tab === "devocional") { renderDevo(); window.scrollTo(0, 0); }
  else renderHoje();
}

/* ============================================================
   Início
   ============================================================ */

function showApp() {
  $("welcome").classList.add("hide");
  $("tabbar").classList.remove("hide");
  document.querySelector('.tab[data-tab="devocional"]').classList.toggle("hide", !hasDevo());
  cur = clamp(todayIdx());
  devoPick = 0;
  lastToday = ymd(new Date());
  showTab("hoje");
  autoCacheAudios();
}

/* ---------- escolha do plano (primeiro uso e "Trocar plano") ---------- */

let escolha = { metodo: "padrao", dias: 365 };
let trocando = false;

const selosHtml = (lista) => lista.map((s) => ' <span class="badge">' + s + "</span>").join("");

function optHtml(name, value, title, small, on, selos) {
  return '<label class="opt' + (on ? " on" : "") + '">' +
    '<input type="radio" name="' + name + '" value="' + value + '"' + (on ? " checked" : "") + ">" +
    "<strong>" + title + selosHtml(selos || []) + "</strong>" +
    "<small>" + small + "</small></label>";
}

/** cartão de um Testamento: o ritmo (3 meses, 6 meses, 1 ano) é escolhido ali mesmo */
function testamentoHtml(m) {
  const on = m.id === escolha.metodo;
  const dias = on ? escolha.dias : m.inicial;
  return '<div class="opt-box' + (on ? " on" : "") + '">' + optHtml("metodo", m.id, m.nome, m.linha, on) +
    '<div class="pace" role="group" aria-label="Em quanto tempo ler o ' + m.nome + '">' +
    m.ritmos.map((d) => '<button type="button" data-m="' + m.id + '" data-d="' + d + '" aria-pressed="' + (d === dias) + '">' +
      ritmoCurto(d) + (d === m.intenso ? "<em>intenso</em>" : "") + "</button>").join("") +
    '</div><p class="pace-info">' + m.tempo[dias] + " por dia</p></div>";
}

function escolher(metodo, dias) {
  const m = METODOS.find((x) => x.id === metodo);
  escolha.dias = dias || (!m.testamento && m.ritmos.includes(escolha.dias) ? escolha.dias : m.inicial);
  escolha.metodo = metodo;
  renderChooser();
  suggestStart();
}

function renderChooser() {
  const m = METODOS.find((x) => x.id === escolha.metodo);
  if (!m.ritmos.includes(escolha.dias)) escolha.dias = m.inicial;
  $("methodOpts").innerHTML =
    METODOS.filter((x) => !x.testamento).map((x) => optHtml("metodo", x.id, x.nome, x.linha, x.id === escolha.metodo, selosDe(x))).join("") +
    '<h3 class="label group-label">Por Testamento</h3>' +
    METODOS.filter((x) => x.testamento).map(testamentoHtml).join("");
  $("rhythmChoice").classList.toggle("hide", !!m.testamento);
  $("rhythmOpts").innerHTML = m.testamento ? "" : m.ritmos.map((d) => {
    const comDevo = DEVO_PLANOS.includes(m.id + "-" + d) ? " · com devocional em texto e áudio" : "";
    return optHtml("ritmo", d, RITMOS[d].nome, RITMOS[d].vezes + " · " + m.tempo[d] + comDevo, d === escolha.dias);
  }).join("");
  document.querySelectorAll("#methodOpts input").forEach((r) => (r.onchange = () => escolher(r.value)));
  document.querySelectorAll("#methodOpts .pace button").forEach((b) => (b.onclick = () => escolher(b.dataset.m, Number(b.dataset.d))));
  document.querySelectorAll("#rhythmOpts input").forEach((r) => (r.onchange = () => escolher(escolha.metodo, Number(r.value))));
}

function showWelcome() {
  trocando = false;
  escolha = { metodo: "padrao", dias: 365 };
  // na versão paga, a saudação escolhida no cadastro (Bem-vindo ou Bem-vinda)
  $("welcomeTitle").textContent = (Conta.ativa && Conta.info().saudacao ? Conta.info().saudacao : "Bem-vindo(a)") + "!";
  $("welcomeText").textContent = "Escolha como você quer ler a Bíblia. Se quiser, dá para trocar depois, em Ajustes.";
  $("startBtn").textContent = "Começar";
  $("cancelPlanBtn").classList.add("hide");
  $("startInput").value = ymd(new Date());
  renderChooser();
  $("welcome").classList.remove("hide");
}

function showChangePlan() {
  stopAudio();
  trocando = true;
  escolha = { metodo: state.plano.split("-")[0], dias: diasDe(state.plano) };
  $("welcomeTitle").textContent = "Trocar plano";
  $("welcomeText").textContent = "O progresso do plano atual fica guardado e volta se você escolher ele de novo.";
  $("startBtn").textContent = "Usar este plano";
  $("cancelPlanBtn").classList.remove("hide");
  $("startInput").value = state.start;
  renderChooser();
  ABAS.forEach((t) => $("tab-" + t).classList.add("hide"));
  $("tabbar").classList.add("hide");
  document.body.classList.remove("with-player");
  $("player").classList.add("hide");
  $("welcome").classList.remove("hide");
  window.scrollTo(0, 0);
}

/** quando muda o plano escolhido na tela de troca, sugere a data certa */
function suggestStart() {
  if (!trocando) return;
  const id = escolha.metodo + "-" + escolha.dias;
  const g = id === state.plano ? state : state.guardados[id];
  $("startInput").value = g ? g.start : ymd(new Date());
}

async function confirmPlan() {
  const id = escolha.metodo + "-" + escolha.dias;
  const start = $("startInput").value || ymd(new Date());
  const btn = $("startBtn");
  btn.disabled = true;
  try {
    await loadPlan(id);
  } catch (e) {
    btn.disabled = false;
    alert("Não consegui abrir esse plano agora. Confira a internet e tente de novo.");
    return;
  }
  btn.disabled = false;
  if (trocando && id !== state.plano) {
    state.guardados[state.plano] = { start: state.start, checks: state.checks };
    const g = state.guardados[id];
    delete state.guardados[id];
    state.plano = id;
    state.checks = g ? g.checks : {};
  } else {
    state.plano = id;
  }
  state.start = start;
  save();
  askPersistentStorage();
  showApp();
}

function bind() {
  $("prev").onclick = () => goTo(cur - 1);
  $("next").onclick = () => goTo(cur + 1);
  $("devoPrev").onclick = () => goTo(cur - 1);
  $("devoNext").onclick = () => goTo(cur + 1);
  $("todayBtn").onclick = () => goTo(todayIdx());
  $("devoBtn").onclick = () => showTab("devocional");
  document.querySelectorAll(".tab").forEach((b) => (b.onclick = () => showTab(b.dataset.tab)));
  $("startBtn").onclick = confirmPlan;
  $("cancelPlanBtn").onclick = async () => { await loadPlan(state.plano); showApp(); showTab("ajustes"); };
  $("changePlanBtn").onclick = showChangePlan;
  $("bibliaBusca").oninput = renderBiblia;
  $("bibliaVoltar").onclick = () => abrirLivro(null);
  $("recomecarBtn").onclick = recomecar;
  $("verTodosBtn").onclick = () => { verTodos = !verTodos; renderProgresso(); };
  $("saveStartBtn").onclick = saveStart;
  $("markBtn").onclick = markDaysDone;
  $("exportBtn").onclick = exportBackup;
  $("importBtn").onclick = () => $("importFile").click();
  $("importFile").onchange = (e) => { if (e.target.files[0]) importBackup(e.target.files[0]); e.target.value = ""; };
  $("audioBtn").onclick = downloadAudios;
  $("sairBtn").onclick = () => { if (confirm("Sair da conta neste aparelho? O seu progresso continua guardado aqui.")) Conta.sair(); };
  bindAudio();

  // se o app ficou aberto e virou o dia, e a tela mostrava "hoje", passa para o novo dia
  document.addEventListener("visibilitychange", () => {
    if (document.hidden || !state.start || !lastToday) return;
    const agora = ymd(new Date());
    if (agora === lastToday) return;
    const antes = Math.round((parseYmd(lastToday) - parseYmd(state.start)) / MS_DAY);
    lastToday = agora;
    if (cur === clamp(antes)) { cur = clamp(todayIdx()); devoPick = 0; }
    if (tab === "hoje") renderHoje();
    if (tab === "progresso") renderProgresso();
    autoCacheAudios();
  });
}

function registerServiceWorker() {
  if ("serviceWorker" in navigator) {
    navigator.serviceWorker.register("sw.js").catch(() => { /* sem suporte: o app funciona só com internet */ });
  }
}

async function boot() {
  registerServiceWorker();
  await Conta.iniciar();   // versão paga: só segue com login e assinatura válida
  load();
  await loadPlan(state.plano);
  bind();
  if (state.start) {
    askPersistentStorage();
    showApp();
  } else {
    showWelcome();
  }
}

boot();
