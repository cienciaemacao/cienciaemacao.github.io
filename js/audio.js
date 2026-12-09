/* =========================================================
   Reprodutor de áudio acessível (MP3 gravado).
   - Nunca toca sozinho: só começa quando a pessoa aperta o botão.
   - Antes de mostrar os controles, confere se o arquivo existe.
     Se não existir, mostra um aviso claro (ou nada, no modo "silencioso")
     em vez de controles de um arquivo que não existe.
   - Pode haver mais de um reprodutor na página (frente da carta, resposta,
     instruções da atividade). Só um toca por vez, e nunca junto com a
     leitura em voz alta (evento "ca:reproducao").

   Uso: CA.iniciarPlayer({ caminho, raiz, aviso, avisoTexto, rotulo, silencioso, textos })
   Os elementos são encontrados dentro de "raiz" pelos atributos data-audio-*.
   Devolve { parar, destruir }.
   ========================================================= */
(function () {
  "use strict";

  var SALTO_SEGUNDOS = 10;
  var EVENTO = "ca:reproducao";

  var TEXTOS_PADRAO = {
    semCaminho: "Esta carta ainda não tem narração em áudio. O texto da carta está acima.",
    naoExiste: "O áudio desta carta ainda não está disponível. O texto da carta está acima.",
    erro: "Não foi possível carregar o áudio desta carta. Verifique a internet e tente de novo mais tarde. O texto da carta está acima.",
    naoSuportado: "Este áudio não pode ser tocado neste aparelho. O texto da carta está acima."
  };

  function iniciarPlayer(opcoes) {
    opcoes = opcoes || {};
    var raiz = opcoes.raiz || document.getElementById("player");
    var aviso = opcoes.aviso === undefined ? document.getElementById("audio-indisponivel") : opcoes.aviso;
    var avisoTexto = opcoes.avisoTexto || (aviso && aviso.querySelector("p"));
    var rotulo = opcoes.rotulo || "Ouvir a carta";
    var textos = Object.assign({}, TEXTOS_PADRAO, opcoes.textos || {});
    var silencioso = opcoes.silencioso === true;

    var el = function (nome) { return raiz.querySelector("[data-audio-" + nome + "]"); };
    var audio = el("elemento");
    var botaoTocar = el("tocar");
    var botaoTocarTexto = botaoTocar.querySelector("[data-texto]");
    var botaoTocarIcone = botaoTocar.querySelector("use");
    var barra = el("barra");
    var tempoAtual = el("atual");
    var tempoTotal = el("total");
    var botaoVoltar = el("voltar");
    var botaoAvancar = el("avancar");
    var botaoRecomecar = el("recomecar");
    var velocidade = el("velocidade");
    var status = el("status");

    var caminho = window.CA.caminhoSeguro(opcoes.caminho);
    var arrastando = false;
    var ativo = true;
    var preparado = false;
    var controle = { parar: parar, destruir: destruir };

    botaoTocarTexto.textContent = rotulo;

    if (!caminho) {
      indisponivel(textos.semCaminho);
      return controle;
    }

    // Confere se o arquivo existe antes de oferecer os controles.
    fetch(caminho, { method: "HEAD", cache: "no-cache" })
      .then(function (resposta) {
        if (!ativo) return;
        if (resposta.ok) prepararAudio();
        else indisponivel(textos.naoExiste);
      })
      .catch(function () {
        // Sem como conferir (ex.: sem internet): tenta mesmo assim; o evento "error" cobre a falha.
        if (ativo) prepararAudio();
      });

    return controle;

    function prepararAudio() {
      preparado = true;
      raiz.hidden = false;
      audio.preload = "metadata";
      audio.src = caminho;
      definirHabilitado(false);

      botaoTocar.addEventListener("click", alternar);
      botaoVoltar.addEventListener("click", function () { saltar(-SALTO_SEGUNDOS); });
      botaoAvancar.addEventListener("click", function () { saltar(SALTO_SEGUNDOS); });
      botaoRecomecar.addEventListener("click", function () {
        audio.currentTime = 0;
        if (audio.paused) tocar();
        anunciar("Áudio recomeçado.");
      });
      velocidade.addEventListener("change", function () {
        audio.playbackRate = parseFloat(velocidade.value) || 1;
        anunciar("Velocidade: " + velocidade.options[velocidade.selectedIndex].text + ".");
      });

      barra.addEventListener("input", function () {
        arrastando = true;
        audio.currentTime = parseFloat(barra.value) || 0;
        atualizarTempo();
      });
      barra.addEventListener("change", function () { arrastando = false; });

      audio.addEventListener("loadedmetadata", function () {
        if (isFinite(audio.duration) && audio.duration > 0) {
          barra.max = String(Math.floor(audio.duration));
          tempoTotal.textContent = formatarTempo(audio.duration);
          definirHabilitado(true);
          atualizarTempo();
        }
      });
      audio.addEventListener("timeupdate", function () { if (!arrastando) atualizarTempo(); });
      audio.addEventListener("play", function () {
        mostrarEstado(true);
        anunciar("Tocando o áudio.");
        // Avisa os outros reprodutores e a leitura em voz alta (js/leitura.js) para não tocarem juntos
        document.dispatchEvent(new CustomEvent(EVENTO, { detail: { origem: "audio", instancia: raiz } }));
      });
      document.addEventListener(EVENTO, aoOutraReproducao);
      audio.addEventListener("pause", function () {
        mostrarEstado(false);
        if (!audio.ended) anunciar("Áudio pausado.");
      });
      audio.addEventListener("ended", function () {
        mostrarEstado(false);
        anunciar("O áudio terminou. Aperte " + rotulo + " para escutar de novo.");
      });
      audio.addEventListener("error", function () {
        if (ativo) indisponivel(textos.erro);
      });
    }

    function aoOutraReproducao(e) {
      if (e.detail && e.detail.instancia !== raiz && !audio.paused) audio.pause();
    }

    function alternar() {
      if (audio.paused) tocar(); else audio.pause();
    }

    function tocar() {
      if (audio.ended) audio.currentTime = 0;
      var promessa = audio.play();
      if (promessa && promessa.catch) {
        promessa.catch(function (erro) {
          if (erro && erro.name === "NotSupportedError") {
            indisponivel(textos.naoSuportado);
          } else if (erro && erro.name !== "AbortError") {
            anunciar("Não foi possível tocar o áudio. Tente apertar o botão de novo.", true);
          }
        });
      }
    }

    function saltar(segundos) {
      if (!isFinite(audio.duration)) return;
      audio.currentTime = Math.min(Math.max(audio.currentTime + segundos, 0), audio.duration);
      atualizarTempo();
    }

    function mostrarEstado(tocando) {
      botaoTocarTexto.textContent = tocando ? "Pausar" : (audio.currentTime > 0 && !audio.ended ? "Continuar" : rotulo);
      botaoTocarIcone.setAttribute("href", "imagens/icones.svg#" + (tocando ? "pausar" : "tocar"));
    }

    function atualizarTempo() {
      var atual = audio.currentTime || 0;
      tempoAtual.textContent = formatarTempo(atual);
      barra.value = String(Math.floor(atual));
      // Parte já tocada preenchida na barra (só visual)
      barra.style.setProperty("--progresso", (isFinite(audio.duration) && audio.duration > 0 ? Math.min(atual / audio.duration * 100, 100) : 0) + "%");
      if (isFinite(audio.duration)) {
        barra.setAttribute("aria-valuetext", tempoPorExtenso(atual) + " de " + tempoPorExtenso(audio.duration));
      }
    }

    function definirHabilitado(sim) {
      [barra, botaoVoltar, botaoAvancar, botaoRecomecar].forEach(function (b) { b.disabled = !sim; });
    }

    // Mensagens de rotina vão só para o leitor de tela; a de falha (visivel) aparece também na tela
    function anunciar(mensagem, visivel) {
      status.classList.toggle("player__status--visivel", visivel === true);
      status.textContent = mensagem;
    }

    function indisponivel(mensagem) {
      if (!audio.paused) audio.pause();
      raiz.hidden = true;
      // Sem áudio gravado (arquivo ausente ou falha), a voz do aparelho aparece como reserva,
      // se o navegador tiver leitura em voz alta (js/leitura.js marca o bloco como pronto)
      var reserva = raiz.parentNode && raiz.parentNode.querySelector("[data-leitura-reserva]");
      if (reserva && reserva.leituraControle) reserva.hidden = false;
      if (silencioso || !aviso) return;
      if (avisoTexto) avisoTexto.textContent = mensagem;
      aviso.hidden = false;
    }

    // Interrompe a reprodução (ex.: ao ocultar a resposta)
    function parar() {
      if (preparado && !audio.paused) audio.pause();
    }

    // Para e solta o arquivo e os ouvintes (o bloco vai sair da página)
    function destruir() {
      ativo = false;
      parar();
      document.removeEventListener(EVENTO, aoOutraReproducao);
      if (preparado) {
        audio.removeAttribute("src");
        audio.load();
      }
    }
  }

  function formatarTempo(segundos) {
    if (!isFinite(segundos) || segundos < 0) return "--:--";
    var total = Math.floor(segundos);
    var m = Math.floor(total / 60);
    var s = total % 60;
    return m + ":" + (s < 10 ? "0" : "") + s;
  }

  function tempoPorExtenso(segundos) {
    var total = Math.floor(segundos || 0);
    var m = Math.floor(total / 60);
    var s = total % 60;
    var partes = [];
    if (m > 0) partes.push(m + (m === 1 ? " minuto" : " minutos"));
    if (s > 0 || m === 0) partes.push(s + (s === 1 ? " segundo" : " segundos"));
    return partes.join(" e ");
  }

  window.CA = window.CA || {};
  window.CA.iniciarPlayer = iniciarPlayer;
})();
