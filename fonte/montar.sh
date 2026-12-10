#!/usr/bin/env bash
# Monta o site do zero e roda o teste no navegador.
#
#   ./montar.sh              → compila, testa e monta a pasta publicar/
#   ./montar.sh --sem-teste  → só compila
#
# A ordem da concatenação importa: parte8.jsx tem o componente raiz e vai
# por último, e parte13.jsx (leitor de Anki) precisa vir antes de parte12.jsx
# (flashcards) e de parte17.jsx (anotações, que também guarda imagem no
# mesmo IndexedDB). parte14.jsx (salas de amigos) vai logo antes do
# parte8.jsx, que é quem monta a aba e chama o usePerfilPublico. parte15.jsx
# (Notion) e parte16.jsx (Mentor) também vêm antes dele, pelo mesmo motivo.
set -euo pipefail
cd "$(dirname "$0")"

VERSAO="${VERSAO:-$(date +'%d/%m %H:%M')}"
# O montar.py também carimba a versão numa meta do HTML, e lê daqui.
export VERSAO

echo "── ícones ──────────────────────────────────────────"
python3 gerar_icones.py
python3 gerar_cartao.py
python3 gerar_legais.py

echo "── juntando os pedaços ─────────────────────────────"
cat base.jsx parte2.jsx parte3.jsx parte10.jsx parte11.jsx parte13.jsx \
    parte12.jsx parte17.jsx parte4.jsx parte5.jsx parte6.jsx parte7.jsx parte9.jsx \
    parte14.jsx parte15.jsx parte16.jsx parte18.jsx parte19.jsx parte25.jsx parte20.jsx parte21.jsx parte22.jsx parte23.jsx parte24.jsx parte27.jsx parte28.jsx parte29.jsx parte30.jsx parte31.jsx parte32.jsx parte33.jsx parte34.jsx parte38.jsx parte35.jsx parte36.jsx parte37.jsx parte39.jsx parte40.jsx parte41.jsx parte42.jsx parte43.jsx parte44.jsx parte26.jsx parte8.jsx > app.jsx

echo "── compilando ──────────────────────────────────────"
npx esbuild main.jsx --bundle --minify --format=iife --loader:.jsx=jsx \
  --define:process.env.NODE_ENV='"production"' \
  --define:__PRESET__=false --define:"__VERSAO__=\"$VERSAO\"" \
  --outfile=b-limpa.js

echo "── css e html ──────────────────────────────────────"
python3 gerar_css.py
python3 montar.py
# aulas novas do Pronto-socorro: confere e grava ativo/casos-novos.json
python3 casos-novos/montar.py

if [ "${1:-}" != "--sem-teste" ]; then
  python3 extrair_leitor.py
  python3 extrair_recorte.py
  python3 extrair_curriculo.py
  python3 extrair_cores.py
  python3 extrair_pastas.py
  python3 extrair_agenda.py
  python3 extrair_nuvem.py
  python3 extrair_lotes.py
  python3 extrair_revisao.py
  python3 extrair_semana.py
  python3 extrair_ficha.py
  python3 extrair_memoria.py
  python3 extrair_cronograma.py
  python3 extrair_aula.py
  python3 extrair_treino.py
  python3 extrair_plano_mes.py
  python3 extrair_anexo.py
  python3 extrair_jogo.py
  python3 extrair_voz.py
  python3 extrair_voz_ao_vivo.py
  python3 extrair_plano.py
  python3 extrair_planner.py
  python3 extrair_painel.py
  echo "── teste no navegador ──────────────────────────────"
  python3 montar_teste.py > /dev/null
  node testar.mjs
  echo "── conferindo o arquivo de produção ────────────────"
  node testar.mjs index.html
  node testar-contraste.mjs
  node testar-atualizacao.mjs index.html
  node testar-convite-tela.mjs index.html
  node testar-teste-gratis.mjs index.html
  node testar-financas-tela.mjs index.html
  node testar-visual-easy.mjs teste.html
  node testar-visual-migracao.mjs teste.html
  node testar-estudo.mjs
  node testar-estudo-tela.mjs teste.html
  node testar-estudo-foco.mjs teste.html
  node testar-jogo-tela.mjs teste.html
  node testar-pptx.mjs teste.html
  node testar-anki-historico.mjs teste.html
  node testar-motivacao.mjs
  node testar-motivacao-tela.mjs teste.html
  node testar-faculdade-tela.mjs teste.html
  node testar-assistente-datas.mjs teste.html
  node testar-app.mjs
  node testar-celular-cartoes.mjs teste.html
  node testar-plano-mes-tela.mjs teste.html
  node testar-perfil.mjs
  node testar-mentoria-tela.mjs
  node testar-chamada-voz.mjs
  node testar-assistente-voz-tela.mjs
  node testar-conversas-tela.mjs teste.html
  node testar-revisao-tela.mjs teste.html
  node testar-pedidos-tela.mjs teste.html
  node testar-ei-cadencia-tela.mjs
  node testar-ativo-tela.mjs
  node testar-3d-tela.mjs
  node testar-provas-enare-tela.mjs
  node testar-ranking-tela.mjs
  node testar-pronto-socorro.mjs
  node testar-planner-tela.mjs
  node testar-banco-tela.mjs index.html
  node testar-meu-plano-tela.mjs teste.html
  node testar-sincronia-tela.mjs teste.html
  node testar-pendentes-tela.mjs
  node testar-bloco-iniciar.mjs
  node testar-caderno-erros.mjs
  node testar-folha-tela.mjs
  node testar-importar-figuras.mjs
  node testar-relogio-virar.mjs
  node testar-nuvem.mjs
  node testar-voz.mjs
  node testar-voz-ao-vivo.mjs
  node testar-banco.mjs
  node testar-meu-plano.mjs
  node testar-planner.mjs
  node testar-painel.mjs
  node testar-lotes.mjs
  node testar-revisao.mjs
  node testar-semana.mjs
  node testar-push.mjs
  node testar-limites.mjs
  node testar-conversas.mjs
  node testar-aula-ia.mjs
  node testar-ficha.mjs
  node testar-memoria.mjs
  node testar-cronograma-partes.mjs
  node testar-aula.mjs
  node testar-lembretes.mjs
  echo "── funções do servidor ─────────────────────────────"
  node testar-assistente.mjs
  node testar-flashcards-ia.mjs
  node testar-cronograma-ia.mjs
  node testar-treino-ia.mjs
  node testar-refeicao-ia.mjs
  node testar-plano-ia.mjs
  node testar-questoes-ia.mjs
  node testar-provas-ia.mjs
  node testar-mentoria.mjs
  node testar-pendentes.mjs
  node testar-folha.mjs
  node testar-financas.mjs
  node testar-dominios.mjs
  node testar-duplas.mjs
  node testar-colegas.mjs
  node testar-anexo.mjs
  node testar-recursos.mjs
  node testar-definidos.mjs
  node testar-ler-foto.mjs
  node testar-buscar-imagem.mjs
  node testar-google.mjs
  node testar-curriculo.mjs
  node testar-cores.mjs
  node testar-pastas.mjs
  node testar-agenda.mjs
  node testar-janela-google.mjs
  node testar-treino.mjs
  node testar-plano-mes.mjs
  node testar-jogo.mjs
  node testar-recorte-pdf.mjs
  node testar-cupom.mjs
  node testar-acessos.mjs
  node testar-compra.mjs
  node testar-salas.mjs
  node testar-notion.mjs
  node testar-plano.mjs
  node testar-mentor.mjs
  node testar-baralhos.mjs
  node testar-provas.mjs
  node testar-worker.mjs
  node testar-api.mjs
fi

echo "── pasta para publicar ─────────────────────────────"
python3 publicar.py
