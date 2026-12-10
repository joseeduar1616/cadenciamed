# extrai as questões da Prova 1 do ENARE (acesso direto) e junta ao gabarito oficial
import re, subprocess, json, sys
D = sys.argv[1]  # pasta enare
PROVAS = {2020: ('p2020.pdf', 2, 29, 'g2020', 'Instituto AOCP', 'Edital nº 03/2020, gabarito pós-recursos'),
          2021: ('p2021.pdf', 2, 31, 'g2021', None, 'Edital nº 1/2021, gabarito definitivo')}
AREAS = ['Cirurgia Geral', 'Clínica Médica', 'Ginecologia e Obstetrícia', 'Obstetrícia e Ginecologia', 'Pediatria', 'Medicina Preventiva e Social', 'Medicina de Família e Comunidade', 'Medicina Preventiva', 'Saúde Coletiva']
def col(pdf, pg, x):
    return subprocess.run(['pdftotext', '-f', str(pg), '-l', str(pg), '-layout', '-x', str(x), '-y', '0', '-W', '298', '-H', '842', f'{D}/pdf/{pdf}', '-'], capture_output=True, text=True).stdout
def imagens(pdf):
    out = subprocess.run(['pdfimages', '-list', f'{D}/pdf/{pdf}'], capture_output=True, text=True).stdout
    pags = {}
    for l in out.splitlines()[2:]:
        c = l.split()
        if len(c) > 4 and c[0].isdigit() and int(c[3]) > 60 and int(c[4]) > 60: pags[int(c[0])] = pags.get(int(c[0]), 0) + 1
    return pags
def gabarito(nome):
    t = open(f'{D}/txt/{nome}.txt', encoding='utf-8').read()
    i = t.find('ACESSO DIRETO'); j = t.find('PROVA 2', i)
    bloco = t[i:j].splitlines()
    g = {}
    for a, b in zip(bloco, bloco[1:]):
        ns = a.split(); ls = b.split()
        if ns and all(x.isdigit() for x in ns) and len(ns) == len(ls) and all(re.fullmatch('[A-EX]', x) for x in ls):
            for n, l in zip(ns, ls): g[int(n)] = l
    return g
saida = []
for ano, (pdf, p0, p1, gnome, banca, origem) in PROVAS.items():
    gab = gabarito(gnome); imgs = imagens(pdf)
    linhas = []; area = None
    for pg in range(p0, p1 + 1):
        for x in (0, 298):
            for l in col(pdf, pg, x).splitlines():
                s = l.strip()
                if not s or s.startswith('Exame Nacional de Residência') or s in ('INSTITUTO AOCP', 'PRM - ACESSO DIRETO') or re.fullmatch(r'\d+\s*/\s*\d+|Página \d+.*', s): continue
                if s in AREAS: linhas.append(('AREA', s, pg)); continue
                linhas.append(('L', s, pg))
    qs = []; atual = None; esperado = 1
    for tipo, s, pg in linhas:
        if tipo == 'AREA': area = s; continue
        if s == str(esperado):
            atual = {'n': esperado, 'area': area, 'pags': {pg}, 'linhas': []}; qs.append(atual); esperado += 1; continue
        if atual: atual['linhas'].append(s); atual['pags'].add(pg)
    for q in qs:
        txt = ' '.join(q['linhas'])
        txt = re.sub(r'\s+', ' ', txt).strip()
        partes = re.split(r'\(([A-E])\)\s', txt)
        enun = partes[0].strip(); alts = {}
        for k in range(1, len(partes) - 1, 2): alts[partes[k]] = partes[k + 1].strip()
        ok = list(alts) == list('ABCDE')
        g = gab.get(q['n'])
        fig = bool(re.search(r'figura|imagem|fotografia|foto |gráfico|a seguir|abaixo|tabela|quadro|ilustra', enun, re.I)) or any(imgs.get(p) for p in q['pags'])
        saida.append({'ano': ano, 'n': q['n'], 'area': q['area'], 'enunciado': enun, 'alts': [alts.get(c, '') for c in 'ABCDE'], 'gab': g, 'formato_ok': ok, 'figura': fig, 'origem': origem})
    print(ano, 'questões', len(qs), 'gabarito', len(gab), 'anuladas', sum(1 for v in gab.values() if v == 'X'))
json.dump(saida, open(f'{D}/questoes.json', 'w'), ensure_ascii=False, indent=1)
import collections
print(collections.Counter((q['ano'], q['area']) for q in saida))
print('formato ruim', [(q['ano'], q['n']) for q in saida if not q['formato_ok']])
print('com figura/tabela', sum(q['figura'] for q in saida))
