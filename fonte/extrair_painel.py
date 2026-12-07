"""Extrai a conta do painel de desempenho (parte44.jsx) para um módulo importável.

Os números do painel (totais, variação dos últimos 7 dias, semanas, áreas e
o histórico de provas) são conta pura. A cópia é refeita a cada build a
partir do original, para o teste conferir o mesmo código que roda.
"""
import os
os.chdir(os.path.dirname(os.path.abspath(__file__)))

s = open('parte44.jsx', encoding='utf-8').read()
inicio = '/* ── o painel, sem tela'
fim = '/* ── a tela'
if inicio not in s or fim not in s:
    raise SystemExit('não achei a conta do painel no parte44.jsx')
corpo = s[s.index(inicio):s.index(fim)].rstrip()
for nome in ['limparProvaDoPainel', 'painelDeDesempenho', 'horasDoPainel']:
    if f'function {nome}(' not in corpo:
        raise SystemExit(f'não achei {nome} na conta do painel')
    corpo = corpo.replace(f'function {nome}(', f'export function {nome}(', 1)
open('_painel.mjs', 'w', encoding='utf-8').write(
    '/* Cópia automática, refeita pelo extrair_painel.py a cada build.\n'
    '   Não edite aqui: edite o parte44.jsx. */\n' + corpo + '\n')
print('_painel.mjs: cópia da conta do painel de desempenho refeita')
