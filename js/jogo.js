/* =========================================================
   Página da atividade (template único para as três atividades).
   URL: jogo.html?id=<id-da-atividade>   ex.: jogo.html?id=memoria
   ========================================================= */
(function () {
  "use strict";

  document.addEventListener("DOMContentLoaded", function () {
    var CA = window.CA;
    var carregando = document.getElementById("carregando");
    var artigo = document.getElementById("atividade");

    var parametro = new URLSearchParams(window.location.search).get("id");
    var id = parametro ? parametro.trim().toLowerCase() : "";

    CA.carregarDados()
      .then(function (dados) {
        CA.aplicarNomeProjeto(dados.projeto);
        var jogo = CA.idValido(id) && dados.jogos.find(function (j) { return j.id === id; });
        if (!jogo) {
          return falhar("Atividade não encontrada",
            "Este endereço não corresponde a nenhuma atividade. Escolha uma atividade na página inicial.");
        }
        mostrar(jogo, dados.cartas.filter(function (c) { return c.jogo === jogo.id; }));
      })
      .catch(function (erro) {
        console.error("[Ciências em Ação] Falha ao carregar os dados:", erro);
        falhar("Não foi possível abrir a atividade",
          "Houve um problema ao carregar o conteúdo. Verifique a internet e tente recarregar a página.");
      });

    function falhar(titulo, mensagem) {
      carregando.hidden = true;
      artigo.hidden = true;
      var area = document.getElementById("erro");
      area.hidden = false;
      CA.mostrarErro(area, titulo, mensagem);
    }

    function mostrar(jogo, cartas) {
      document.getElementById("conteudo").setAttribute("data-jogo", jogo.id);

      // Ícone grande da atividade no cabeçalho (a palavra "Atividade" já está no HTML)
      document.getElementById("jogo-etiqueta").appendChild(CA.icone(jogo.icone || "gota"));
      document.getElementById("jogo-contagem").textContent = CA.textoContagem(cartas.length);
      document.getElementById("jogo-titulo").textContent = jogo.nome;
      document.getElementById("jogo-objetivo").textContent = jogo.objetivo || "";

      var passos = document.getElementById("jogo-passos");
      (jogo.comoJogar || []).forEach(function (passo) {
        var li = document.createElement("li");
        li.textContent = passo;
        passos.appendChild(li);
      });

      var lista = document.getElementById("jogo-cartas");
      cartas.forEach(function (carta) {
        var li = document.createElement("li");
        li.appendChild(CA.linkCarta(carta));
        lista.appendChild(li);
      });

      var nome = CA.nomeProjeto();
      document.title = jogo.nome + (nome ? " · " + nome : "");

      carregando.hidden = true;
      artigo.hidden = false;

      CA.iniciarPlayer({
        caminho: jogo.audioInstrucoes,
        rotulo: "Ouvir as instruções",
        textos: {
          semCaminho: "Esta atividade ainda não tem instruções gravadas em áudio. O texto está acima.",
          naoExiste: "O áudio das instruções ainda não está disponível. O texto está acima.",
          erro: "Não foi possível carregar o áudio das instruções. O texto está acima.",
          naoSuportado: "Este áudio não pode ser tocado neste aparelho. O texto está acima."
        }
      });
    }
  });
})();
