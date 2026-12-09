/* Aplica o tamanho de texto salvo ANTES da página aparecer (evita "pulo" visual).
   Carregado sem defer no <head>, por isso é mínimo. */
(function () {
  try {
    var salvo = parseFloat(localStorage.getItem("ca-tamanho-texto"));
    if (salvo >= 100 && salvo <= 200) {
      document.documentElement.style.fontSize = salvo + "%";
    }
  } catch (e) { /* armazenamento indisponível: segue no tamanho padrão */ }
})();
