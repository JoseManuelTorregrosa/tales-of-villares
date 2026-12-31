"""Resume los datos de fetch.py en site/data/panel.json, que es lo único que se publica.
Quita la hora de las partidas (solo queda el día) y las notas de diversión y salt de cada jugador
(solo queda la media de cada partida). Uso: python3 scripts/build.py carpeta_raw"""
import json, os, sys, re, unicodedata
from collections import defaultdict

RAW = sys.argv[1] if len(sys.argv) > 1 else 'raw'
RAIZ = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
DAÑO = {'normal_damage', 'commander_damage', 'life_loss'}


def carga(n, defecto=None):
    f = f'{RAW}/{n}.json'
    return json.load(open(f)) if os.path.exists(f) else defecto


def slug(s):
    s = unicodedata.normalize('NFD', s)
    s = re.sub(r'[^\w ]', '', s, flags=re.A).lower().strip()
    return re.sub(r'[ _]+', '-', s)


def media(xs):
    xs = [x for x in xs if isinstance(x, (int, float))]
    return round(sum(xs) / len(xs), 2) if xs else None


def main():
    games = carga('games', [])
    decks = {int(k): v for k, v in (carga('decks', {}) or {}).items()}
    grupo = carga('playgroup') or {}
    yo = (carga('me') or {}).get('id')

    jug, jidx = [], {}

    def jugador(uid, nombre):
        k = uid if uid else 'g:' + (nombre or '?')
        if k not in jidx:
            jidx[k] = len(jug)
            jug.append({'nombre': nombre or 'Invitado', 'invitado': not uid})
        return jidx[k]

    mazos, midx = [], {}

    def mazo(did, nombre, j):
        if did in midx:
            return midx[did]
        d = decks.get(did) or {}
        cmd = (d.get('commander') or {}).get('name')
        par = (d.get('partner') or {}).get('name')
        clave = ' + '.join(sorted(x for x in (cmd, par) if x)).lower()
        midx[did] = len(mazos)
        mazos.append({
            'pid': did, 'nombre': d.get('name') or nombre or 'Mazo', 'dueno': j, 'cmd': cmd, 'partner': par,
            'ci': ''.join(d.get('color_identity') or []), 'arte': d.get('cover_image') or (d.get('commander') or {}).get('art_crop_url'),
            'carta': (d.get('commander') or {}).get('normal_url'), 'bracket': d.get('bracket'),
            'url': d.get('playgroup_url'), 'lista': d.get('decklist_url'), 'archivado': bool(d.get('archived')),
        })
        return midx[did]

    partidas = []
    for g in sorted(games, key=lambda g: (g.get('started_at') or g.get('ended_at') or '', g['id'])):
        ps = g.get('participations') or []
        if len(ps) < 2:
            continue
        seats, por_mazo, por_user = [], {}, {}
        for i, p in enumerate(ps):
            j = jugador(p.get('user_id'), p.get('user_name'))
            m = mazo(p.get('deck_id'), p.get('deck_name'), j) if p.get('deck_id') else None
            seats.append([j, m, 1 if p.get('winner') else 0, p.get('mulligans_taken')])
            if p.get('deck_id'):
                por_mazo[p['deck_id']] = i
            if p.get('user_id'):
                por_user.setdefault(p['user_id'], i)

        def asiento(deck, user):
            if deck in por_mazo:
                return por_mazo[deck]
            return por_user.get(user)

        vida = [g.get('life_amount') or 40] * len(ps)
        cmdd = defaultdict(int)
        veneno = [0] * len(ps)
        fuera = {}
        h = defaultdict(int)
        dt = defaultdict(int)
        evs = sorted(g.get('events') or [], key=lambda e: (e.get('happened_at') or '', e.get('id') or 0))
        for e in evs:
            a = asiento(e.get('deck_id'), e.get('user_id'))
            b = asiento(e.get('receiver_deck_id'), e.get('receiver_user_id'))
            k, n, t = e.get('kind'), e.get('amount') or 0, e.get('turn') or 0
            if b is None or n <= 0:
                continue
            if k == 'healing':
                vida[b] += n
                continue
            if k in DAÑO:
                vida[b] -= n
                if a is not None and a != b:
                    h[a, b] += n
                    dt[a, t] += n
                if k == 'commander_damage' and a is not None:
                    cmdd[a, b] += n
            elif k == 'poison_tokens':
                veneno[b] += n
            else:
                continue
            if b not in fuera and (vida[b] <= 0 or veneno[b] >= 10 or (a is not None and cmdd[a, b] >= 21)):
                fuera[b] = (a if a is not None and a != b else -1, t)
        ini, fin = g.get('started_at'), g.get('ended_at')
        minutos = None
        if ini and fin:
            from datetime import datetime
            try:
                f = lambda s: datetime.fromisoformat(s.replace('Z', '+00:00'))
                minutos = round((f(fin) - f(ini)).total_seconds() / 60)
                if minutos <= 0 or minutos > 600:
                    minutos = None
            except ValueError:
                pass
        partidas.append({
            'd': (ini or fin or '')[:10], 'r': g.get('total_rounds'), 'min': minutos, 'w': g.get('win_con'),
            'f': media([p.get('fun_rating') for p in ps]), 's': media([p.get('salt_rating') for p in ps]),
            't': 1 if evs else 0, 'p': seats,
            'h': [[a, b, n] for (a, b), n in h.items()],
            'dt': [[a, t, n] for (a, t), n in dt.items()],
            'e': [[v, k, t] for v, (k, t) in fuera.items()],
        })
    out = {
        'meta': {'grupo': grupo.get('name') or 'Tales of Villares', 'id': grupo.get('id'),
                 'generado': __import__('datetime').date.today().isoformat(), 'partidas': len(partidas),
                 'miembros': grupo.get('member_count')},
        'jugadores': jug, 'mazos': mazos, 'partidas': partidas,
        'cambios': json.load(open(f'{RAIZ}/cambios.json')) if os.path.exists(f'{RAIZ}/cambios.json') else [],
    }
    os.makedirs(f'{RAIZ}/site/data', exist_ok=True)
    json.dump(out, open(f'{RAIZ}/site/data/panel.json', 'w'), ensure_ascii=False, separators=(',', ':'))
    print(f'{len(partidas)} partidas, {len(jug)} jugadores, {len(mazos)} mazos, '
          f'{sum(p["t"] for p in partidas)} con eventos')


if __name__ == '__main__':
    main()
