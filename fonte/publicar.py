"""Monta a pasta publicar/, que é o que o Cloudflare serve como arquivo.

Só entra aqui o que o site precisa no ar. Os fontes, o app.jsx montado, o
teste.html e as capturas de tela ficam de fora.

O código do servidor NÃO entra aqui: ele mora em worker/, na raiz do
repositório, fora da pasta publicada. Isso também resolve de graça um
problema antigo, que era o código das funções ficar acessível como arquivo
de texto por estar dentro do que ia ao ar.
"""
import os, re, shutil

os.chdir(os.path.dirname(os.path.abspath(__file__)))
RAIZ = os.path.dirname(os.getcwd())
DESTINO = os.path.join(RAIZ, 'publicar')

ARQUIVOS = [
    'index.html',
    'sw.js',
    'manifest.webmanifest',
    # Buscador e redes sociais. O robots e o sitemap precisam existir como
    # ARQUIVO: sem eles, o "qualquer endereço devolve o index" faz o
    # buscador receber a página do app onde esperava regras.
    'robots.txt',
    'sitemap.xml',
    'cartao.png',
    # As duas páginas legais ficam fora do app, para abrirem sem carregar
    # 1 MB e continuarem no ar mesmo se o app quebrar.
    'privacidade.html',
    'termos.html',
    # Resgate de dados. Fica FORA do app de propósito: ela precisa abrir sem
    # carregar 1 MB de aplicativo e, principalmente, sem entrar em conta
    # nenhuma — é o que garante que abrir esta página não traga a versão da
    # nuvem por cima do que ainda estiver guardado no aparelho.
    'recuperar.html',
    # A página de baixar o app (cadenciamed.com.br/app). Também fica fora do
    # app: é o endereço que se manda para quem ainda nem entrou, e precisa
    # abrir leve em qualquer celular.
    'app.html',
    # A página de chegada dos anúncios (cadenciamed.com.br/comecar.html) e a
    # medição que ela divide com o app. Fica fora do app pelo mesmo motivo
    # das outras: abre leve no 4G, sem esperar o aplicativo inteiro. As
    # imagens dela moram em comecar/ e são copiadas logo abaixo.
    'comecar.html',
    'medir.js',
    # As regras do Firestore NÃO vão para o site: quem as publica é o
    # .github/workflows/firestore.yml, direto no Firebase. Servidas aqui,
    # só mostravam a qualquer visitante o mapa do banco.
    'sql-asm.js',
    # O codificador de MP3 da gravação de aula. Viaja à parte, e não dentro
    # do app, por dois motivos: só quem converte áudio o baixa, e ele é
    # LGPL-3.0 — a licença pede que continue sendo um arquivo separado e
    # substituível, com o texto dela ao lado.
    'lame.min.js',
    'lame.LICENSE.txt',
    # O descompactador zstd (8 KB, MIT): abre a coleção que o Anki e o
    # AnkiDroid exportam no formato novo (collection.anki21b). Só quem
    # importa do Anki o baixa.
    'fzstd.min.js',
    'fzstd.LICENSE.txt',
    'favicon.ico',
    'icone-32.png',
    'icone-180.png',
    'icone-192.png',
    'icone-512.png',
    'icone-512-maskable.png',
]
if os.path.isdir(DESTINO):
    shutil.rmtree(DESTINO)
os.makedirs(DESTINO)

faltando = [f for f in ARQUIVOS if not os.path.exists(f)]
if faltando:
    raise SystemExit('faltam arquivos: ' + ', '.join(faltando))

# ── carimbo de versão no service worker ───────────────────────────────────
#
# O sw.js era copiado igualzinho a cada publicação, e o navegador só troca
# de service worker quando o ARQUIVO muda. Com ele sempre idêntico, o nome
# do cache ("cadencia-v1") nunca mudava e o cache antigo nunca era jogado
# fora — e quem tinha o site instalado no celular podia continuar vendo uma
# versão velha depois de uma publicação.
#
# O carimbo é o resumo do index.html, então ele só muda quando o app muda
# de verdade: publicar duas vezes sem mexer em nada não força ninguém a
# baixar tudo de novo.
import hashlib

def carimbar_sw(texto):
    marca = hashlib.sha256(open('index.html', 'rb').read()).hexdigest()[:10]
    novo, trocas = re.subn(r'const VERSAO = "[^"]*";',
                           'const VERSAO = "cadencia-%s";' % marca, texto)
    if trocas != 1:
        raise SystemExit('não achei a linha do VERSAO no sw.js')
    return novo


total = 0
for f in ARQUIVOS:
    if f == 'sw.js':
        conteudo = carimbar_sw(open(f, encoding='utf-8').read())
        open(os.path.join(DESTINO, f), 'w', encoding='utf-8').write(conteudo)
        total += len(conteudo.encode())
        continue
    shutil.copy(f, os.path.join(DESTINO, f))
    total += os.path.getsize(f)
# As imagens da página de anúncio (comecar.html).
shutil.copytree('comecar', os.path.join(DESTINO, 'comecar'))
total += sum(os.path.getsize(os.path.join('comecar', f)) for f in os.listdir('comecar'))

# O Estudo ativo (aba Ativo): página única e os arquivos das aulas, servidos
# como estão em /ativo/. A aba os mostra num quadro de mesma origem.
ATIVO = ['index.html', 'data.json', 'casos-novos.json', 'casos-extras.json', 'provas.json']
faltando = [f for f in ATIVO if not os.path.exists(os.path.join('ativo', f))]
if faltando:
    raise SystemExit('faltam arquivos do Ativo: ' + ', '.join(faltando))
os.makedirs(os.path.join(DESTINO, 'ativo'))
for f in ATIVO:
    shutil.copy(os.path.join('ativo', f), os.path.join(DESTINO, 'ativo', f))
    total += os.path.getsize(os.path.join('ativo', f))
# O modo 3D: o three.js e o módulo da sala, baixados só quando o 3D liga.
os.makedirs(os.path.join(DESTINO, 'ativo', '3d'))
for f in ['three.module.min.js', 'OrbitControls.js', 'ps3d.js', 'LICENSE-three.txt']:
    shutil.copy(os.path.join('ativo', '3d', f), os.path.join(DESTINO, 'ativo', '3d', f))
    total += os.path.getsize(os.path.join('ativo', '3d', f))

# ── o aplicativo na Play Store, quando ele existir ────────────────────────
#
# Um app de Play Store feito de site (TWA) só abre sem a barra de endereço
# se o site DECLARAR que aquele app é dele, e a declaração é este arquivo,
# neste caminho exato. Sem ele o app até funciona, mas com a barra do
# Chrome em cima — que é o mesmo que publicar um atalho na loja.
#
# Ele é opcional de propósito. A declaração precisa da impressão digital da
# chave que assina o app, e essa chave só existe depois de a conta do Play
# Console ser criada. Publicar um arquivo com impressão digital inventada
# seria pior que não ter arquivo nenhum: o Chrome conferiria, não bateria, e
# a barra apareceria do mesmo jeito — sem nada dizendo por quê.
#
# Quando a chave existir, é só criar fonte/assetlinks.json e publicar.
EXTRA = 'assetlinks.json'
if os.path.exists(EXTRA):
    pasta = os.path.join(DESTINO, '.well-known')
    os.makedirs(pasta, exist_ok=True)
    shutil.copy(EXTRA, os.path.join(pasta, EXTRA))
    total += os.path.getsize(EXTRA)
    print('.well-known/assetlinks.json: o app da Play Store abre sem barra de endereço')

# ── cabeçalhos, no formato que o Cloudflare Pages lê ──────────────────────
# O HTML nunca fica em cache, então publicar já aparece na hora. Ícones e o
# leitor de banco do Anki mudam pouco e podem ficar guardados.
#
# O bloco /* vale para tudo: nenhum arquivo é adivinhado como outro tipo
# (nosniff), o endereço completo não vaza para sites de fora (Referrer),
# o site não é posto dentro de página alheia (X-Frame), câmera e microfone
# só para o próprio site (a chamada de voz e a foto do prato usam), e o
# navegador passa a exigir https por um ano (HSTS). Sem CSP de propósito:
# o site tem script embutido e CDN, e uma CSP errada derruba tudo calada.
CABECALHOS = """/*
  X-Content-Type-Options: nosniff
  Referrer-Policy: strict-origin-when-cross-origin
  X-Frame-Options: SAMEORIGIN
  Permissions-Policy: camera=(self), microphone=(self), geolocation=(), payment=()
  Strict-Transport-Security: max-age=31536000; includeSubDomains

/index.html
  Cache-Control: no-cache, no-store, must-revalidate

/
  Cache-Control: no-cache, no-store, must-revalidate

/manifest.webmanifest
  Content-Type: application/manifest+json
  Cache-Control: public, max-age=3600

/*.png
  Cache-Control: public, max-age=604800

/sql-asm.js
  Cache-Control: public, max-age=2592000

/lame.min.js
  Cache-Control: public, max-age=2592000

/fzstd.min.js
  Cache-Control: public, max-age=2592000

/sw.js
  Cache-Control: no-cache
  Service-Worker-Allowed: /

/robots.txt
  Cache-Control: public, max-age=86400

/sitemap.xml
  Cache-Control: public, max-age=86400

/privacidade.html
  Cache-Control: public, max-age=3600

/termos.html
  Cache-Control: public, max-age=3600

/recuperar.html
  Cache-Control: no-cache, no-store, must-revalidate

/ativo/*
  Cache-Control: no-cache

/app
  Cache-Control: public, max-age=3600

/app.html
  Cache-Control: public, max-age=3600

/.well-known/assetlinks.json
  Content-Type: application/json
  Cache-Control: public, max-age=3600
"""
open(os.path.join(DESTINO, '_headers'), 'w', encoding='utf-8').write(CABECALHOS)

# ── imagens dos posts do Instagram ────────────────────────────────────────
# Para publicar pela API, o Instagram busca a imagem num link público. Os
# carrosséis gerados por social/carrossel.py ficam em social/publicado/ e vão
# ao ar em /s/<id>/<n>.jpg. Sem esta cópia, a próxima montagem apagaria as
# imagens de posts já publicados.
SOCIAL = os.path.join(RAIZ, 'social', 'publicado')
if os.path.isdir(SOCIAL):
    shutil.copytree(SOCIAL, os.path.join(DESTINO, 's'))
    print('s/: imagens dos posts,', sum(len(a) for _, _, a in os.walk(SOCIAL)), 'arquivos')

# Não há _redirects: "atualizar numa rota inventada devolve o index.html" é
# resolvido por not_found_handling no wrangler.jsonc, e o /api/ é resolvido
# por run_worker_first. Um _redirects aqui só criaria uma segunda fonte de
# verdade para a mesma decisão.

# o código do servidor fica fora da pasta publicada, mas precisa existir
#
# A conferência sai do próprio index.js, e não de uma lista escrita aqui:
# uma lista à mão envelhece calada, e foi o que aconteceu — rotas novas
# entraram no ar sem nunca passar por esta conferência.
RAIZ_WORKER = os.path.join(RAIZ, 'worker')
if not os.path.exists(os.path.join(RAIZ_WORKER, 'index.js')):
    raise SystemExit('falta o worker/index.js')

def importados(arquivo):
    """Os caminhos que este arquivo do worker importa, relativos a worker/."""
    texto = open(os.path.join(RAIZ_WORKER, arquivo), encoding='utf-8').read()
    pasta = os.path.dirname(arquivo)
    return [os.path.normpath(os.path.join(pasta, cam))
            for cam in re.findall(r'from\s+"\.\/?([^"]+)"', texto)]


PECAS = []
fila = ['index.js']
while fila:
    peca = fila.pop()
    if peca in PECAS:
        continue
    if not os.path.exists(os.path.join(RAIZ_WORKER, peca)):
        raise SystemExit('o worker importa arquivo que não existe: ' + peca)
    PECAS.append(peca)
    fila.extend(importados(peca))

# E a tabela de rotas precisa existir: sem ela o Worker sobe servindo só
# arquivo, e as chamadas /api caem no site em silêncio.
rotas = re.findall(r'"(/api/[a-z-]+)"\s*:',
                   open(os.path.join(RAIZ_WORKER, 'index.js'), encoding='utf-8').read())
if not rotas:
    raise SystemExit('não achei nenhuma rota na tabela do worker/index.js')

# E nenhum arquivo de rota pode ficar de fora dela.
#
# Um arquivo em worker/api/ que ninguém cita não vira endereço: a chamada
# atravessa o Worker, cai no site, recebe o index.html de volta e o app diz
# "não consegui falar com o servidor". Foi o que aconteceu com o montador de
# treino, que ficou escrito e nunca respondeu.
soltas = sorted(
    nome for nome in os.listdir(os.path.join(RAIZ_WORKER, 'api'))
    if nome.endswith('.js') and not nome.startswith('_')
    and os.path.join('api', nome) not in PECAS
)
if soltas:
    raise SystemExit(
        'rota escrita mas não ligada em worker/index.js: ' + ', '.join(soltas))
if not os.path.exists(os.path.join(RAIZ, 'wrangler.jsonc')):
    raise SystemExit('falta o wrangler.jsonc na raiz')

print(f'publicar/ pronta: {len(ARQUIVOS) + 1} arquivos, '
      f'{round(total / 1048576, 2)} MB')
print(f'worker/: {len(PECAS)} arquivos (fora da pasta publicada)')
