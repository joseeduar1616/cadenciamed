"""Extrai o motor do Planner de questões (parte43.jsx) para um módulo importável.

As datas das rodadas, a situação de cada tema, a sugestão de questões e as
estatísticas são conta pura, sem navegador nem React. A cópia é refeita a
cada build a partir do original, para o teste conferir o mesmo código que
roda.
"""
import os
os.chdir(os.path.dirname(os.path.abspath(__file__)))

s = open('parte43.jsx', encoding='utf-8').read()
inicio = '/* ── o planner, sem tela'
fim = '/* ── a tela'
if inicio not in s or fim not in s:
    raise SystemExit('não achei o motor do planner no parte43.jsx')
corpo = s[s.index(inicio):s.index(fim)].rstrip()
for nome in ['chaveDoTemaPlanner', 'limparCfgPlanner', 'limparPlanner', 'rodadasDoPlanner', 'intervaloPlanner',
             'sugestaoPlanner', 'linhaDoPlanner', 'montarPlanner', 'estatisticasDoPlanner', 'ajustarTemaPlanner',
             'plannerParaIA']:
    if f'function {nome}(' not in corpo:
        raise SystemExit(f'não achei {nome} no motor do planner')
    corpo = corpo.replace(f'function {nome}(', f'export function {nome}(', 1)
open('_planner.mjs', 'w', encoding='utf-8').write(
    '/* Cópia automática, refeita pelo extrair_planner.py a cada build.\n'
    '   Não edite aqui: edite o parte43.jsx. */\n' + corpo + '\n')
print('_planner.mjs: cópia do motor do Planner de questões refeita')
