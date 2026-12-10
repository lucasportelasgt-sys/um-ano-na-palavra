/* ============================================================
   Um Ano na Palavra — cadastro, login e assinatura (versão paga)

   Fala direto com o Supabase (sem biblioteca externa):
     /auth/v1     contas (cadastro, login, senha)
     /rest/v1     tabela "assinaturas" (cada pessoa só vê a sua)
     /storage/v1  pasta privada "conteudo" (devocionais e áudios)

   Se config.js não tiver o endereço do Supabase, nada disto liga
   e o app continua aberto como antes.
   ============================================================ */
"use strict";

const Conta = (() => {
  const CFG = window.APP_CONFIG || {};
  const BASE = String(CFG.supabaseUrl || "").replace(/\/+$/, "");
  const KEY = CFG.supabaseAnonKey || "";
  const ativa = !!(BASE && KEY);

  const SESSAO_KEY = "anoPalavraConta";
  const ACESSO_KEY = "anoPalavraAcesso";   // última assinatura vista, para abrir sem internet
  const CACHE_CONTEUDO = "conteudo-v1";
  const BUCKET = "conteudo";
  const voltarPara = () => location.origin + location.pathname;

  let sessao = null;      // { access_token, refresh_token, expires_at, user }
  let acesso = null;      // { status, ativo_ate, renovacao }
  let urls = {};          // links assinados já pedidos: { caminho: { url, ate } }

  const $c = (id) => document.getElementById(id);

  /* ---------- conversa com o Supabase ---------- */

  class ErroApi extends Error {
    constructor(status, corpo) {
      super((corpo && (corpo.msg || corpo.error_description || corpo.message || corpo.error)) || "erro " + status);
      this.status = status;
      this.codigo = (corpo && (corpo.error_code || corpo.code || corpo.error)) || "";
    }
  }

  async function api(caminho, { metodo = "GET", corpo, token, cabecalhos = {} } = {}) {
    const h = { apikey: KEY, ...cabecalhos };
    if (corpo !== undefined) h["Content-Type"] = "application/json";
    if (token) h.Authorization = "Bearer " + token;
    const res = await fetch(BASE + caminho, { method: metodo, headers: h, body: corpo === undefined ? undefined : JSON.stringify(corpo) });
    const texto = await res.text();
    let dados = null;
    try { dados = texto ? JSON.parse(texto) : null; } catch (e) { dados = { msg: texto }; }
    if (!res.ok) throw new ErroApi(res.status, dados);
    return dados;
  }

  function guardarSessao(s) {
    if (!s || !s.access_token) return;
    sessao = {
      access_token: s.access_token,
      refresh_token: s.refresh_token,
      expires_at: s.expires_at || Math.floor(Date.now() / 1000) + (Number(s.expires_in) || 3600),
      user: s.user || (sessao && sessao.user) || null,
    };
    try { localStorage.setItem(SESSAO_KEY, JSON.stringify(sessao)); } catch (e) { /* sem espaço */ }
  }

  function esquecerSessao() {
    sessao = null;
    acesso = null;
    urls = {};
    localStorage.removeItem(SESSAO_KEY);
    localStorage.removeItem(ACESSO_KEY);
  }

  /** token válido (renova se estiver para vencer); null se não tiver sessão */
  async function token() {
    if (!sessao) return null;
    if (sessao.expires_at - 60 > Date.now() / 1000) return sessao.access_token;
    try {
      guardarSessao(await api("/auth/v1/token?grant_type=refresh_token", { metodo: "POST", corpo: { refresh_token: sessao.refresh_token } }));
      return sessao.access_token;
    } catch (e) {
      if (e instanceof ErroApi && e.status >= 400 && e.status < 500) { esquecerSessao(); return null; }
      throw e;   // sem internet: quem chamou decide
    }
  }

  function traduzir(e) {
    if (!(e instanceof ErroApi)) return "Não consegui falar com o servidor. Confira a internet e tente de novo.";
    const m = (e.message + " " + e.codigo).toLowerCase();
    if (m.includes("invalid login") || m.includes("invalid_credentials") || m.includes("invalid_grant")) return "E-mail ou senha não conferem. Se é a sua primeira vez aqui, toque em Criar minha conta: a senha da Hotmart não vale no app.";
    if (m.includes("not confirmed")) return "Falta confirmar o e-mail. Abra o link que enviamos para você.";
    if (m.includes("already registered") || m.includes("user_already_exists")) return "Este e-mail já tem conta. Use Entrar.";
    if (m.includes("password") && (m.includes("6") || m.includes("8") || m.includes("weak") || m.includes("short"))) return "A senha precisa ter pelo menos 8 caracteres.";
    if (m.includes("rate") || e.status === 429) return "Muitas tentativas seguidas. Espere alguns minutos e tente de novo.";
    if (m.includes("email") && m.includes("invalid")) return "Confira o e-mail digitado.";
    return "Algo deu errado (" + e.message + "). Tente de novo.";
  }

  /* ---------- assinatura ---------- */

  const valida = (a) => !!(a && a.status === "ativa" && Date.parse(a.ativo_ate) > Date.now());

  /** consulta a assinatura; sem internet, usa a última que viu */
  async function conferirAcesso() {
    try {
      const t = await token();
      if (!t) return "sem-sessao";
      const user = await api("/auth/v1/user", { token: t });
      sessao.user = user;
      guardarSessao(sessao);
      const linhas = await api("/rest/v1/assinaturas?select=status,ativo_ate,renovacao", { token: t });
      acesso = (linhas && linhas[0]) || null;
      if (acesso) localStorage.setItem(ACESSO_KEY, JSON.stringify(acesso));
      else localStorage.removeItem(ACESSO_KEY);
      if (!user.email_confirmed_at) return "sem-confirmacao";
      return valida(acesso) ? "ok" : "sem-assinatura";
    } catch (e) {
      if (!sessao) return "sem-sessao";
      if (e instanceof ErroApi) throw e;
      // sem internet: confia na última assinatura vista, até o prazo dela
      try { acesso = JSON.parse(localStorage.getItem(ACESSO_KEY) || "null"); } catch (x) { acesso = null; }
      return valida(acesso) ? "ok" : "offline";
    }
  }

  /* ---------- telas ---------- */

  let liberar = null;     // resolve a promessa de iniciar() quando o acesso é confirmado

  function mostrar(vista, msg) {
    document.querySelectorAll("#conta [data-vista]").forEach((el) => el.classList.toggle("hide", el.dataset.vista !== vista));
    const aviso = $c("contaMsg");
    aviso.textContent = msg || "";
    aviso.classList.toggle("hide", !msg);
    $c("conta").classList.remove("hide");
    window.scrollTo(0, 0);
    const foco = document.querySelector('#conta [data-vista="' + vista + '"] input');
    if (foco && !foco.value) setTimeout(() => foco.focus(), 50);
  }

  function esconder() {
    $c("conta").classList.add("hide");
  }

  async function ocupado(btn, fn) {
    const antes = btn.textContent;
    btn.disabled = true;
    btn.textContent = "Aguarde…";
    try { await fn(); } finally { btn.disabled = false; btn.textContent = antes; }
  }

  function fmtData(iso) {
    return new Date(iso).toLocaleDateString("pt-BR", { day: "numeric", month: "long", year: "numeric" });
  }

  async function seguir() {
    const r = await conferirAcesso().catch((e) => {
      if (e instanceof ErroApi && (e.status === 401 || e.status === 403)) esquecerSessao();   // sessão que não vale mais
      mostrar("entrar", traduzir(e));
      return null;
    });
    if (r === null) return;
    if (r === "ok") { esconder(); if (liberar) { liberar(); liberar = null; } return; }
    if (r === "sem-sessao") return mostrar("entrar");
    if (r === "sem-confirmacao") return mostrar("confirme");
    if (r === "offline") return mostrar("semInternet");
    // sem assinatura válida
    const a = acesso;
    $c("semAssinTitulo").textContent = !a ? "Compra não encontrada"
      : a.status === "cancelada" ? "Acesso cancelado" : "Seu acesso venceu";
    $c("semAssinTexto").textContent = !a
      ? "Não encontramos uma compra para " + emailAtual() + ". Use o mesmo e-mail da compra na Hotmart. Depois do pagamento aprovado, a liberação leva poucos minutos (boleto pode levar até 3 dias úteis)."
      : a.status === "cancelada"
        ? "A compra ligada a " + emailAtual() + " foi reembolsada ou cancelada. Para voltar a usar, faça uma nova compra."
        : "O acesso de " + emailAtual() + " terminou em " + fmtData(a.ativo_ate) + ". Renove para continuar.";
    $c("assinarBtn").classList.toggle("hide", !CFG.checkoutHotmart);
    mostrar("semAssinatura");
  }

  /** se a pessoa chegou por um link do e-mail (confirmação ou nova senha), guarda a sessão */
  function lerLinkDoEmail() {
    const h = new URLSearchParams(location.hash.slice(1));
    if (!h.get("access_token") && !h.get("error_description")) return null;
    history.replaceState(null, "", location.pathname + location.search);
    if (h.get("error_description")) return { erro: h.get("error_description") };
    guardarSessao({
      access_token: h.get("access_token"),
      refresh_token: h.get("refresh_token"),
      expires_at: Number(h.get("expires_at")) || undefined,
      expires_in: h.get("expires_in"),
    });
    return { tipo: h.get("type") };
  }

  function ligarBotoes() {
    const val = (id) => $c(id).value.trim();
    document.querySelectorAll("#conta [data-ir]").forEach((b) => (b.onclick = () => {
      if (b.dataset.ir === "criar" && !val("criarEmail")) $c("criarEmail").value = val("entrarEmail");
      mostrar(b.dataset.ir);
    }));

    $c("formEntrar").onsubmit = (ev) => {
      ev.preventDefault();
      ocupado($c("entrarBtn"), async () => {
        try {
          guardarSessao(await api("/auth/v1/token?grant_type=password", { metodo: "POST",
            corpo: { email: val("entrarEmail").toLowerCase(), password: $c("entrarSenha").value } }));
          $c("entrarSenha").value = "";
          await seguir();
        } catch (e) {
          if (e instanceof ErroApi && /not confirmed/i.test(e.message)) { $c("confirmeEmail").textContent = val("entrarEmail"); return mostrar("confirme"); }
          mostrar("entrar", traduzir(e));
        }
      });
    };

    $c("formCriar").onsubmit = (ev) => {
      ev.preventDefault();
      const saud = document.querySelector('input[name="saudacao"]:checked');
      if (!saud) return mostrar("criar", "Escolha como prefere ser recebido(a): Bem-vindo ou Bem-vinda.");
      if ($c("criarSenha").value.length < 8) return mostrar("criar", "A senha precisa ter pelo menos 8 caracteres.");
      if ($c("criarSenha").value !== $c("criarSenha2").value) return mostrar("criar", "As duas senhas não estão iguais.");
      if (!$c("criarAceite").checked || !$c("criarConsinto").checked) return mostrar("criar", "Para criar a conta, marque as duas caixas no fim do formulário.");
      ocupado($c("criarBtn"), async () => {
        try {
          const email = val("criarEmail").toLowerCase();
          const r = await api("/auth/v1/signup?redirect_to=" + encodeURIComponent(voltarPara()), { metodo: "POST",
            corpo: { email, password: $c("criarSenha").value, data: { saudacao: saud.value, aceite_em: new Date().toISOString() } } });
          $c("criarSenha").value = $c("criarSenha2").value = "";
          if (r && r.access_token) { guardarSessao(r); return seguir(); }   // projeto sem confirmação de e-mail
          $c("confirmeEmail").textContent = email;
          $c("entrarEmail").value = email;
          mostrar("confirme");
        } catch (e) {
          mostrar("criar", traduzir(e));
        }
      });
    };

    $c("reenviarBtn").onclick = () => ocupado($c("reenviarBtn"), async () => {
      const email = $c("confirmeEmail").textContent || emailAtual();
      try {
        await api("/auth/v1/resend?redirect_to=" + encodeURIComponent(voltarPara()), { metodo: "POST", corpo: { type: "signup", email } });
        mostrar("confirme", "E-mail reenviado. Confira também a caixa de spam.");
      } catch (e) { mostrar("confirme", traduzir(e)); }
    });

    $c("formEsqueci").onsubmit = (ev) => {
      ev.preventDefault();
      ocupado($c("esqueciBtn"), async () => {
        try {
          await api("/auth/v1/recover?redirect_to=" + encodeURIComponent(voltarPara()), { metodo: "POST", corpo: { email: val("esqueciEmail").toLowerCase() } });
          mostrar("entrar", "Se esse e-mail já tem conta no app, enviamos um link para criar uma senha nova. Confira também o spam. Se acabou de comprar e nunca entrou, toque em Criar minha conta.");
        } catch (e) { mostrar("esqueci", traduzir(e)); }
      });
    };

    $c("formNovaSenha").onsubmit = (ev) => {
      ev.preventDefault();
      if ($c("novaSenha").value.length < 8) return mostrar("novaSenha", "A senha precisa ter pelo menos 8 caracteres.");
      ocupado($c("novaSenhaBtn"), async () => {
        try {
          await api("/auth/v1/user", { metodo: "PUT", token: await token(), corpo: { password: $c("novaSenha").value } });
          $c("novaSenha").value = "";
          await seguir();
        } catch (e) { mostrar("novaSenha", traduzir(e)); }
      });
    };

    $c("verificarBtn").onclick = () => ocupado($c("verificarBtn"), seguir);
    $c("tentarBtn").onclick = () => ocupado($c("tentarBtn"), seguir);
    $c("assinarBtn").onclick = () => { if (CFG.checkoutHotmart) window.open(CFG.checkoutHotmart, "_blank", "noopener"); };
    document.querySelectorAll("#conta [data-sair]").forEach((b) => (b.onclick = sair));
  }

  /* ---------- o que o app usa ---------- */

  const emailAtual = () => (sessao && sessao.user && sessao.user.email) || "";

  /** liga a conta; só resolve quando a pessoa estiver logada e com assinatura válida */
  function iniciar() {
    if (!ativa) return Promise.resolve();
    try { sessao = JSON.parse(localStorage.getItem(SESSAO_KEY) || "null"); } catch (e) { sessao = null; }
    ligarBotoes();
    return new Promise((resolve) => {
      liberar = resolve;
      const link = lerLinkDoEmail();
      if (link && link.erro) return mostrar("entrar", "O link do e-mail não vale mais (ele expira). Entre com sua senha ou peça outro.");
      if (link && link.tipo === "recovery") return mostrar("novaSenha");
      seguir();
    });
  }

  async function sair() {
    try { const t = await token(); if (t) await api("/auth/v1/logout", { metodo: "POST", token: t }); } catch (e) { /* já saiu */ }
    esquecerSessao();
    if ("caches" in window) {
      await caches.delete(CACHE_CONTEUDO).catch(() => {});
      await caches.delete("audios-v1").catch(() => {});
    }
    location.reload();
  }

  /** link temporário (1 hora) para um arquivo da pasta privada */
  async function urlAssinada(caminho) {
    const guardada = urls[caminho];
    if (guardada && guardada.ate > Date.now()) return guardada.url;
    const r = await api("/storage/v1/object/sign/" + BUCKET + "/" + caminho, { metodo: "POST", token: await token(), corpo: { expiresIn: 3600 } });
    const url = BASE + "/storage/v1" + (r.signedURL || r.signedUrl);
    urls[caminho] = { url, ate: Date.now() + 50 * 60 * 1000 };
    return url;
  }

  /** baixa um JSON da pasta privada; guarda uma cópia para abrir sem internet */
  async function baixarJson(caminho) {
    const chave = new URL(caminho, location.href).href;
    const cache = "caches" in window ? await caches.open(CACHE_CONTEUDO).catch(() => null) : null;
    try {
      const t = await token();
      const res = await fetch(BASE + "/storage/v1/object/authenticated/" + BUCKET + "/" + caminho, {
        headers: { apikey: KEY, Authorization: "Bearer " + t }, cache: "no-store",
      });
      if (!res.ok) throw new Error("http " + res.status);
      if (cache) await cache.put(chave, res.clone());
      return await res.json();
    } catch (e) {
      const hit = cache && (await cache.match(chave));
      if (hit) return hit.json();
      return {};
    }
  }

  function info() {
    const saud = sessao && sessao.user && sessao.user.user_metadata && sessao.user.user_metadata.saudacao;
    return {
      email: emailAtual(),
      saudacao: saud === "Bem-vindo" || saud === "Bem-vinda" ? saud : "",
      ativoAte: acesso && acesso.ativo_ate ? fmtData(acesso.ativo_ate) : "",
      renova: !!(acesso && acesso.renovacao),
    };
  }

  return { ativa, iniciar, sair, urlAssinada, baixarJson, info };
})();
