#!/usr/bin/env python3
"""Gera assets/css/tema-claro.css (tema claro azul e branco, no estilo da página de vendas azul).

O app nasceu escuro e tem muitas cores escritas direto no CSS. Em vez de reescrever tudo à mão,
este script lê os CSS do app e, para cada regra que usa uma cor do tema escuro, cria a mesma regra
com prefixo html[data-tema="claro"] e a cor trocada (verde -> azul, fundo escuro -> branco,
texto claro -> texto escuro). Rode de novo sempre que mudar cores no CSS:

    python3 scripts/tema-claro.py
"""
import re, pathlib

RAIZ = pathlib.Path(__file__).resolve().parent.parent
FONTES = ['assets/css/design-system.css', 'assets/css/theme.css', 'assets/css/marca-app.css']
SAIDA = RAIZ / 'assets/css/tema-claro.css'
P = 'html[data-tema="claro"]'

# regras que ficam escuras de propósito (login em stories por cima de fotos, aviso de atualização)
PULAR = re.compile(r'\.lg-st|#upd-|\.upd-|\.login-carregando|\.st-')

AZUL, AZUL_ESC, AZUL_CLARO = '#128bf9', '#0a6cff', '#2f9bff'
TEXTO, TEXTO2, TEXTO3 = '#0b1220', '#334155', '#64748b'

HEX_SEMPRE = {  # vale em qualquer propriedade
    '#a3e635': AZUL, '#d4f53c': AZUL_CLARO, '#65a30d': AZUL_ESC, '#7cb824': '#0b6fd0', '#d9f99d': '#cfe6ff',
    '#1a2e05': '#ffffff', '#0b1204': '#ffffff',
}
HEX_FUNDO = {  # superfícies escuras -> claras (fundo, borda, gradiente)
    '#0b0f14': '#f4f7fb', '#050605': '#f4f7fb', '#0d1117': '#f4f7fb',
    '#111': '#ffffff', '#111111': '#ffffff', '#0e100d': '#ffffff', '#161b22': '#ffffff', '#141712': '#f3f6fb',
    '#1c232d': '#eef3f9', '#1b1e18': '#eef3f9', '#222a35': '#e6edf6', '#202124': '#eef3f9',
}
HEX_TEXTO = {  # só em color/fill/stroke
    '#fff': TEXTO, '#ffffff': TEXTO, '#f4f6f1': TEXTO, '#e8eaed': TEXTO, '#f1f3f4': TEXTO,
    '#c7d0db': TEXTO2, '#c9cdc5': TEXTO2, '#aab3c0': TEXTO2, '#9aa4b2': TEXTO3, '#c4ccd6': TEXTO2, '#c7ced9': TEXTO2,
    '#cbd5e1': TEXTO2, '#e5e7eb': TEXTO2,
    '#8b95a3': TEXTO3, '#8a93a3': TEXTO3, '#9ca3af': TEXTO3, '#8a96a5': TEXTO3, '#8b9087': TEXTO3, '#94a3b8': TEXTO3,
    '#6b7280': TEXTO3, '#9aa0a6': TEXTO3, '#5f6368': TEXTO3,
    # cores de status claras demais para fundo branco
    '#facc15': '#b45309', '#fcd34d': '#b45309', '#fde68a': '#b45309', '#fbbf24': '#b45309', '#f5b83d': '#b45309', '#ffd23f': '#b45309',
    '#4ade80': '#15803d', '#86efac': '#15803d',
    '#f87171': '#dc2626', '#fca5a5': '#dc2626', '#ff8a80': '#dc2626',
    '#7dd3fc': '#0369a1', '#93c5fd': '#1d6fd8', '#8ab4f8': '#1d6fd8', '#a78bfa': '#6d28d9',
}
RGB_SEMPRE = {'163,230,53': '18,139,249', '212,245,60': '47,155,255', '6,24,14': '8,40,90'}
RGB_ESCURO = {'5,6,5', '8,9,8', '14,16,13', '28,31,26', '11,15,20', '5,7,10', '28,35,45', '40,46,60', '32,33,36', '8,18,36'}

PROPS_TEXTO = {'color', 'fill', 'stroke', '-webkit-text-fill-color', 'caret-color', 'text-decoration-color'}
PROPS_SOMBRA = {'box-shadow', 'text-shadow'}


def troca_hex(v, tabela):
    def f(m):
        h = m.group(0).lower()
        return tabela.get(h, m.group(0))
    return re.sub(r'#[0-9a-fA-F]{3,6}\b', f, v)


def troca_rgba(v, tipo):
    def f(m):
        nums = [x.strip() for x in m.group(1).split(',')]
        rgb = ','.join(nums[:3]); a = float(nums[3]) if len(nums) > 3 and nums[3] else 1.0
        if rgb in RGB_SEMPRE:
            return 'rgba(%s,%s)' % (RGB_SEMPRE[rgb], nums[3] if len(nums) > 3 else '1')
        if rgb == '255,255,255':
            if tipo == 'texto': return 'rgba(11,18,32,%.3g)' % min(1, a * 1.08 + .05)
            if tipo == 'sombra': return m.group(0)
            return 'rgba(15,40,80,%.3g)' % min(1, a * .85)
        try: tons = [int(float(x)) for x in nums[:3]]
        except ValueError: tons = [255, 255, 255]
        if rgb in RGB_ESCURO or (max(tons) <= 50 and rgb != '0,0,0'):
            if tipo == 'sombra': return 'rgba(15,40,80,%.3g)' % (a * .3)
            return 'rgba(244,247,251,%.3g)' % a
        if rgb == '0,0,0':
            if tipo == 'sombra' or tipo == 'filtro': return 'rgba(15,40,80,%.3g)' % (a * .3)
            if tipo == 'fundo': return 'rgba(15,40,80,%.3g)' % (a * .22)
        return m.group(0)
    return re.sub(r'rgba?\(([^)]*)\)', f, v)


def mapear(prop, valor):
    p = prop.strip().lower()
    if p.startswith('--'): tipo = 'fundo'
    elif p in PROPS_TEXTO: tipo = 'texto'
    elif p in PROPS_SOMBRA: tipo = 'sombra'
    elif p == 'filter' or p == '-webkit-filter': tipo = 'filtro'
    else: tipo = 'fundo'
    v = troca_hex(valor, HEX_SEMPRE)
    if tipo == 'texto': v = troca_hex(v, HEX_TEXTO)
    if tipo == 'fundo': v = troca_hex(v, HEX_FUNDO)
    v = troca_rgba(v, tipo)
    if p == 'mix-blend-mode' and 'lighten' in valor: v = 'normal'  # vídeos do Caxy com fundo preto
    # degradê da marca: amarelo do fim vira azul claro
    if 'gradient' in v and AZUL in v.lower(): v = re.sub(r'#facc15', '#5fb8ff', v, flags=re.I)
    return v


def dividir(s, sep):
    partes, nivel, atual = [], 0, ''
    for c in s:
        if c == '(': nivel += 1
        elif c == ')': nivel -= 1
        if c == sep and nivel == 0: partes.append(atual); atual = ''
        else: atual += c
    if atual.strip(): partes.append(atual)
    return partes


def prefixar(sel):
    out = []
    for s in dividir(sel, ','):
        s = s.strip()
        if not s: continue
        if s == ':root' or s == 'html': out.append(P)
        elif s.startswith('html'): out.append(P + s[4:])
        else: out.append(P + ' ' + s)
    return ', '.join(out)


def blocos(css, i=0):
    """Percorre o CSS e devolve (texto gerado, posição final)."""
    saida = []
    while i < len(css):
        a = css.find('{', i); f = css.find('}', i)
        if f != -1 and (a == -1 or f < a): return '\n'.join(saida), f + 1
        if a == -1: break
        prel = css[i:a].strip()
        if prel.startswith('@media') or prel.startswith('@supports'):
            dentro, i = blocos(css, a + 1)
            if dentro.strip(): saida.append(prel + ' {\n' + dentro + '\n}')
            continue
        if prel.startswith('@'):  # keyframes, font-face: pula o bloco inteiro
            nivel, j = 1, a + 1
            while nivel and j < len(css):
                if css[j] == '{': nivel += 1
                elif css[j] == '}': nivel -= 1
                j += 1
            i = j; continue
        fim = css.find('}', a)
        corpo = css[a + 1:fim]; i = fim + 1
        if prel == ':root' or PULAR.search(prel): continue
        decls = []
        for d in dividir(corpo, ';'):
            if ':' not in d: continue
            prop, val = d.split(':', 1)
            novo = mapear(prop, val)
            if novo != val: decls.append('%s:%s' % (prop.strip(), novo.strip()))
        if decls: saida.append('%s { %s; }' % (prefixar(prel), '; '.join(decls)))
    return '\n'.join(saida), i


TOKENS = P + ''' {
  color-scheme: light;
  --bg: #f4f7fb; --surface: #ffffff; --surface-2: #f3f6fb; --surface-3: #e9eff7;
  --border: rgba(15,40,80,.1); --border-strong: rgba(15,40,80,.18); --line: rgba(15,40,80,.08); --line-strong: rgba(15,40,80,.15);
  --text: #0b1220; --text-2: #334155; --text-3: #64748b;
  --brand: #128bf9; --brand-dim: #0b6fd0; --brand-ink: #ffffff;
  --success: #16a34a; --success-bg: rgba(22,163,74,.1); --warning: #b45309; --warning-bg: rgba(245,158,11,.14);
  --danger: #dc2626; --danger-bg: rgba(220,38,38,.09); --info: #128bf9; --info-bg: rgba(18,139,249,.1);
  --neutral: #64748b; --neutral-bg: rgba(100,116,139,.12);
  --degrade: linear-gradient(90deg, #0a6cff 0%, #128bf9 50%, #5fb8ff 100%);
  --glass: linear-gradient(180deg, rgba(255,255,255,.96), rgba(255,255,255,.82));
  --sheen: linear-gradient(125deg, rgba(255,255,255,.7) 0%, rgba(255,255,255,0) 40%);
  --brand-glow: 0 10px 30px -12px rgba(18,139,249,.45);
}
html[data-tema="claro"], html[data-tema="claro"] body { background: #f4f7fb; }
html[data-tema="claro"] body { background: radial-gradient(900px 500px at 80% -10%, rgba(18,139,249,.10), transparent 70%), radial-gradient(700px 420px at 0% 0%, rgba(95,184,255,.10), transparent 70%), #f4f7fb; color: #0b1220; }
html[data-tema="claro"] img[src*="abacaxy-logo.png"] { content: url(/assets/img/marcas/abacaxy-logo-escuro.png); }
html[data-tema="claro"] ::selection { background: rgba(18,139,249,.25); color: #0b1220; }
'''


def main():
    partes = ['/* GERADO por scripts/tema-claro.py · não edite à mão. Tema claro azul e branco. */', TOKENS]
    for f in FONTES:
        css = re.sub(r'/\*.*?\*/', '', (RAIZ / f).read_text(), flags=re.S)
        gerado, _ = blocos(css)
        partes.append('/* ---- de %s ---- */\n%s' % (f, gerado))
    extra = RAIZ / 'assets/css/tema-claro-extra.css'
    if extra.exists(): partes.append('/* ---- ajustes à mão (tema-claro-extra.css) ---- */\n' + extra.read_text())
    SAIDA.write_text('\n'.join(partes) + '\n')
    print('ok', SAIDA, SAIDA.stat().st_size // 1024, 'KB')


if __name__ == '__main__':
    main()
