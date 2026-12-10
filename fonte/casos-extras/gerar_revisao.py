"""Gera as listas de revisão médica dos casos do Pronto-socorro.

    python3 gerar_revisao.py

Grava fonte/casos-extras/revisao.md (os 210 casos extras) e
fonte/casos-novos/revisao.md (as 200 aulas novas), com o caso, o diagnóstico
e a conduta que o jogo dá como certos e a lição do fim. Roda depois de mexer
em qualquer lote.
"""
import glob
import json
import os

AQUI = os.path.dirname(os.path.abspath(__file__))
FONTE = os.path.dirname(AQUI)
NOMES = {'CM': 'Clínica Médica', 'CIR': 'Cirurgia', 'GO': 'Ginecologia e Obstetrícia', 'PED': 'Pediatria', 'PREV': 'Medicina Preventiva'}


def lotes(pasta):
    itens = []
    for f in sorted(glob.glob(os.path.join(FONTE, pasta, 'lote-*.json'))):
        itens += json.load(open(f, encoding='utf-8'))
    return itens


def bloco(a, titulo):
    s = a['sim']
    p = s['p']
    dx = s['dx'][1][s['dx'][2]]
    cd = s['cd'][1][s['cd'][2]]
    return '\n'.join([
        f"### {a['id']} · {titulo}",
        f"*{a['esp']}*",
        '',
        f"- **Caso:** {p['n']}, {p['i']}. {s['fala']}",
        f"- **{s['dx'][0]}** {dx}",
        f"- **{s['cd'][0]}** {cd}",
        f"- **Lição:** {s['licao']}",
        '',
    ])


def gravar(caminho, cabecalho, itens, titulo):
    partes = [cabecalho, '']
    for area, nome in NOMES.items():
        grupo = [a for a in itens if a['area'] == area]
        if not grupo:
            continue
        partes.append(f'## {nome} ({len(grupo)})\n')
        partes += [bloco(a, titulo(a)) for a in grupo]
    open(caminho, 'w', encoding='utf-8').write('\n'.join(partes))
    print('gravado', os.path.relpath(caminho, FONTE), len(itens))


extras = lotes('casos-extras')
novas = lotes('casos-novos')
temas = {a['id']: a['t'] for a in novas}
gravar(os.path.join(AQUI, 'revisao.md'),
       '# Revisão dos 210 casos extras do Pronto-socorro\n\n'
       'Casos só de atendimento, no nível das provas de residência. Cada um aponta para a aula de origem '
       '(`de`), que tem a teoria. Para cada caso: a fala de chegada, o diagnóstico e a conduta que o jogo dá '
       'como certos e a lição do fim. Marque o que precisar mudar.',
       extras, lambda a: f"{a['t']} (aula {a['de']})")
gravar(os.path.join(FONTE, 'casos-novos', 'revisao.md'),
       '# Revisão das 200 aulas novas do Pronto-socorro\n\n'
       'Para cada aula: o caso, o diagnóstico e a conduta que o jogo dá como certos, e a lição do fim. '
       'Os cartões, o quiz e os jogos estão nos arquivos `lote-NN.json`. Marque o que precisar mudar.',
       novas, lambda a: a['t'])
