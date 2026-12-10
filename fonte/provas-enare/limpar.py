import json, re, sys
D = sys.argv[1]; dest = sys.argv[2]
qs = json.load(open(f'{D}/questoes.json'))
AREA = {'Cirurgia Geral': 'CIR', 'Clínica Médica': 'CM', 'Ginecologia e Obstetrícia': 'GO', 'Pediatria': 'PED', 'Medicina Preventiva e Social': 'PREV'}
FORA = {(2020, 21): 'eletrocardiograma em imagem', (2021, 22): 'traçado de ritmo em imagem', (2021, 61): 'partograma em imagem', (2021, 70): 'mamografia em imagem', (2021, 95): 'tabela de resultados'}
FONTE = {2020: 'ENARE 2020/2021 (Ebserh, Instituto AOCP), acesso direto, prova tipo 1, questão {n}. Gabarito oficial pós-recursos.',
         2021: 'ENARE 2021/2022 (Ebserh, Instituto AOCP), acesso direto, prova tipo 1, questão {n}. Gabarito oficial definitivo.'}
def limpa(s):
    s = re.split(r'\s*Tipo 0\d\s*[–-]\s*Página \d+', s)[0]  # rodapé e o que vier depois dele
    s = re.sub(r'\s+', ' ', s).strip()
    s = re.sub(r'(\w)- (\w)', r'\1-\2', s)
    return s
def quebra(e):
    e = re.sub(r'\s*\( \)\s*', '\n( ) ', e)
    e = re.sub(r'\s+(I{1,3}|IV|V|VI{1,3})\.\s', lambda m: '\n' + m.group(1) + '. ', e)
    e = re.sub(r'\s+(Classificação:|Indicador:|Coluna [12]:?)', r'\n\1', e)
    return e
saida = []; anul = 0; fora = []
hif = []
for q in qs:
    if q['gab'] == 'X': anul += 1; continue
    if (q['ano'], q['n']) in FORA: fora.append((q['ano'], q['n'], FORA[(q['ano'], q['n'])])); continue
    e = quebra(limpa(q['enunciado'])); alts = [limpa(a) for a in q['alts']]
    for t in [e] + alts:
        for m in re.finditer(r'\w+- \w+', t): hif.append((q['ano'], q['n'], m.group(0)))
    saida.append({'id': f"e{str(q['ano'])[2:]}-{q['n']:03d}", 'ano': q['ano'], 'n': q['n'], 'area': AREA[q['area']], 'e': e, 'o': alts, 'c': 'ABCDE'.index(q['gab']), 'f': FONTE[q['ano']].format(n=q['n'])})
json.dump(saida, open(dest, 'w', encoding='utf-8'), ensure_ascii=False, separators=(',', ':'))
print('publicáveis', len(saida), 'anuladas fora', anul, 'figura/tabela fora', fora)
print('possíveis hifens partidos', hif)
import collections; print(collections.Counter((q['ano'], q['area']) for q in saida))
