/* ============================================================
   Configuração da versão paga.

   Enquanto supabaseUrl estiver vazio, o app funciona como antes:
   aberto, sem cadastro, lendo os devocionais e áudios do próprio site.

   Quando o Supabase estiver pronto (veja VERSAO-PAGA.md), preencha:
     supabaseUrl      Project URL   (Supabase > Project Settings > API)
     supabaseAnonKey  anon public   (mesma tela; essa chave é pública, pode ficar aqui)
     checkoutHotmart  link de pagamento do produto na Hotmart
   ============================================================ */
window.APP_CONFIG = {
  supabaseUrl: "https://hvwhcxfyrdosddwijwkx.supabase.co",
  supabaseAnonKey: "sb_publishable_1naVetxIahMY8MwZMcYQJQ_5pSAlIfi",
  checkoutHotmart: "https://pay.hotmart.com/E108824921N",
};
