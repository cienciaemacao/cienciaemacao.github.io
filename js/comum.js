/* =========================================================
   Funções compartilhadas entre as páginas.
   Exposto como window.CA (Ciências em Ação).
   ========================================================= */
(function () {
  "use strict";

  var CAMINHO_DADOS = "dados/cartas.json";
  var CHAVE_TAMANHO = "ca-tamanho-texto";
  var NIVEIS_TAMANHO = [100, 112.5, 125, 150, 175, 200];
  var FORMATO_ID = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

  /* ---------- Dados ---------- */

  function carregarDados() {
    return fetch(CAMINHO_DADOS, { cache: "no-cache" })
      .then(function (resposta) {
        if (!resposta.ok) throw new Error("HTTP " + resposta.status);
        return resposta.json();
      })
      .then(normalizarDados);
  }

  // Descarta registros incompletos sem derrubar a página inteira.
  function normalizarDados(dados) {
    if (!dados || !Array.isArray(dados.jogos) || !Array.isArray(dados.cartas)) {
      throw new Error("Estrutura de dados inválida");
    }
    var jogosValidos = {};
    var jogos = dados.jogos.filter(function (jogo) {
      var ok = jogo && idValido(jogo.id) && texto(jogo.nome);
      if (!ok) console.warn("[Ciências em Ação] Jogo ignorado (dados incompletos):", jogo);
      if (ok) jogosValidos[jogo.id] = true;
      return ok;
    });
    var vistos = {};
    var cartas = dados.cartas.filter(function (carta) {
      var ok = carta && idValido(carta.id) && jogosValidos[carta.jogo] &&
        texto(carta.titulo) && Array.isArray(carta.texto) && !vistos[carta.id];
      if (ok && carta.resposta && !Array.isArray(carta.resposta.itens)) ok = false;
      if (!ok) console.warn("[Ciências em Ação] Carta ignorada (dados incompletos ou ID repetido):", carta);
      if (ok) vistos[carta.id] = true;
      return ok;
    });
    return { projeto: dados.projeto || {}, jogos: jogos, cartas: cartas };
  }

  function idValido(id) {
    return typeof id === "string" && id.length <= 40 && FORMATO_ID.test(id);
  }

  function texto(valor) {
    return typeof valor === "string" && valor.trim() !== "";
  }

  // Aceita só caminhos de arquivo comuns (relativos ou https). Bloqueia javascript:, data: etc.
  function caminhoSeguro(caminho) {
    if (!texto(caminho)) return null;
    var limpo = caminho.trim();
    if (/^[a-z][a-z0-9+.-]*:/i.test(limpo) && !/^https:\/\//i.test(limpo)) return null;
    return limpo;
  }

  /* ---------- Nome e créditos do projeto ----------
     O HTML já traz os valores oficiais (aparecem antes do carregamento e em buscadores);
     o JSON é a fonte oficial e prevalece se for alterado. */

  var nomeCarregado = "";

  function aplicarNomeProjeto(projeto) {
    if (!projeto) return;
    var nome = texto(projeto.nome) ? projeto.nome.trim() : null;
    if (nome) {
      nomeCarregado = nome;
      document.querySelectorAll("[data-nome-projeto]").forEach(function (el) { el.textContent = nome; });
    }
    document.querySelectorAll("[data-projeto-campo]").forEach(function (el) {
      var valor = projeto[el.getAttribute("data-projeto-campo")];
      if (Array.isArray(valor)) valor = juntarLista(valor.filter(texto));
      if (texto(valor)) el.textContent = valor.trim();
    });
  }

  function nomeProjeto() {
    if (nomeCarregado) return nomeCarregado;
    var el = document.querySelector("[data-nome-projeto]");
    return el ? el.textContent.trim() : "";
  }

  // ["A", "B", "C"] vira "A, B e C"
  function juntarLista(lista) {
    if (lista.length < 2) return lista.join("");
    return lista.slice(0, -1).join(", ") + " e " + lista[lista.length - 1];
  }

  function textoContagem(n) {
    return n === 1 ? "1 carta" : n + " cartas";
  }

  /* ---------- Link de carta (página da atividade) ---------- */

  // Endereço individual de uma carta (o mesmo que vai nos QR Codes). Relativo, para
  // funcionar em qualquer pasta de publicação, inclusive no GitHub Pages.
  function enderecoCarta(id) {
    return "carta.html?id=" + encodeURIComponent(id);
  }

  function linkCarta(carta) {
    var link = document.createElement("a");
    link.className = "link-carta";
    link.href = enderecoCarta(carta.id);
    var sigla = document.createElement("span");
    sigla.className = "link-carta__id";
    sigla.textContent = siglaCarta(carta.id);
    var nome = document.createElement("span");
    nome.className = "link-carta__nome";
    nome.textContent = carta.titulo;
    var seta = document.createElement("span");
    seta.className = "link-carta__seta";
    seta.appendChild(icone("seta-avancar"));
    link.appendChild(sigla);
    link.appendChild(document.createTextNode(" "));
    link.appendChild(nome);
    link.appendChild(seta);
    return link;
  }

  /* ---------- Ícones (sprite em imagens/icones.svg) ---------- */

  function icone(nome, classe) {
    var ns = "http://www.w3.org/2000/svg";
    var svg = document.createElementNS(ns, "svg");
    svg.setAttribute("aria-hidden", "true");
    svg.setAttribute("focusable", "false");
    if (classe) svg.setAttribute("class", classe);
    var use = document.createElementNS(ns, "use");
    use.setAttribute("href", "imagens/icones.svg#" + nome);
    svg.appendChild(use);
    return svg;
  }

  /* ---------- Tamanho do texto ---------- */

  function iniciarTamanhoTexto() {
    var grupo = document.querySelector("[data-controle-tamanho]");
    if (!grupo) return;
    grupo.hidden = false;

    var anuncio = grupo.querySelector("[data-tamanho-anuncio]");
    var botoes = {
      menos: grupo.querySelector('[data-tamanho="menos"]'),
      padrao: grupo.querySelector('[data-tamanho="padrao"]'),
      mais: grupo.querySelector('[data-tamanho="mais"]')
    };

    var atual = lerTamanho();
    atualizarBotoes();

    grupo.addEventListener("click", function (evento) {
      var botao = evento.target.closest("[data-tamanho]");
      if (!botao || botao.disabled) return;
      var indice = NIVEIS_TAMANHO.indexOf(atual);
      if (botao.dataset.tamanho === "mais") indice = Math.min(indice + 1, NIVEIS_TAMANHO.length - 1);
      if (botao.dataset.tamanho === "menos") indice = Math.max(indice - 1, 0);
      if (botao.dataset.tamanho === "padrao") indice = 0;
      atual = NIVEIS_TAMANHO[indice];
      document.documentElement.style.fontSize = atual === 100 ? "" : atual + "%";
      try { localStorage.setItem(CHAVE_TAMANHO, String(atual)); } catch (e) { /* sem armazenamento */ }
      atualizarBotoes();
      if (anuncio) anuncio.textContent = "Tamanho do texto: " + String(atual).replace(".", ",") + "%";
    });

    function atualizarBotoes() {
      botoes.menos.disabled = atual <= NIVEIS_TAMANHO[0];
      botoes.padrao.disabled = atual === 100;
      botoes.mais.disabled = atual >= NIVEIS_TAMANHO[NIVEIS_TAMANHO.length - 1];
    }
  }

  function lerTamanho() {
    try {
      var salvo = parseFloat(localStorage.getItem(CHAVE_TAMANHO));
      if (NIVEIS_TAMANHO.indexOf(salvo) !== -1) return salvo;
    } catch (e) { /* sem armazenamento */ }
    return 100;
  }

  /* ---------- Utilidades ---------- */

  function siglaCarta(id) {
    return id.toUpperCase();
  }

  function mostrarErro(container, titulo, mensagem) {
    container.textContent = "";
    var bloco = document.createElement("div");
    bloco.className = "bloco erro-pagina";
    var h1 = document.createElement("h1");
    h1.textContent = titulo;
    h1.tabIndex = -1;
    var p = document.createElement("p");
    p.textContent = mensagem;
    var link = document.createElement("a");
    link.className = "botao";
    link.href = "./";
    link.appendChild(icone("seta-voltar"));
    link.appendChild(document.createTextNode("Ir para o início"));
    bloco.appendChild(h1);
    bloco.appendChild(p);
    bloco.appendChild(link);
    container.appendChild(bloco);
    var nome = nomeProjeto();
    document.title = titulo + (nome ? " · " + nome : "");
  }

  window.CA = window.CA || {};
  var exportar = {
    carregarDados: carregarDados,
    idValido: idValido,
    caminhoSeguro: caminhoSeguro,
    aplicarNomeProjeto: aplicarNomeProjeto,
    nomeProjeto: nomeProjeto,
    textoContagem: textoContagem,
    enderecoCarta: enderecoCarta,
    linkCarta: linkCarta,
    icone: icone,
    siglaCarta: siglaCarta,
    mostrarErro: mostrarErro
  };
  Object.keys(exportar).forEach(function (k) { window.CA[k] = exportar[k]; });

  /* ---------- Seções expansíveis (ex.: "Tradução em Libras") ----------
     Botão dentro do título, com aria-expanded e aria-controls. Começa recolhida. */
  function iniciarExpansiveis() {
    document.querySelectorAll("[data-expansivel]").forEach(function (botao) {
      var conteudo = document.getElementById(botao.getAttribute("aria-controls"));
      if (!conteudo) return;
      botao.addEventListener("click", function () {
        var abrir = botao.getAttribute("aria-expanded") !== "true";
        botao.setAttribute("aria-expanded", abrir ? "true" : "false");
        conteudo.hidden = !abrir;
      });
    });
  }

  document.addEventListener("DOMContentLoaded", iniciarTamanhoTexto);
  document.addEventListener("DOMContentLoaded", iniciarExpansiveis);
})();
