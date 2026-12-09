/* =========================================================
   Integração com o widget oficial VLibras (Governo Federal).
   Documentação: https://www.vlibras.gov.br/doc/widget/installation/webpageintegration.html

   Pela documentação (widget 7), basta carregar o script oficial: ele se
   inicializa sozinho e cria o botão flutuante na lateral direita.
   Aqui o script é carregado de forma assíncrona para que uma falha do
   serviço externo nunca trave a página: texto e áudio seguem funcionando,
   e a seção "Tradução em Libras" informa a situação.
   ========================================================= */
(function () {
  "use strict";

  var URL_VLIBRAS = "https://vlibras.gov.br/app/vlibras-plugin.js";
  var TEMPO_LIMITE_MS = 15000;

  var MENSAGENS = {
    carregando: "Carregando o tradutor de Libras…",
    disponivel: "Tradutor de Libras pronto. O botão de Libras fica na lateral direita da tela.",
    indisponivel: "O tradutor de Libras não carregou agora. Pode ser falta de internet ou instabilidade no serviço do VLibras. O texto e o áudio continuam funcionando. Tente recarregar a página mais tarde."
  };

  var concluido = false;

  function definirEstado(estado) {
    document.querySelectorAll("[data-libras-status]").forEach(function (el) {
      el.textContent = MENSAGENS[estado];
      el.setAttribute("data-estado", estado);
      el.className = "aviso " + (estado === "indisponivel" ? "aviso--erro" : "aviso--info");
    });
  }

  function concluir(sucesso) {
    if (concluido) return;
    concluido = true;
    clearTimeout(limite);
    definirEstado(sucesso ? "disponivel" : "indisponivel");
  }

  /* O widget guarda no navegador (localStorage "@vlibras-widget") se o painel estava
     aberto e o reabre sozinho na página seguinte, cobrindo o conteúdo. Como cada carta
     é aberta por um QR Code, a página deve sempre começar só com o botão flutuante.
     A documentação oficial não oferece opção para isso, então, antes de carregar o widget,
     só a marcação "aberto" é desligada; as preferências da pessoa (avatar, velocidade,
     legenda, opacidade) ficam como estão. Se o formato mudar em versão futura, nada é alterado. */
  function comecarComPainelFechado() {
    try {
      var chave = "@vlibras-widget";
      var dados = JSON.parse(localStorage.getItem(chave));
      if (dados && dados.state && dados.state.isOpen === true) {
        dados.state.isOpen = false;
        localStorage.setItem(chave, JSON.stringify(dados));
      }
    } catch (e) { /* sem armazenamento ou formato desconhecido: não mexe */ }
  }

  definirEstado("carregando");
  comecarComPainelFechado();

  var limite = setTimeout(function () { concluir(false); }, TEMPO_LIMITE_MS);

  var script = document.createElement("script");
  script.src = URL_VLIBRAS;
  script.async = true;
  script.onload = function () {
    concluir(!!window.VLibras);
    if (window.VLibras) iniciarBotaoFechar();
  };
  script.onerror = function () { concluir(false); };
  document.head.appendChild(script);

  /* =========================================================
     Botão externo "Fechar Libras"
     No Safari, os ícones da janela do VLibras não aparecem (o servidor oficial
     redireciona as imagens para uma CDN que o Safari recusa), então o X nativo
     fica invisível, embora funcione. Este botão do site aparece só com o painel
     aberto e aciona o botão Fechar NATIVO do widget (o mesmo toque da pessoa).

     Dependência (não há API pública de fechamento na documentação oficial):
     - o widget cria #vlibras-app-root com shadow DOM aberto;
     - o botão nativo de fechar tem aria-label="Fechar".
     Se uma versão futura mudar isso, o botão simplesmente não aparece e o
     widget continua funcionando como antes. Nenhum arquivo do VLibras é alterado.
     ========================================================= */
  function iniciarBotaoFechar() {
    var MARGEM = 8;
    var botao = document.createElement("button");
    botao.type = "button";
    botao.className = "fechar-libras";
    botao.hidden = true;
    botao.innerHTML = '<svg aria-hidden="true" focusable="false"><use href="imagens/icones.svg#fechar"/></svg><span>Fechar Libras</span>';
    var anuncio = document.createElement("p");
    anuncio.className = "visualmente-oculto";
    anuncio.setAttribute("aria-live", "polite");
    document.body.appendChild(botao);
    document.body.appendChild(anuncio);

    var aberto = false;
    var agendado = false;
    var observandoRaiz = null;

    // Botão Fechar nativo visível + a janela (primeiro ancestral com position: fixed)
    function estadoDoPainel() {
      var host = document.getElementById("vlibras-app-root");
      var raiz = host && host.shadowRoot;
      if (!raiz) return null;
      observar(raiz);
      var candidatos = raiz.querySelectorAll('button[aria-label="Fechar"]');
      for (var i = 0; i < candidatos.length; i++) {
        var nativo = candidatos[i];
        var r = nativo.getBoundingClientRect();
        var naTela = r.width > 0 && r.right > 0 && r.left < window.innerWidth && r.bottom > 0 && r.top < window.innerHeight;
        if (!naTela || nativo.closest('[aria-hidden="true"], [inert]')) continue;
        var janela = nativo;
        while (janela && janela.nodeType === 1 && getComputedStyle(janela).position !== "fixed") janela = janela.parentElement;
        if (!janela || janela.nodeType !== 1 || parseFloat(getComputedStyle(janela).opacity) < 0.05) continue;
        return { nativo: nativo, janela: janela, controles: controlesVisiveis(raiz, janela) };
      }
      return null;
    }

    /* Retângulos dos botões nativos visíveis, para o nosso botão nunca ficar por cima deles.
       Em lista.camadas, as camadas flutuantes da janela que contêm esses botões (primeiro
       ancestral com position absolute ou fixed antes da janela), como o aviso de coleta de
       dados do VLibras, que cobre a barra de controles até a pessoa responder. Só o
       posicionamento CSS é usado, sem depender de nomes de classe do widget. */
    function controlesVisiveis(raiz, janela) {
      var lista = [];
      var camadas = [];
      raiz.querySelectorAll("button").forEach(function (b) {
        var r = b.getBoundingClientRect();
        if (!(r.width > 0 && r.height > 0 && r.right > 0 && r.left < window.innerWidth && r.bottom > 0 && r.top < window.innerHeight &&
          !b.closest('[aria-hidden="true"], [inert]'))) return;
        lista.push(r);
        var c = b.parentElement;
        while (c && c !== janela && !/^(absolute|fixed)$/.test(getComputedStyle(c).position)) c = c.parentElement;
        if (c && c !== janela && camadas.indexOf(c) < 0) camadas.push(c);
      });
      lista.camadas = camadas.map(function (c) { return c.getBoundingClientRect(); });
      return lista;
    }

    function atualizar() {
      agendado = false;
      var estado = estadoDoPainel();
      if (estado) {
        if (!aberto) {
          // Fica depois da camada do widget no documento, para receber o toque por cima dela
          var host = document.getElementById("vlibras-app-root");
          if (host && (host.compareDocumentPosition(botao) & Node.DOCUMENT_POSITION_PRECEDING)) document.body.appendChild(botao);
        }
        botao.hidden = false;
        posicionar(estado.janela.getBoundingClientRect(), estado.controles);
        if (!aberto) {
          aberto = true;
          anuncio.textContent = "Tradutor de Libras aberto. Para fechar, use o botão Fechar Libras.";
        }
      } else if (aberto) {
        aberto = false;
        var tinhaFoco = document.activeElement === botao;
        botao.hidden = true;
        anuncio.textContent = "Tradutor de Libras fechado.";
        if (tinhaFoco) devolverFoco();
      }
    }

    /* Escolhe onde mostrar o botão, na ordem:
       1) espaço livre ao lado da janela (abaixo, acima, à esquerda, à direita), sem tocá-la;
       2) janela expandida (ocupa a tela): canto inferior acima da barra de controles do
          VLibras, longe da legenda e do rosto do avatar; nunca por cima de um botão nativo
          nem de uma camada flutuante que cubra essa barra (aviso de coleta de dados). */
    function posicionar(p, controles) {
      var vw = window.innerWidth;
      var vh = window.innerHeight;
      var w = botao.offsetWidth;
      var h = botao.offsetHeight;
      var m = MARGEM;
      var candidatos = [
        [p.right - w, p.bottom + m, true],
        [p.right - w, p.top - h - m, true],
        [p.left - w - m, p.top, true],
        [p.right + m, p.top, true]
      ];
      // Topo da barra de controles de baixo (linha de botões mais baixa da janela)
      var maisBaixo = 0;
      controles.forEach(function (r) { if (r.bottom > maisBaixo) maisBaixo = r.bottom; });
      var topoBarra = maisBaixo;
      controles.forEach(function (r) { if (r.bottom >= maisBaixo - 4 && r.top < topoBarra) topoBarra = r.top; });
      // Camada flutuante por cima da barra (ex.: aviso de coleta de dados): o botão vai para cima
      // dela e nunca a cobre; respondido o aviso, a camada some e o botão volta para cima da barra
      var faixaDaBarra = topoBarra;
      (controles.camadas || []).forEach(function (r) {
        if (r.width > 0 && r.height > 0 && r.top < maisBaixo && r.bottom > faixaDaBarra) {
          if (r.top < topoBarra) topoBarra = r.top;
          controles.push(r);
        }
      });
      var acimaDaBarra = Math.min(topoBarra, vh) - h - m;
      candidatos.push([m, acimaDaBarra, false], [vw - w - m, acimaDaBarra, false], [m, vh - h - m, false]);

      var escolhido = null;
      for (var i = 0; i < candidatos.length && !escolhido; i++) {
        var x = candidatos[i][0], y = candidatos[i][1], foraDaJanela = candidatos[i][2];
        var caixa = { left: x, top: y, right: x + w, bottom: y + h };
        if (x < m || y < m || caixa.right > vw - m || caixa.bottom > vh - m) continue;
        if (foraDaJanela && cruza(caixa, p)) continue;
        if (controles.some(function (r) { return cruza(caixa, r); })) continue;
        escolhido = caixa;
      }
      if (!escolhido) escolhido = { left: m, top: Math.max(vh - h - m, m) };
      botao.style.left = Math.round(escolhido.left) + "px";
      botao.style.top = Math.round(escolhido.top) + "px";
    }

    function cruza(a, b) {
      return a.left < b.right && a.right > b.left && a.top < b.bottom && a.bottom > b.top;
    }

    function devolverFoco() {
      // O foco volta para o botão oficial de Libras, que reaparece depois da animação de fechar
      var tentativas = 0;
      var intervalo = setInterval(function () {
        var inicial = window.VLibrasWidget && window.VLibrasWidget.initBtn;
        if (inicial && inicial.getBoundingClientRect().width > 0) { inicial.focus(); clearInterval(intervalo); }
        else if (++tentativas > 15) clearInterval(intervalo);
      }, 100);
    }

    function agendar() {
      if (agendado) return;
      agendado = true;
      window.requestAnimationFrame(atualizar);
    }

    // Reage a abrir, fechar, arrastar e às animações do widget
    function observar(raiz) {
      if (observandoRaiz === raiz) return;
      observandoRaiz = raiz;
      new MutationObserver(agendar).observe(raiz, { subtree: true, childList: true, attributes: true });
      raiz.addEventListener("transitionend", agendar);
      raiz.addEventListener("animationend", agendar);
    }

    // O clique é tratado na fase de captura da janela: com a janela expandida, o widget
    // intercepta cliques fora dele antes que cheguem aos elementos da página.
    // Toque, mouse, Enter e Espaço geram este mesmo evento.
    window.addEventListener("click", function (evento) {
      var alvo = evento.target;
      if (!alvo || !alvo.closest || alvo.closest(".fechar-libras") !== botao) return;
      var estado = estadoDoPainel();
      if (estado) estado.nativo.click();
      [150, 400, 800].forEach(function (ms) { setTimeout(atualizar, ms); });
    }, true);

    /* Usado pela carta ao ocultar uma resposta: se a janela do VLibras estiver aberta,
       ela é fechada pelo mesmo botão nativo, para interromper uma tradução da resposta
       que ainda esteja em andamento. Devolve true se havia janela aberta. */
    window.CA = window.CA || {};
    window.CA.fecharLibras = function () {
      var estado = estadoDoPainel();
      if (!estado) return false;
      estado.nativo.click();
      [150, 400, 800].forEach(function (ms) { setTimeout(atualizar, ms); });
      return true;
    };

    new MutationObserver(agendar).observe(document.body, { childList: true });
    window.addEventListener("resize", agendar);
    // Rede de segurança para estados que não geram eventos (ex.: fim de animação sem evento)
    setInterval(atualizar, 700);
    atualizar();
  }
})();
