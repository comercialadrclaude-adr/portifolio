/* Pasta do painel: usa a pasta conectada na Central de links (não há "Conectar pasta" aqui).
   Os sites de comercialadrclaude-adr.github.io dividem o armazenamento do navegador. A Central guarda a pasta-raiz em
   IndexedDB "aguas_central_pasta" (versão 1) > loja "pasta" > chave "raiz". Não mude esses nomes.
   Este arquivo é o MESMO em todos os repositórios de painéis: ao mudar aqui, copie para os outros. */
(function (alvo) {
  "use strict";
  const BANCO = "aguas_central_pasta", LOJA = "pasta", CHAVE = "raiz", CENTRAL = "/Central-Comercial/";

  /* Nome da subpasta de cada painel. "nomes": igual a um destes. "tem": o nome contém todas as palavras de um dos grupos.
     "sigla": uma palavra inteira do nome. Tudo sem acento, maiúsculas, espaços ou pontuação. */
  const PAINEIS = {
    executivo: { nomes: ["Painel Executivo Interior", "Painel Executivo", "Dashboard Executivo Interior"], tem: [["painel", "executivo"], ["dashboard", "executivo"]] },
    dre: { nomes: ["DRE Comercial", "Book Executivo DRE", "DRE"], tem: [["book", "executivo"]], sigla: "dre" },
    metas: { nomes: ["Metas 2026", "Metas 2026 por Cargo"], tem: [["metas", "2026"]] },
    arrecadacao: { nomes: ["Arrecadação Diária", "Painel Arrecadação", "Painel de Arrecadação", "Arrecadação"], tem: [["arrecadacao"]] },
    duplicidades: { nomes: ["Duplicidades", "Duplicidade de Descontos", "Painel Análise de Descontos"], tem: [["duplicidade"], ["analise", "descontos"]] },
    negociacao: { nomes: ["Negociação", "Negociações", "Negociações Interior"], tem: [["negociac"]] },
    previa_interior: { nomes: ["Prévia Interior", "Painel de Prévia Interior"], tem: [["pre", "via", "interior"]] },
    previa_leste: { nomes: ["Prévia Leste", "Painel de Prévia Leste"], tem: [["pre", "via", "leste"]] },
    corte: { nomes: ["Análise de Corte e Religação", "analise-corte-religacao", "analisecortados"], tem: [["corte", "religa"]] },
    pos_corte: { nomes: ["Pós-Corte", "Pós-Corte Interior"], tem: [["poscorte"]] },
    esgoto: { nomes: ["Produtividade de Esgoto"], tem: [["produtividade", "esgoto"]] },
    extensoes: { nomes: ["Extensões de Rede R4", "Extensões de Rede", "Portfólio", "Portifólio"], tem: [["extens", "rede"], ["portfolio"], ["portifolio"]] },
    cadastro_venda: { nomes: ["Cadastro e Venda", "Cadastro e Venda Interior"], tem: [["cadastro", "venda"]] },
    sac: { nomes: ["SAC", "Painel SAC"], tem: [], sigla: "sac" }
  };

  const semAcento = (t) => String(t || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
  const chave = (t) => semAcento(t).replace(/[^a-z0-9]/g, "");
  const igual = (nome, id) => PAINEIS[id].nomes.some((n) => chave(n) === chave(nome));
  const serve = (nome, id) => {
    const p = PAINEIS[id], k = chave(nome);
    return igual(nome, id) || p.tem.some((g) => g.every((w) => k.includes(w))) || (!!p.sigla && semAcento(nome).split(/[^a-z0-9]+/).includes(p.sigla));
  };
  const deOutro = (nome, id) => Object.keys(PAINEIS).some((o) => o !== id && serve(nome, o));

  const suporta = () => "showDirectoryPicker" in alvo;
  const ehPasta = (h) => !!h && h.kind === "directory";

  function raizDaCentral() {
    return new Promise((ok) => {
      let r;
      try { r = alvo.indexedDB.open(BANCO, 1); } catch { return ok(null); }
      r.onupgradeneeded = () => r.result.createObjectStore(LOJA);
      r.onerror = () => ok(null);
      r.onsuccess = () => {
        const db = r.result;
        db.onversionchange = () => db.close();
        try {
          const q = db.transaction(LOJA).objectStore(LOJA).get(CHAVE);
          q.onsuccess = () => { db.close(); ok(ehPasta(q.result) ? q.result : null); };
          q.onerror = () => { db.close(); ok(null); };
        } catch { db.close(); ok(null); }
      };
    });
  }

  async function subpastas(h) {
    const l = [];
    for await (const [nome, item] of h.entries()) if (item.kind === "directory" && !nome.startsWith(".")) l.push({ nome, h: item });
    return l;
  }
  /* Procura só pelo NOME das pastas, nível por nível, até 3 níveis abaixo. No mesmo nível, o nome igual vale mais que o parecido.
     A pasta que está dentro da pasta de outro painel (ex.: "Arrecadação" dentro de "Dashboard Executivo Interior") só vale se não
     houver outra fora. Devolve null se não achar; { pasta, caminho: "" } se a própria raiz já for a do painel. */
  async function acha(raiz, id, fundo = 3) {
    if (serve(raiz.name, id)) return { pasta: raiz, caminho: "" };
    let nivel = [{ h: raiz, caminho: "", outro: false }], reserva = null;
    for (let d = 0; d < fundo && nivel.length; d++) {
      const prox = [];
      for (let i = 0; i < nivel.length; i += 8) {
        const lote = await Promise.all(nivel.slice(i, i + 8).map(async (p) => {
          try { return (await subpastas(p.h)).map((s) => ({ nome: s.nome, h: s.h, caminho: p.caminho ? p.caminho + "/" + s.nome : s.nome, outro: p.outro })); }
          catch (e) { if (p.h === raiz) throw e; return []; }               // subpasta que não abre não impede de achar as outras
        }));
        prox.push(...lote.flat());
      }
      const bons = prox.filter((p) => serve(p.nome, id));
      const melhor = (l) => l.find((p) => igual(p.nome, id)) || l[0];
      const fora = melhor(bons.filter((p) => !p.outro));
      if (fora) return { pasta: fora.h, caminho: fora.caminho };
      if (!reserva && bons.length) reserva = melhor(bons);
      nivel = prox.map((p) => ({ h: p.h, caminho: p.caminho, outro: p.outro || deOutro(p.nome, id) }));
    }
    return reserva && { pasta: reserva.h, caminho: reserva.caminho };
  }

  async function permitida(h, pedir, modo = "read") {
    try { if ((await h.queryPermission({ mode: modo })) === "granted") return true; } catch { if (!pedir) return false; }
    if (!pedir) return false;
    try { return (await h.requestPermission({ mode: modo })) === "granted"; } catch { return false; }
  }

  const sumiu = (e) => !!e && (e.name === "NotFoundError" || e.name === "NotReadableError");
  const TEXTOS = {
    semPasta: "Nenhuma pasta conectada na Central de links ainda. Abra a Central de links, conecte a pasta lá e volte a abrir este painel pelo link dela.",
    semNavegador: "Este painel lê a pasta conectada na Central de links, e isso só funciona no Chrome ou no Edge. Abra o painel em um deles.",
    sumiu: (n) => `A pasta “${n}” não foi encontrada: ela pode ter mudado de nome ou de lugar. Conecte a pasta de novo na Central de links.`,
    negada: (n) => `Sem permissão para ler a pasta “${n}”. Clique no botão e escolha “Permitir em todas as visitas”.`,
    achou: (c) => `Pasta do painel encontrada: ${c} — lendo só ela`,
    naoAchou: (n) => `Não achei a subpasta deste painel em “${n}”: lendo a pasta toda.`
  };

  /* Liga o painel à pasta da Central.
       painel   chave de PAINEIS
       reserva  () => handle que o painel guardava antes (só é usado se a Central não tiver pasta)
       ler      async ({ pasta, nome, caminho, raiz, propria }) => lê os arquivos. "propria" é false quando a subpasta não foi
                achada e a leitura é da pasta-raiz inteira: nesse caso o painel não deve gravar nada nela.
       estado   ({ tipo, texto, nome }) => mostra na tela. tipo: sem-navegador | sem-pasta | clique | lendo | achou | nao-achou | lido | erro
     Devolve { iniciar(), carregar(), pasta() }; carregar() é o do botão "Carregar" e do "Atualizar" (pede a permissão). */
  function liga({ painel, reserva, ler, estado }) {
    let raiz = null, daReserva = false, ocupado = false, solta = null;
    const avisa = (tipo, texto) => estado({ tipo, texto: texto || "", nome: raiz ? raiz.name : "" });

    async function busca() {
      raiz = await raizDaCentral(); daReserva = false;
      if (!raiz && reserva) { try { const h = await reserva(); if (ehPasta(h)) { raiz = h; daReserva = true; } } catch { /* sem reserva */ } }
      return raiz;
    }
    async function le(pedir) {
      if (ocupado) return false;
      ocupado = true;
      try {
        if (!await permitida(raiz, pedir)) { avisa(pedir ? "erro" : "clique", pedir ? TEXTOS.negada(raiz.name) : ""); return false; }
        if (solta) solta();
        avisa("lendo", "Procurando a pasta do painel…");
        const a = await acha(raiz, painel);
        if (a && a.caminho) avisa("achou", TEXTOS.achou(a.caminho));
        else if (!a && !daReserva) avisa("nao-achou", TEXTOS.naoAchou(raiz.name));
        await ler({ pasta: a ? a.pasta : raiz, nome: a && a.caminho ? raiz.name + "/" + a.caminho : raiz.name, caminho: a ? a.caminho : "", raiz, propria: !!a || daReserva });
        avisa("lido");
        return true;
      } catch (e) {
        avisa("erro", sumiu(e) ? TEXTOS.sumiu(raiz.name) : "Não foi possível ler a pasta: " + (e && e.message || e));
        return false;
      } finally { ocupado = false; }
    }
    /* o navegador só pede a permissão num clique: vale o primeiro em qualquer lugar da página */
    function esperaClique() {
      if (solta) return;
      const f = (e) => { if (e.target && e.target.closest && e.target.closest("a, input, select, textarea, label, [data-pasta-carregar], [data-pasta-atualizar], [data-pasta-ignora]")) return; solta(); le(true); };
      solta = () => { alvo.document.removeEventListener("click", f, true); solta = null; };
      alvo.document.addEventListener("click", f, true);
    }
    async function iniciar() {
      if (!suporta()) { avisa("sem-navegador", TEXTOS.semNavegador); return false; }
      if (!await busca()) { avisa("sem-pasta", TEXTOS.semPasta); return false; }
      if (await permitida(raiz, false)) return le(false);
      avisa("clique"); esperaClique();
      return false;
    }
    async function carregar() {
      if (!suporta()) { avisa("sem-navegador", TEXTOS.semNavegador); return false; }
      if (ocupado) return false;
      if (!await busca()) { avisa("sem-pasta", TEXTOS.semPasta); return false; }      // relê: a pasta pode ter sido trocada na Central
      return le(true);
    }
    return { iniciar, carregar, pasta: () => raiz };
  }

  /* Faixa pronta para os painéis em HTML puro: mostra os avisos e o botão "Carregar a pasta". */
  function faixa(onde) {
    const doc = alvo.document;
    const el = doc.createElement("div");
    el.id = "pastaCentral"; el.hidden = true; el.setAttribute("role", "status"); el.setAttribute("data-html2canvas-ignore", "true");
    el.style.cssText = "margin:12px 0;padding:12px 16px;background:#fff;color:#1f2d3d;border:1px solid #dbe4ec;border-left:4px solid #176b9c;border-radius:10px;font-size:14px;line-height:1.5;align-items:center;gap:10px 14px;flex-wrap:wrap";
    const txt = doc.createElement("span"); txt.style.cssText = "flex:1 1 260px";
    const btn = doc.createElement("button"); btn.type = "button"; btn.setAttribute("data-pasta-carregar", "");
    btn.style.cssText = "background:#102840;color:#fff;border:0;border-radius:8px;padding:10px 16px;font:inherit;font-weight:700;cursor:pointer;min-height:40px";
    const link = doc.createElement("a"); link.href = CENTRAL; link.textContent = "Abrir a Central de links"; link.style.cssText = "color:#176b9c;font-weight:700";
    el.append(txt, btn, link);
    if (parseFloat(alvo.getComputedStyle(onde).paddingLeft) < 8) el.style.marginInline = "16px";     // área sem margem lateral
    onde.prepend(el);
    let some = 0;
    return {
      botao: btn,
      estado({ tipo, texto, nome }) {
        clearTimeout(some);
        const erro = tipo === "erro" || tipo === "sem-navegador";
        const mostra = !["lendo", "lido"].includes(tipo);
        if (tipo === "lido") { if (el.dataset.tipo === "achou") some = setTimeout(() => { el.hidden = true; el.style.display = "none"; }, 6000); return; }
        el.dataset.tipo = tipo;
        el.hidden = !mostra; el.style.display = mostra ? "flex" : "none";
        el.style.borderLeftColor = erro ? "#c2410c" : "#176b9c";
        txt.textContent = tipo === "clique" ? "A pasta já está conectada na Central de links. O navegador pede um clique para liberar a leitura: escolha “Permitir em todas as visitas” e ela abre sozinha nas próximas vezes." : texto;
        btn.hidden = !(tipo === "clique" || (tipo === "erro" && nome));
        btn.style.display = btn.hidden ? "none" : "";
        btn.textContent = `▶ Carregar a pasta “${nome}”`;
        link.style.display = ["sem-pasta", "erro"].includes(tipo) ? "" : "none";
      }
    };
  }

  /* ---- data da última atualização dos dados: o arquivo carregado que foi modificado por último ---- */
  function maisRecente(arquivos) {
    let m = null;
    for (const a of arquivos || []) {
      const f = a && a.arquivo ? a.arquivo : a, quando = Number((a && a.modificado) || (f && f.lastModified) || 0);
      if (quando > 0 && (!m || quando > m.quando)) m = { quando, nome: String((a && a.nome) || (f && f.name) || "").split("/").pop() };
    }
    return m;
  }
  const textoData = (quando) => "Dados atualizados em " + new Date(quando).toLocaleString("pt-BR", { day: "2-digit", month: "2-digit", year: "numeric", hour: "2-digit", minute: "2-digit" }).replace(",", " às");
  const guardada = (painel) => { try { const d = JSON.parse(alvo.localStorage.getItem("aguas_dados_" + painel)); return d && d.quando > 0 ? d : null; } catch { return null; } };
  const guarda = (painel, d) => { try { alvo.localStorage.setItem("aguas_dados_" + painel, JSON.stringify(d)); } catch { /* sem armazenamento */ } };
  /* escreve a data embaixo do título. dados: lista de arquivos carregados, ou { quando, nome } */
  function mostraData(painel, titulo, dados) {
    const d = Array.isArray(dados) ? maisRecente(dados) : dados;
    if (!d || !titulo) return null;
    if (Array.isArray(dados)) guarda(painel, d);
    let el = alvo.document.getElementById("dadosAtualizados");
    if (!el) {
      el = alvo.document.createElement("div"); el.id = "dadosAtualizados";
      el.style.cssText = "margin-top:3px;font-size:12px;line-height:1.4;font-weight:600;opacity:.92;font-variant-numeric:tabular-nums";
      titulo.insertAdjacentElement("afterend", el);
    }
    el.textContent = textoData(d.quando);
    el.title = d.nome ? "Arquivo mais recente carregado: " + d.nome : "";
    return d;
  }

  const api = { PAINEIS, TEXTOS, CENTRAL, suporta, serve, raizDaCentral, acha, permitida, sumiu, liga, faixa, maisRecente, textoData, guardada, guarda, mostraData };
  alvo.PastaDoPainel = api;
  if (typeof module !== "undefined" && module.exports) module.exports = api;
})(typeof window !== "undefined" ? window : globalThis);
