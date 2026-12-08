"""Junta os lotes de aulas novas do Pronto-socorro em fonte/ativo/casos-novos.json.

    python3 montar.py            confere tudo e grava o arquivo
    python3 montar.py --conferir só confere, sem gravar

Cada lote (lote-*.json) é uma lista de aulas no mesmo formato de fonte/ativo/data.json.
O data.json original não é tocado: o jogo carrega os dois arquivos e junta.
O script para com erro se alguma aula fugir do formato que o jogo espera, se o id não
estiver no temário ou se repetir um id que já existe."""
import json, glob, os, re, sys, collections

AQUI = os.path.dirname(os.path.abspath(__file__))
ATIVO = os.path.join(AQUI, '..', 'ativo')
ORIGINAL = json.load(open(os.path.join(ATIVO, 'data.json'), encoding='utf-8'))
TEMARIO = {}
for linha in open(os.path.join(AQUI, 'temario.txt'), encoding='utf-8'):
    if not linha.strip() or linha.startswith('#'): continue
    i, area, esp, sem, t, caso = [x.strip() for x in linha.split('|')]
    TEMARIO[i] = dict(area=area, esp=esp, sem=int(sem), t=t, caso=caso)

AREAS = {'CM', 'CIR', 'GO', 'PED', 'PREV'}
TIPOS = {'adu', 'ido', 'cri', 'ado', 'lac', 'rn', 'ges', 'pro'}
ASPECTOS = {'dor', 'normal', 'ansioso', 'febril', 'dispneico', 'emagrecido', 'palido', 'rash', 'icterico', 'sonolento', 'edemaciado', 'triste'}
REGS = {'geral', 'cabeca', 'torax', 'abdome', 'pelve', 'membros', 'neuro'}
SV = {'fc', 'pa', 'fr', 'sat', 't'}
CHAVES = ['id', 'area', 'esp', 'sem', 't', 'mp', 'ideia', 'cards', 'quiz', 'bonus', 'jogos', 'sim']

erros, avisos = [], []
def erro(a, msg): erros.append(f'{a}: {msg}')
def aviso(a, msg): avisos.append(f'{a}: {msg}')
def texto(x): return isinstance(x, str) and x.strip() == x and len(x) > 0
def questao(a, onde, q, n=4):
    if not (isinstance(q, list) and len(q) == 4 and texto(q[0]) and isinstance(q[1], list) and len(q[1]) == n
            and all(texto(o) for o in q[1]) and isinstance(q[2], int) and 0 <= q[2] < n and texto(q[3])):
        erro(a, f'{onde} fora do formato [pergunta, {n} opções, índice certo, explicação]')
    elif len(set(q[1])) != n: erro(a, f'{onde} tem opções repetidas')

def conferir(a):
    i = a.get('id', '?')
    if list(a.keys()) != CHAVES: erro(i, f'chaves {list(a.keys())}')
    tm = TEMARIO.get(i)
    if not tm: erro(i, 'id fora do temário'); return
    for k in ('area', 'esp', 'sem', 't'):
        if a.get(k) != tm[k]: erro(i, f'{k} difere do temário: {a.get(k)!r} x {tm[k]!r}')
    if a.get('mp') != [0, 'Não iniciada', 'Não classificada']: erro(i, 'mp deve ser [0, "Não iniciada", "Não classificada"]')
    if not texto(a.get('ideia')): erro(i, 'ideia vazia')
    c = a.get('cards')
    if not (isinstance(c, list) and len(c) == 6 and all(isinstance(x, list) and len(x) == 2 and texto(x[0]) and texto(x[1]) for x in c)):
        erro(i, 'cards: precisa de 6 pares [pergunta, resposta]')
    q = a.get('quiz')
    if not (isinstance(q, list) and len(q) == 3): erro(i, 'quiz: precisa de 3 questões')
    else:
        for k, x in enumerate(q): questao(i, f'quiz {k + 1}', x)
    b = a.get('bonus')
    if not (isinstance(b, list) and all(isinstance(x, list) and len(x) == 2 and texto(x[0]) and texto(x[1]) for x in b)): erro(i, 'bonus fora do formato')
    js = a.get('jogos')
    if not (isinstance(js, list) and 1 <= len(js) <= 2): erro(i, 'jogos: 1 ou 2')
    else:
        for j in js:
            tp = j.get('tipo')
            chaves = {'grupos': {'tipo', 'nome', 'q', 'z', 'i'}, 'pares': {'tipo', 'nome', 'q', 'p'}, 'ordem': {'tipo', 'nome', 'q', 'i'}, 'caso': {'tipo', 'nome', 'q', 'e'}}
            if tp in chaves and set(j) - chaves[tp]: erro(i, f'jogo {tp} com chaves desconhecidas {set(j) - chaves[tp]}')
            if not texto(j.get('nome')) or not texto(j.get('q')): erro(i, f'jogo {tp} sem nome ou enunciado')
            if tp == 'grupos':
                z = j.get('z', [])
                if not (2 <= len(z) <= 4 and all(texto(x) for x in z)): erro(i, 'grupos: 2 a 4 zonas')
                it = j.get('i', [])
                if not (6 <= len(it) <= 10 and all(len(x) == 3 and texto(x[0]) and isinstance(x[1], int) and 0 <= x[1] < len(z) and texto(x[2]) for x in it)): erro(i, 'grupos: 6 a 10 itens [texto, zona, explicação]')
                elif set(x[1] for x in it) != set(range(len(z))): erro(i, 'grupos: alguma zona ficou sem item')
            elif tp == 'pares':
                p = j.get('p', [])
                if not (5 <= len(p) <= 8 and all(len(x) == 3 and all(texto(y) for y in x) for x in p)): erro(i, 'pares: 5 a 8 [a, b, explicação]')
            elif tp == 'ordem':
                it = j.get('i', [])
                if not (4 <= len(it) <= 8 and all(len(x) == 2 and all(texto(y) for y in x) for x in it)): erro(i, 'ordem: 4 a 8 [passo, explicação]')
            elif tp == 'caso':
                e = j.get('e', [])
                if not (3 <= len(e) <= 6): erro(i, 'caso: 3 a 6 etapas')
                for k, x in enumerate(e): questao(i, f'caso etapa {k + 1}', x)
            else: erro(i, f'tipo de jogo desconhecido {tp}')
    s = a.get('sim', {})
    p = s.get('p', {})
    if set(p) != {'n', 'i', 's', 't', 'a'} or p.get('s') not in ('m', 'f') or p.get('t') not in TIPOS or p.get('a') not in ASPECTOS or not texto(p.get('n')) or not texto(p.get('i')):
        erro(i, f'sim.p fora do formato: {p}')
    for k in ('local', 'fala', 'fim', 'licao'):
        if not texto(s.get(k)): erro(i, f'sim.{k} vazio')
    h = s.get('h', [])
    if not (len(h) == 5 and all(len(x) == 3 and texto(x[0]) and texto(x[1]) and x[2] in (0, 1) for x in h) and sum(x[2] for x in h) == 3):
        erro(i, 'sim.h: 5 perguntas [pergunta, resposta, 0/1], com exatamente 3 marcadas com 1')
    if 'ex' in s:
        ex = s['ex']
        if not (set(ex) <= REGS and 3 <= len(ex) <= 5 and all(len(v) == 2 and texto(v[0]) and v[1] in (0, 1) for v in ex.values())):
            erro(i, 'sim.ex: 3 a 5 regiões válidas [achado, 0/1]')
        elif sum(v[1] for v in ex.values()) not in (2, 3): erro(i, 'sim.ex: 2 ou 3 regiões relevantes')
    elif p.get('t') != 'pro': erro(i, 'sim sem exame físico só para casos de gestão (tipo pro)')
    if 'sv' in s:
        if not set(s['sv']) <= SV: erro(i, 'sim.sv com chave inválida')
        if not set(s.get('al', [])) <= set(s['sv']): erro(i, 'sim.al cita sinal vital que não está em sv')
    elif s.get('al'): erro(i, 'sim.al sem sv')
    if 'quem' in s and not texto(s['quem']): erro(i, 'sim.quem vazio')
    if 'rot' in s and set(s['rot']) - {'h', 't'}: erro(i, 'sim.rot só aceita h e t')
    t = s.get('t', [])
    if not (4 <= len(t) <= 5 and all(len(x) == 3 and texto(x[0]) and texto(x[1]) and x[2] in (0, 1) for x in t) and 1 <= sum(x[2] for x in t) <= 3):
        erro(i, 'sim.t: 4 ou 5 exames [nome, resultado, 0/1], com 1 a 3 indicados')
    questao(i, 'sim.dx', s.get('dx')); questao(i, 'sim.cd', s.get('cd'))
    extra = set(s) - {'p', 'local', 'fala', 'sv', 'al', 'h', 'ex', 't', 'dx', 'cd', 'fim', 'licao', 'quem', 'rot'}
    if extra: erro(i, f'sim com chaves desconhecidas {extra}')
    # estilo: sem travessão, sem ponto e vírgula, sem espaço duplo
    bruto = json.dumps(a, ensure_ascii=False)
    if '—' in bruto or '–' in bruto: erro(i, 'tem travessão')
    if ';' in bruto.replace(a['t'], ''): aviso(i, 'tem ponto e vírgula')
    if '  ' in bruto: aviso(i, 'espaço duplo')

aulas = []
for f in sorted(glob.glob(os.path.join(AQUI, 'lote-*.json'))):
    try: lote = json.load(open(f, encoding='utf-8'))
    except json.JSONDecodeError as e: print('JSON inválido em', os.path.basename(f), e); sys.exit(1)
    for a in lote: a['_lote'] = os.path.basename(f)
    aulas += lote
vistos = {a['id'] for a in ORIGINAL}
for a in aulas:
    lote = a.pop('_lote')
    if a.get('id') in vistos: erro(a.get('id'), f'id repetido ({lote})')
    vistos.add(a.get('id'))
    conferir(a)

for x in avisos: print('aviso', x)
if erros:
    for x in erros: print('ERRO', x)
    print(len(erros), 'erros'); sys.exit(1)
ordem = list(TEMARIO)
aulas.sort(key=lambda a: ordem.index(a['id']))
falta = [i for i in TEMARIO if i not in {a['id'] for a in aulas}]
c = collections.Counter(a['area'] for a in aulas)
print(f'{len(aulas)} aulas novas conferidas ({dict(c)}). Faltam {len(falta)} do temário.')
# Equilibra a posição da resposta certa: gira as opções de cada questão para um lugar fixo,
# sorteado pelo id e pela questão (o mesmo a cada montagem). O texto não muda. Opções que
# são só números ficam na ordem em que foram escritas.
import hashlib
def girar(q, chave):
    ops = q[1]
    if all(re.fullmatch(r'[\d.,%\s<>a-z/-]*\d[\d.,%\s<>a-z/-]*', o) for o in ops): return
    alvo = int(hashlib.md5(chave.encode()).hexdigest(), 16) % len(ops)
    k = (q[2] - alvo) % len(ops)
    q[1] = ops[k:] + ops[:k]; q[2] = alvo
for a in aulas:
    for n, q in enumerate(a['quiz']): girar(q, f"{a['id']}:quiz{n}")
    girar(a['sim']['dx'], a['id'] + ':dx'); girar(a['sim']['cd'], a['id'] + ':cd')
    for j in a['jogos']:
        for n, q in enumerate(j.get('e', []) if j['tipo'] == 'caso' else []): girar(q, f"{a['id']}:caso{n}")
pos = collections.Counter()
for a in aulas:
    for q in a['quiz'] + [a['sim']['dx'], a['sim']['cd']]: pos[q[2]] += 1
print('posição da resposta certa:', dict(sorted(pos.items())))
if '--conferir' not in sys.argv:
    json.dump(aulas, open(os.path.join(ATIVO, 'casos-novos.json'), 'w', encoding='utf-8'), ensure_ascii=False, separators=(',', ':'))
    print('gravado fonte/ativo/casos-novos.json', os.path.getsize(os.path.join(ATIVO, 'casos-novos.json')) // 1024, 'KB')
