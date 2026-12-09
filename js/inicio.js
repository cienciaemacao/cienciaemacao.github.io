/* =========================================================
   Página inicial: monta as três atividades a partir do JSON e o reprodutor da
   apresentação gravada (projeto.audioApresentacao).
   ========================================================= */
(function () {
  "use strict";

  document.addEventListener("DOMContentLoaded", function () {
    var CA = window.CA;
    var lista = document.getElementById("lista-jogos");
    var carregando = document.getElementById("jogos-carregando");

    CA.carregarDados()
      .then(function (dados) {
        CA.aplicarNomeProjeto(dados.projeto);
        document.title = CA.nomeProjeto();

        dados.jogos.forEach(function (jogo) {
          var total = dados.cartas.filter(function (c) { return c.jogo === jogo.id; }).length;
          lista.appendChild(montarJogo(jogo, total));
        });
        carregando.hidden = true;
        lista.hidden = false;
        ouvirApresentacao(dados.projeto.audioApresentacao);
      })
      .catch(function (erro) {
        console.error("[Ciências em Ação] Falha ao carregar os dados:", erro);
        carregando.className = "aviso aviso--erro";
        carregando.textContent = "Não foi possível carregar as atividades. Verifique a internet e tente recarregar a página.";
      });

    // Apresentação gravada; sem o MP3, o aviso e a voz do aparelho (reserva) aparecem no lugar
    function ouvirApresentacao(caminho) {
      CA.iniciarPlayer({
        caminho: caminho,
        rotulo: "Ouvir a apresentação",
        textos: {
          semCaminho: "A apresentação ainda não tem narração em áudio. O texto está acima.",
          naoExiste: "O áudio da apresentação ainda não está disponível. O texto está acima.",
          erro: "Não foi possível carregar o áudio da apresentação. Verifique a internet e tente de novo mais tarde. O texto está acima.",
          naoSuportado: "Este áudio não pode ser tocado neste aparelho. O texto está acima."
        }
      });
    }

    function montarJogo(jogo, total) {
      var item = document.createElement("li");
      item.className = "jogo";
      item.setAttribute("data-jogo", jogo.id);

      var cabeca = document.createElement("div");
      cabeca.className = "jogo__cabeca";
      var caixaIcone = document.createElement("span");
      caixaIcone.className = "jogo__icone";
      caixaIcone.appendChild(CA.icone(jogo.icone || "gota"));
      var titulo = document.createElement("h3");
      titulo.id = "jogo-" + jogo.id;
      titulo.textContent = jogo.nome;
      // Título e número de cartas juntos, ao lado do ícone
      var textos = document.createElement("div");
      textos.appendChild(titulo);
      var contagem = document.createElement("p");
      contagem.className = "jogo__subtitulo";
      contagem.textContent = CA.textoContagem(total);
      textos.appendChild(contagem);
      cabeca.appendChild(caixaIcone);
      cabeca.appendChild(textos);
      item.appendChild(cabeca);

      if (jogo.objetivo) {
        var objetivo = document.createElement("p");
        objetivo.className = "jogo__descricao";
        objetivo.textContent = jogo.objetivo;
        item.appendChild(objetivo);
      }

      var link = document.createElement("a");
      link.className = "botao jogo__abrir";
      link.href = "jogo.html?id=" + encodeURIComponent(jogo.id);
      var rotulo = document.createElement("span");
      // Texto visível curto; o nome da atividade completa o nome acessível ("Abrir a atividade Jogo da Memória")
      rotulo.appendChild(document.createTextNode("Abrir a atividade"));
      var nomeOculto = document.createElement("span");
      nomeOculto.className = "visualmente-oculto";
      nomeOculto.textContent = " " + jogo.nome;
      rotulo.appendChild(nomeOculto);
      link.appendChild(rotulo);
      link.appendChild(CA.icone("seta-avancar"));
      item.appendChild(link);
      return item;
    }
  });
})();
