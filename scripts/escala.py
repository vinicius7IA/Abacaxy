#!/usr/bin/env python3
"""Gera assets/css/escala.css: o app inteiro um pouco menor no computador (zoom 0.9).

No celular a escala é feita pela meta viewport do index.html (initial-scale), que não mexe em vh.
No computador usamos CSS zoom; como o zoom também encolhe 100vh/100dvh, este script copia toda
regra que usa vh/dvh/svh/lvh e divide o valor pelo zoom, para as alturas continuarem ocupando a tela.
Rode de novo quando mudar alguma altura com vh no CSS:

    python3 scripts/escala.py
"""
import re, pathlib

RAIZ = pathlib.Path(__file__).resolve().parent.parent
FONTES = ['assets/css/design-system.css', 'assets/css/theme.css', 'assets/css/marca-app.css']
SAIDA = RAIZ / 'assets/css/escala.css'
ZOOM = 0.9
MIDIA = '(min-width: 1024px) and (hover: hover) and (pointer: fine)'
UNID = re.compile(r'(-?\d*\.?\d+)(d|s|l)?vh\b')


def sem_comentarios(css):
    return re.sub(r'/\*.*?\*/', '', css, flags=re.S)


def blocos(css):
    """Divide em (prelúdio, corpo) no nível de cima, respeitando chaves aninhadas."""
    i, n, out = 0, len(css), []
    while i < n:
        a = css.find('{', i)
        if a < 0:
            break
        pre = css[i:a].strip()
        d, j = 1, a + 1
        while j < n and d:
            if css[j] == '{': d += 1
            elif css[j] == '}': d -= 1
            j += 1
        out.append((pre, css[a + 1:j - 1]))
        i = j
    return out


def compensa(valor):
    return UNID.sub(lambda m: 'calc(%s%svh / %s)' % (m.group(1), m.group(2) or '', ZOOM), valor)


def achatar(css, midia=(), out=None):
    """Lista todas as declarações em ordem: (mídias, seletor, propriedade, valor)."""
    out = [] if out is None else out
    for pre, corpo in blocos(css):
        if pre.startswith('@media') or pre.startswith('@supports'):
            achatar(corpo, midia + (pre,), out)
        elif not pre.startswith('@'):
            for d in corpo.split(';'):
                if ':' in d:
                    k, v = d.split(':', 1)
                    out.append((midia, ' '.join(pre.split()), k.strip(), v.strip()))
    return out


def regras(todas):
    saida = []
    for i, (midia, sel, k, v) in enumerate(todas):
        if not UNID.search(v):
            continue
        # se depois vier a mesma regra (mesmo seletor e propriedade) sem vh, ela é quem vale: não copiar
        if any(m2 == midia and s2 == sel and k2 == k and not UNID.search(v2) for m2, s2, k2, v2 in todas[i + 1:]):
            continue
        r = sel + ' { ' + k + ': ' + compensa(v) + '; }'
        for m in reversed(midia):
            r = m + ' {\n' + r + '\n}'
        saida.append(r)
    return '\n'.join(saida)


def main():
    todas = []
    for f in FONTES:
        achatar(sem_comentarios((RAIZ / f).read_text(encoding='utf-8')), (), todas)
    partes = [regras(todas)]
    css = ('/* GERADO por scripts/escala.py — não edite à mão. */\n'
           '@media ' + MIDIA + ' {\n'
           'html { zoom: ' + str(ZOOM) + '; }\n' + '\n'.join(partes) + '\n}\n')
    SAIDA.write_text(css, encoding='utf-8')
    print('ok', SAIDA, len(css) // 1024, 'KB')


if __name__ == '__main__':
    main()
