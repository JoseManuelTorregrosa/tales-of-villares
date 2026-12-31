"""Descarga de la API pública de Playgroup.gg las partidas del grupo, sus miembros y sus mazos.
Uso: PLAYGROUP_API_KEY=... python3 scripts/fetch.py [carpeta_salida]
Guarda games.json, members.json, playgroup.json y decks.json. Los datos en bruto no se publican:
build.py los resume quitando horas exactas y notas individuales."""
import json, os, sys, time, urllib.request, urllib.error

BASE = 'https://playgroup.gg/api/public/v1'
PLAYGROUP = int(os.environ.get('PLAYGROUP_ID', '34729'))
KEY = os.environ.get('PLAYGROUP_API_KEY', '')
OUT = sys.argv[1] if len(sys.argv) > 1 else 'raw'
UA = 'tales-of-villares-panel/1.0 (+https://github.com/JoseManuelTorregrosa/tales-of-villares)'


def get(path, auth=True):
    h = {'User-Agent': UA, 'Accept': 'application/json'}
    if auth and KEY:
        h['Authorization'] = 'Bearer ' + KEY
    for i in range(6):
        try:
            with urllib.request.urlopen(urllib.request.Request(BASE + path, headers=h), timeout=60) as r:
                return json.load(r)
        except urllib.error.HTTPError as e:
            if e.code == 429 and i < 5:
                time.sleep(int(e.headers.get('Retry-After') or 10) + 1)
                continue
            if e.code == 404:
                return None
            raise SystemExit(f'{path}: HTTP {e.code} {e.read()[:300]!r}')
        except urllib.error.URLError as e:
            if i == 5:
                raise
            time.sleep(5 * (i + 1))


def main():
    if not KEY:
        raise SystemExit('Falta PLAYGROUP_API_KEY')
    os.makedirs(OUT, exist_ok=True)
    me = get('/me')
    grupo = get(f'/users/{me["id"]}/playgroups/{PLAYGROUP}') if me and me.get('id') else None
    members = get(f'/playgroups/{PLAYGROUP}/members') or []
    games, page = [], 1
    while True:
        lote = get(f'/playgroups/{PLAYGROUP}/games?page={page}&limit=100&include_events=true')
        if not lote:
            break
        games += lote
        page += 1
        time.sleep(0.3)
    ids = sorted({p['deck_id'] for g in games for p in g.get('participations') or [] if p.get('deck_id')})
    decks = {}
    for d in ids:
        x = get(f'/decks/{d}?include_archived=true')
        if x:
            for k in ('commander', 'partner'):
                c = x.get(k)
                if isinstance(c, dict):  # quitar gráficas pesadas del comandante
                    x[k] = {j: c.get(j) for j in ('id', 'name', 'playgroup_url', 'art_crop_url', 'normal_url')}
            decks[d] = x
        time.sleep(0.15)
    for n, v in (('games', games), ('members', members), ('playgroup', grupo), ('decks', decks), ('me', {'id': (me or {}).get('id')})):
        json.dump(v, open(f'{OUT}/{n}.json', 'w'), ensure_ascii=False)
    print(f'{len(games)} partidas, {len(members)} miembros, {len(decks)} mazos')


if __name__ == '__main__':
    main()
