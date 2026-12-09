/* =========================================================
   Leitura em voz alta (Text-to-Speech) com a Web Speech API do navegador.
   Sem bibliotecas, sem serviços externos, sem chave de acesso.

   Uso na página:
     <div data-leitura data-leitura-fonte="#titulo, #texto p" hidden> ...controles... </div>
     <div data-leitura-incompativel hidden> ...mensagem... </div>
   O texto é lido do próprio HTML no momento do clique, então funciona
   com conteúdo montado pelo JavaScript (como a carta).
   Pode haver mais de um bloco (ex.: frente da carta e resposta). Cada um lê só a sua
   fonte; iniciar um pausa os outros e qualquer áudio MP3 (evento "ca:reproducao").
   Blocos com data-leitura-reserva (cartas e atividades, que têm MP3) ficam escondidos: só
   aparecem quando o áudio gravado falta ou falha (js/audio.js). Na página inicial, sem MP3,
   o bloco aparece normalmente.
   Blocos criados depois do carregamento (a resposta revelada) usam CA.iniciarLeitura(bloco),
   que devolve { parar, destruir }.

   Decisões (defeitos conhecidos dos navegadores):
   - O texto é falado frase a frase: o Chrome corta falas longas (~15 s).
   - "Pausar" encerra a frase atual e guarda a posição; "Continuar" recomeça
     dessa frase. pause()/resume() nativos falham no Chrome do Android e com
     vozes online, então não são usados.
   - A primeira fala sai direto do clique (exigência do Safari no iPhone).
   ========================================================= */
(function () {
  "use strict";

  // "1x" equivale a 0,9 da velocidade do motor de voz: um pouco mais calmo, adequado a crianças.
  var TAXA_BASE = 0.9;
  var TAMANHO_MAX_TRECHO = 220;
  var EVENTO = "ca:reproducao";

  var MENSAGEM_INCOMPATIVEL = "A leitura em voz alta não funciona neste navegador. Experimente o Chrome ou o Safari atualizados, ou use o leitor de tela do aparelho (TalkBack no Android, VoiceOver no iPhone).";

  function suportado() {
    return "speechSynthesis" in window && typeof window.SpeechSynthesisUtterance === "function";
  }

  document.addEventListener("DOMContentLoaded", function () {
    var blocos = document.querySelectorAll("[data-leitura]");
    if (!blocos.length) return;
    if (!suportado()) { mostrarIncompativel(); return; }
    blocos.forEach(function (bloco) { if (!bloco.closest("template")) iniciarLeitura(bloco); });
  });

  function iniciarLeitura(raiz) {
    if (raiz.leituraControle) return raiz.leituraControle;
    if (!suportado()) {
      raiz.hidden = true;
      return { parar: function () {}, destruir: function () {} };
    }

    var sintese = window.speechSynthesis;
    var fonte = raiz.getAttribute("data-leitura-fonte") || "main p";
    var botao = raiz.querySelector("[data-leitura-alternar]");
    var botaoTexto = botao.querySelector("[data-texto]");
    var botaoIcone = botao.querySelector("use");
    var botaoParar = raiz.querySelector("[data-leitura-parar]");
    var seletorVelocidade = raiz.querySelector("[data-leitura-velocidade]");
    var status = raiz.querySelector("[data-leitura-status]");
    var infoVoz = raiz.querySelector("[data-leitura-voz]");

    var estado = "parado";   // parado | lendo | pausado
    var trechos = [];
    var indice = 0;
    var atual = null;        // fala em andamento (referência evita coleta de lixo no Chrome)
    var voz = null;
    var vozesComFalha = [];

    if (!raiz.hasAttribute("data-leitura-reserva")) raiz.hidden = false;
    atualizarInterface();
    carregarVozes();

    botao.addEventListener("click", function () {
      if (estado === "lendo") pausar("Leitura pausada.");
      else if (estado === "pausado") continuar();
      else iniciar();
    });
    botaoParar.addEventListener("click", function () { parar("Leitura interrompida."); });
    seletorVelocidade.addEventListener("change", function () {
      anunciar("Velocidade da voz: " + rotuloVelocidade() + ".");
      if (estado === "lendo") { cancelarFalaAtual(); falar(); } // reaplica na frase atual
    });

    // Não tocar ao mesmo tempo que o áudio gravado (MP3) nem que outro bloco de leitura
    function aoOutraReproducao(e) {
      if (!e.detail || e.detail.instancia === raiz || estado !== "lendo") return;
      pausar(e.detail.origem === "audio" ? "Leitura pausada para tocar o áudio gravado." : "Leitura pausada.");
    }
    // Sair da página interrompe a leitura; ocultar a aba (trocar de app, bloquear a tela) pausa.
    function aoSair() {
      if (estado !== "parado") { cancelarFalaAtual(); estado = "parado"; indice = 0; }
    }
    function aoMudarVisibilidade() {
      if (document.visibilityState === "hidden" && estado === "lendo") pausar("Leitura pausada.");
    }
    function aoVoltar(e) {
      if (e.persisted) { estado = "parado"; indice = 0; atualizarInterface(); }
    }
    document.addEventListener(EVENTO, aoOutraReproducao);
    window.addEventListener("pagehide", aoSair);
    document.addEventListener("visibilitychange", aoMudarVisibilidade);
    window.addEventListener("pageshow", aoVoltar);

    raiz.leituraControle = {
      // Interrompe só se este bloco estiver lendo (ex.: ao ocultar a resposta)
      parar: function () { if (estado !== "parado") parar("Leitura interrompida."); },
      destruir: function () {
        if (estado === "lendo") cancelarFalaAtual();
        estado = "parado";
        document.removeEventListener(EVENTO, aoOutraReproducao);
        window.removeEventListener("pagehide", aoSair);
        document.removeEventListener("visibilitychange", aoMudarVisibilidade);
        window.removeEventListener("pageshow", aoVoltar);
        raiz.leituraControle = null;
      }
    };

    /* ---------- Controle da leitura ---------- */

    function iniciar() {
      trechos = montarTrechos();
      if (!trechos.length) { anunciar("Não há texto para ler."); return; }
      indice = 0;
      continuar();
    }

    function continuar() {
      document.dispatchEvent(new CustomEvent(EVENTO, { detail: { origem: "leitura", instancia: raiz } }));
      anunciar("Lendo o texto em voz alta.");
      falar();
    }

    function falar() {
      if (indice >= trechos.length) { concluir(); return; }
      var fala = new window.SpeechSynthesisUtterance(trechos[indice]);
      fala.lang = voz ? voz.lang : "pt-BR";
      if (voz) fala.voice = voz;
      fala.rate = TAXA_BASE * velocidade();
      fala.pitch = 1;
      fala.onend = function () {
        if (fala !== atual) return; // evento de uma fala já cancelada
        indice++;
        falar();
      };
      fala.onerror = function (evento) {
        if (fala !== atual) return;
        tratarErro(evento && evento.error);
      };
      cancelarFalaAtual();
      if (sintese.paused) sintese.resume();
      atual = fala;
      estado = "lendo";
      atualizarInterface();
      sintese.speak(fala);
    }

    function pausar(mensagem) {
      cancelarFalaAtual();
      estado = "pausado";
      atualizarInterface();
      anunciar(mensagem);
    }

    function parar(mensagem) {
      cancelarFalaAtual();
      estado = "parado";
      indice = 0;
      atualizarInterface();
      anunciar(mensagem);
    }

    function concluir() {
      atual = null;
      estado = "parado";
      indice = 0;
      atualizarInterface();
      anunciar("Leitura concluída.");
    }

    function cancelarFalaAtual() {
      atual = null;
      if (sintese.speaking || sintese.pending) sintese.cancel();
    }

    function tratarErro(codigo) {
      if (codigo === "interrupted" || codigo === "canceled") {
        // Interrompida por fora (outra aba, outro aplicativo): guarda a posição.
        atual = null;
        estado = "pausado";
        atualizarInterface();
        anunciar("Leitura pausada.");
        return;
      }
      if (codigo === "not-allowed") {
        atual = null;
        estado = "pausado";
        atualizarInterface();
        anunciar("O navegador bloqueou a leitura. Toque em Continuar leitura.");
        return;
      }
      // Voz online sem internet ou voz indisponível: tenta uma vez com outra voz em português.
      if (voz && vozesComFalha.indexOf(voz.name) === -1) {
        vozesComFalha.push(voz.name);
        voz = escolherVoz(sintese.getVoices());
        mostrarVoz();
        atual = null;
        falar();
        return;
      }
      parar("Não foi possível ler o texto neste aparelho. O texto continua disponível na tela.");
    }

    /* ---------- Vozes ---------- */

    function carregarVozes() {
      var tentativas = 0;
      var aplicar = function () {
        var lista = sintese.getVoices();
        if (estado === "parado" || !voz) voz = escolherVoz(lista);
        mostrarVoz(lista.length > 0 || tentativas > 12);
        return lista.length > 0;
      };
      if (aplicar()) return;
      // Chrome avisa por evento; o Safari do iPhone às vezes não avisa: consulta algumas vezes.
      if (sintese.addEventListener) sintese.addEventListener("voiceschanged", aplicar);
      var intervalo = setInterval(function () {
        tentativas++;
        if (aplicar() || tentativas > 12) clearInterval(intervalo);
      }, 250);
    }

    function escolherVoz(lista) {
      var melhor = null;
      var melhorPontos = -1;
      (lista || []).forEach(function (v) {
        if (vozesComFalha.indexOf(v.name) !== -1) return;
        var p = pontuarVoz(v);
        if (p > melhorPontos) { melhor = v; melhorPontos = p; }
      });
      return melhorPontos > 0 ? melhor : null;
    }

    function pontuarVoz(v) {
      var idioma = String(v.lang || "").replace("_", "-").toLowerCase();
      var nome = String(v.name || "").toLowerCase();
      var p;
      if (idioma === "pt-br") p = 100;
      else if (idioma.indexOf("pt") === 0) p = 50;
      else return -1;
      // Vozes mais naturais costumam trazer essas palavras no nome
      if (/natural|neural|premium|enhanced|aprimorad|melhorad/.test(nome)) p += 20;
      if (/online|google/.test(nome)) p += 12;
      if (/luciana|francisca|thalita|maria|felipe|daniel|antonio/.test(nome)) p += 4;
      if (v.default) p += 1;
      return p;
    }

    function mostrarVoz(definitivo) {
      if (!infoVoz) return;
      // O nome técnico da voz não aparece na tela: fica só no atributo data-voz, para conferência.
      // A tela avisa apenas quando falta voz em português, porque isso muda o que a pessoa ouve.
      if (voz) {
        raiz.setAttribute("data-voz", voz.name);
        infoVoz.textContent = "";
      } else {
        raiz.removeAttribute("data-voz");
        infoVoz.textContent = definitivo ? "Este aparelho não tem voz em português instalada. A leitura usa a voz padrão do aparelho." : "";
      }
    }

    /* ---------- Texto ---------- */

    function montarTrechos() {
      var lista = [];
      document.querySelectorAll(fonte).forEach(function (el) {
        if (el.closest("[hidden]")) return;
        var texto = normalizar(el.textContent);
        if (texto) lista.push.apply(lista, dividir(texto));
      });
      return lista;
    }

    function normalizar(texto) {
      return String(texto || "")
        .replace(/\s+/g, " ")
        .trim()
        // Palavra toda em maiúsculas (ex.: "MITO") seria soletrada por algumas vozes
        .replace(/(^|[^\p{L}])(\p{Lu}{4,})(?=[^\p{L}]|$)/gu, function (_, antes, palavra) {
          return antes + palavra.charAt(0) + palavra.slice(1).toLowerCase();
        });
    }

    function dividir(texto) {
      var frases = texto.match(/[^.!?…]+[.!?…]*["'”)\]]*\s*/g) || [texto];
      var saida = [];
      frases.forEach(function (frase) {
        frase = frase.trim();
        if (!frase) return;
        if (frase.length <= TAMANHO_MAX_TRECHO) { saida.push(frase); return; }
        var bloco = "";
        frase.split(/,\s+/).forEach(function (parte, i, partes) {
          var pedaco = parte + (i < partes.length - 1 ? "," : "");
          if (bloco && (bloco + " " + pedaco).length > TAMANHO_MAX_TRECHO) { saida.push(bloco); bloco = pedaco; }
          else bloco = bloco ? bloco + " " + pedaco : pedaco;
        });
        if (bloco) saida.push(bloco);
      });
      return saida;
    }

    /* ---------- Interface ---------- */

    function velocidade() {
      return parseFloat(seletorVelocidade.value) || 1;
    }

    function rotuloVelocidade() {
      return String(velocidade()).replace(".", ",") + "x";
    }

    function atualizarInterface() {
      var rotulos = { parado: "Ouvir texto", lendo: "Pausar leitura", pausado: "Continuar leitura" };
      var icones = { parado: "falar", lendo: "pausar", pausado: "tocar" };
      botaoTexto.textContent = rotulos[estado];
      botaoIcone.setAttribute("href", "imagens/icones.svg#" + icones[estado]);
      botaoParar.disabled = estado === "parado";
      raiz.setAttribute("data-estado", estado);
    }

    function anunciar(mensagem) {
      status.textContent = mensagem;
    }

    return raiz.leituraControle;
  }

  window.CA = window.CA || {};
  window.CA.iniciarLeitura = iniciarLeitura;

  function mostrarIncompativel() {
    document.querySelectorAll("[data-leitura]").forEach(function (el) { el.hidden = true; });
    document.querySelectorAll("[data-leitura-incompativel]").forEach(function (el) {
      var texto = el.querySelector("[data-leitura-incompativel-texto]") || el;
      texto.textContent = MENSAGEM_INCOMPATIVEL;
      el.hidden = false;
    });
  }
})();
