# Questões de prova do ENARE

Gera `fonte/ativo/provas.json`, as questões que aparecem em "Questões de
prova" no Pronto-socorro.

De onde vêm: página oficial das edições anteriores do ENARE, em
https://www.gov.br/hubrasil/pt-br/ensino-e-pesquisa/exame-nacional-de-residencia-enare/edicoes-anteriores
(aba Provas, Área Médica). Usamos a prova de acesso direto, tipo 1, e o
gabarito final de cada edição:

- 2020/2021: `prm-acesso-direto-m209-divulgacao.pdf` (páginas 2 a 29) e
  `gabarito-pos-recursos-acesso-e-outros.pdf` (pós-recursos).
- 2021/2022: `prm-acesso-direto-t102-divulgar.pdf` (páginas 2 a 31) e
  `enare-pre-requisitos-gabarito-definitivo.pdf` (definitivo).

As edições 2022/2023 e 2023/2024 ficaram de fora porque o site só traz o
gabarito preliminar. A 2025/2026 fica no site da FGV.

Para refazer: baixar os PDFs para `<pasta>/pdf/` com os nomes `p2020.pdf`,
`g2020.pdf`, `p2021.pdf` e `g2021.pdf`, gerar o texto dos gabaritos com
`pdftotext -layout pdf/gNNNN.pdf txt/gNNNN.txt` e rodar:

    python3 extrair.py <pasta>
    python3 limpar.py <pasta> ../ativo/provas.json

`extrair.py` lê cada coluna da página separadamente (para não misturar
questões), separa enunciado e alternativas A a E e junta o gabarito da
prova 1. `limpar.py` tira rodapés, junta hifens de palavras compostas,
quebra as listas de afirmativas, descarta as anuladas e as que dependem de
imagem ou tabela e grava o arquivo final. O texto das questões não é
reescrito.

Formato de cada questão: `{id, ano, n, area, e (enunciado), o (5
alternativas), c (índice da certa pelo gabarito oficial), f (fonte)}`.
