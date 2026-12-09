/* =========================================================
   Página da carta (template único para todas as cartas).
   URL: carta.html?id=<id-da-carta>   ex.: carta.html?id=mem-01

   Cartas com "resposta" no JSON (Verdade ou Mito e Desafio Científico) mostram
   primeiro só a frente. A resposta é montada na página apenas quando a pessoa toca
   em "Revelar resposta" e é retirada dela ao ocultar. Assim ela não pode ser
   antecipada por leitor de tela, leitura em voz alta, MP3 ou VLibras.
   ========================================================= */
(function () {
  "use strict";

  var TITULO_LONGO = 60; // caracteres: títulos maiores (afirmações) usam fonte um pouco menor

  document.addEventListener("DOMContentLoaded", function () {
    var CA = window.CA;
    var conteudo = document.getElementById("conteudo");
    var carregando = document.getElementById("carregando");
    var cartaEl = document.getElementById("carta");

    var parametro = new URLSearchParams(window.location.search).get("id");
    var id = parametro ? parametro.trim().toLowerCase() : "";

    CA.carregarDados()
      .then(function (dados) {
        CA.aplicarNomeProjeto(dados.projeto);

        if (!id) {
          return falhar("Nenhuma carta foi indicada",
            "O endereço não diz qual carta abrir. Escaneie de novo o QR Code da carta ou escolha uma carta na página inicial.");
        }
        if (!CA.idValido(id)) {
          return falhar("Carta não encontrada",
            "O código da carta neste endereço não é válido. Escaneie de novo o QR Code ou escolha uma carta na página inicial.");
        }

        var carta = dados.cartas.find(function (c) { return c.id === id; });
        if (!carta) {
          return falhar("Carta não encontrada",
            "Não encontramos a carta " + CA.siglaCarta(id) + ". Escolha uma carta na página inicial.");
        }
        var jogo = dados.jogos.find(function (j) { return j.id === carta.jogo; });
        mostrarCarta(carta, jogo, dados.cartas);
      })
      .catch(function (erro) {
        console.error("[Ciências em Ação] Falha ao carregar os dados:", erro);
        falhar("Não foi possível abrir a carta",
          "Houve um problema ao carregar o conteúdo. Verifique a internet e tente recarregar a página.");
      });

    function falhar(titulo, mensagem) {
      carregando.hidden = true;
      cartaEl.hidden = true;
      var area = document.getElementById("erro");
      area.hidden = false;
      CA.mostrarErro(area, titulo, mensagem);
    }

    function mostrarCarta(carta, jogo, cartas) {
      // Cor e identificação do jogo
      conteudo.setAttribute("data-jogo", jogo.id);
      var etiquetaJogo = document.getElementById("carta-jogo");
      etiquetaJogo.textContent = "";
      etiquetaJogo.appendChild(CA.icone(jogo.icone || "gota"));
      var nomeJogo = document.createElement("span");
      nomeJogo.textContent = jogo.nome;
      etiquetaJogo.appendChild(nomeJogo);

      // Voltar leva à página da atividade
      document.getElementById("voltar").href = "jogo.html?id=" + encodeURIComponent(jogo.id);
      document.getElementById("voltar-texto").textContent = "Voltar para " + jogo.nome;

      document.getElementById("carta-id").textContent = "Carta " + CA.siglaCarta(carta.id);

      var rotulo = document.getElementById("carta-rotulo");
      if (typeof carta.rotulo === "string" && carta.rotulo.trim()) {
        rotulo.textContent = carta.rotulo.trim();
        rotulo.hidden = false;
      }
      var titulo = document.getElementById("carta-titulo");
      titulo.textContent = carta.titulo;
      if (carta.titulo.length > TITULO_LONGO) titulo.classList.add("carta__titulo--longo");

      // Imagem (opcional). Se faltar ou falhar, a carta segue sem ela, sem espaço vazio.
      var figura = document.getElementById("carta-figura");
      var caminhoImagem = CA.caminhoSeguro(carta.imagem);
      if (caminhoImagem) {
        var img = document.getElementById("carta-imagem");
        img.addEventListener("error", function () {
          figura.hidden = true;
          console.warn("[Ciências em Ação] Imagem não encontrada:", caminhoImagem);
        });
        img.alt = typeof carta.imagemAlt === "string" ? carta.imagemAlt.trim() : "";
        img.src = caminhoImagem;
        figura.hidden = false;
      }

      // Texto da frente: um parágrafo por item (sempre como texto puro, nunca como HTML)
      var textoEl = document.getElementById("carta-texto");
      textoEl.textContent = "";
      carta.texto.forEach(function (item) {
        var p = paragrafo(item);
        if (p) textoEl.appendChild(p);
      });
      document.getElementById("secao-texto").hidden = !textoEl.children.length;

      // Vídeo de Libras com intérprete humano (opcional, para etapa futura)
      var caminhoVideo = CA.caminhoSeguro(carta.videoLibras);
      if (caminhoVideo) {
        var video = document.getElementById("libras-video-arquivo");
        video.addEventListener("error", function () {
          document.getElementById("libras-video").hidden = true;
        });
        video.src = caminhoVideo;
        document.getElementById("libras-video").hidden = false;
      }

      var nome = CA.nomeProjeto();
      document.title = carta.titulo + " · " + jogo.nome + (nome ? " · " + nome : "");

      carregando.hidden = true;
      cartaEl.hidden = false;

      // O texto da carta (ou a afirmação, que é o próprio título) vem antes do áudio
      var onde = "O texto da carta está acima.";
      CA.iniciarPlayer({
        caminho: carta.audio,
        textos: {
          semCaminho: "Esta carta ainda não tem narração em áudio. " + onde,
          naoExiste: "O áudio desta carta ainda não está disponível. " + onde,
          erro: "Não foi possível carregar o áudio desta carta. Verifique a internet e tente de novo mais tarde. " + onde,
          naoSuportado: "Este áudio não pode ser tocado neste aparelho. " + onde
        }
      });
      if (carta.resposta) prepararResposta(carta);
      prepararNavegacao(carta, cartas);
    }

    /* ---------- Navegação sequencial entre as cartas da mesma atividade ----------
       A ordem é a de dados/cartas.json (a mesma da página da atividade), sem lista
       própria no código. Os botões são links comuns para o endereço individual da
       carta vizinha: a nova carta carrega do zero, no topo, com a resposta oculta. */

    function prepararNavegacao(carta, cartas) {
      var lista = cartas.filter(function (c) { return c.jogo === carta.jogo; });
      var posicao = lista.indexOf(carta);
      if (posicao < 0) return;

      document.getElementById("carta-posicao").textContent =
        "Carta " + (posicao + 1) + " de " + lista.length;
      configurarVizinha(document.getElementById("carta-anterior"), lista[posicao - 1]);
      configurarVizinha(document.getElementById("carta-proxima"), lista[posicao + 1]);
      document.getElementById("carta-navegacao").hidden = false;
    }

    function configurarVizinha(link, vizinha) {
      var destino = link.querySelector("[data-destino]");
      if (!vizinha) {
        // Primeira ou última carta: o botão fica visível, mas desativado e fora da ordem do Tab
        link.removeAttribute("href");
        link.setAttribute("role", "link");
        link.setAttribute("aria-disabled", "true");
        destino.textContent = "";
        return;
      }
      link.href = CA.enderecoCarta(vizinha.id);
      link.removeAttribute("role");
      link.removeAttribute("aria-disabled");
      destino.textContent = " (" + CA.siglaCarta(vizinha.id) + ")";
      link.addEventListener("click", function (e) {
        // Abrir em nova aba (Ctrl, Shift, botão do meio) não tira a pessoa desta carta
        if (e.defaultPrevented || e.button !== 0 || e.ctrlKey || e.metaKey || e.shiftKey || e.altKey) return;
        pararReproducao();
      });
    }

    // Ao trocar de carta, nada continua tocando: áudios em MP3 e a voz do aparelho
    function pararReproducao() {
      document.querySelectorAll("audio, video").forEach(function (midia) {
        if (!midia.paused) midia.pause();
      });
      if ("speechSynthesis" in window) {
        try { window.speechSynthesis.cancel(); } catch (erro) { /* navegador sem suporte completo */ }
      }
    }

    /* ---------- Resposta: revelar e ocultar ---------- */

    function prepararResposta(carta) {
      var secao = document.getElementById("secao-resposta");
      var botao = document.getElementById("resposta-alternar");
      var botaoTexto = botao.querySelector("[data-texto]");
      var botaoIcone = botao.querySelector("use");
      var area = document.getElementById("resposta-conteudo");
      var anuncio = document.getElementById("resposta-anuncio");
      var modelo = document.getElementById("modelo-resposta-controles");
      var aberta = false;
      var player = null;
      var leitura = null;

      secao.hidden = false;
      botao.addEventListener("click", function () {
        if (aberta) ocultar(); else revelar();
      });

      function revelar() {
        var texto = document.createElement("div");
        texto.className = "resposta__texto";
        texto.id = "resposta-texto";
        if (carta.resposta.veredito) texto.appendChild(veredito(carta.resposta.veredito));
        carta.resposta.itens.forEach(function (item) {
          var p = paragrafo(item);
          if (p) texto.appendChild(p);
        });
        area.appendChild(texto);

        // Ilustração da explicação (opcional): como o texto, só existe depois de revelar
        var caminhoImagem = CA.caminhoSeguro(carta.imagemResposta);
        if (caminhoImagem) {
          var figura = document.createElement("figure");
          figura.className = "resposta__figura";
          var img = document.createElement("img");
          img.alt = typeof carta.imagemRespostaAlt === "string" ? carta.imagemRespostaAlt.trim() : "";
          img.width = 800;
          img.height = 480;
          img.decoding = "async";
          img.addEventListener("error", function () {
            if (figura.parentNode) figura.parentNode.removeChild(figura);
            console.warn("[Ciências em Ação] Imagem da resposta não encontrada:", caminhoImagem);
          });
          img.src = caminhoImagem;
          figura.appendChild(img);
          area.appendChild(figura);
        }

        var controles = modelo.content.cloneNode(true);
        darIds(controles, "resposta");
        area.appendChild(controles);

        area.hidden = false;
        aberta = true;
        atualizarBotao();
        anuncio.textContent = "Resposta revelada.";

        // Voz do aparelho da resposta: preparada primeiro e escondida; só aparece se o MP3 faltar
        leitura = CA.iniciarLeitura(area.querySelector("[data-leitura]"));
        // Áudio gravado da resposta: só aparece se o arquivo existir (sem aviso quando falta)
        player = CA.iniciarPlayer({
          caminho: carta.audioResposta,
          raiz: area.querySelector("[data-player-resposta]"),
          aviso: null,
          rotulo: "Ouvir a resposta",
          silencioso: true
        });
      }

      function ocultar() {
        // Interrompe áudio e leitura da resposta antes de retirá-la da página
        if (player) player.destruir();
        if (leitura) leitura.destruir();
        player = leitura = null;
        // Se o VLibras estiver aberto, pode estar traduzindo a resposta: a janela é fechada
        var librasFechado = typeof CA.fecharLibras === "function" && CA.fecharLibras();
        area.hidden = true;
        area.textContent = "";
        aberta = false;
        atualizarBotao();
        anuncio.textContent = "Resposta ocultada." + (librasFechado ? " O tradutor de Libras foi fechado." : "");
      }

      function atualizarBotao() {
        botao.setAttribute("aria-expanded", aberta ? "true" : "false");
        botaoTexto.textContent = aberta ? "Ocultar resposta" : "Revelar resposta";
        botaoIcone.setAttribute("href", "imagens/icones.svg#" + (aberta ? "olho-fechado" : "olho"));
      }

      // Sair da página com a resposta aberta: nada fica tocando
      window.addEventListener("pagehide", function () { if (aberta && player) player.parar(); });
    }

    // VERDADE ou MITO: palavra escrita e ícone próprios, não só a cor
    function veredito(valor) {
      var verdade = valor === "VERDADE";
      var p = document.createElement("p");
      p.className = "veredito veredito--" + (verdade ? "verdade" : "mito");
      p.appendChild(CA.icone(verdade ? "certo" : "errado"));
      var frase = document.createElement("span");
      frase.appendChild(document.createTextNode("Resposta: "));
      var palavra = document.createElement("strong");
      palavra.className = "veredito__palavra";
      palavra.textContent = valor;
      frase.appendChild(palavra);
      // O ponto final continua no texto (leitura em voz alta e leitor de tela), mas não aparece
      // solto depois da pílula (RES-04)
      var ponto = document.createElement("span");
      ponto.className = "visualmente-oculto";
      ponto.textContent = ".";
      frase.appendChild(ponto);
      p.appendChild(frase);
      return p;
    }
  });

  // Item de texto: "frase" ou { rotulo: "Situação", texto: "frase" }
  function paragrafo(item) {
    var rotulo = item && typeof item === "object" ? item.rotulo : null;
    var texto = item && typeof item === "object" ? item.texto : item;
    if (typeof texto !== "string" || !texto.trim()) return null;
    var p = document.createElement("p");
    if (typeof rotulo === "string" && rotulo.trim()) {
      var forte = document.createElement("strong");
      forte.className = "rotulo-item";
      forte.textContent = rotulo.trim() + ":";
      p.appendChild(forte);
      p.appendChild(document.createTextNode(" "));
    }
    p.appendChild(document.createTextNode(texto.trim()));
    return p;
  }

  // Ids únicos para os elementos do modelo (data-id, data-para, data-rotulado-por)
  function darIds(fragmento, sufixo) {
    fragmento.querySelectorAll("[data-id]").forEach(function (el) { el.id = el.getAttribute("data-id") + "-" + sufixo; });
    fragmento.querySelectorAll("[data-para]").forEach(function (el) { el.htmlFor = el.getAttribute("data-para") + "-" + sufixo; });
    fragmento.querySelectorAll("[data-rotulado-por]").forEach(function (el) {
      el.setAttribute("aria-labelledby", el.getAttribute("data-rotulado-por") + "-" + sufixo);
    });
  }
})();
