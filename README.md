# Tales of Villares · Panel de Commander

Panel con las estadísticas del playgroup, hecho con la [API pública de Playgroup.gg](https://playgroup.gg/api-docs/index.html).

## Cómo funciona
- Cada lunes, la tarea **Actualizar panel** (`.github/workflows/panel.yml`) descarga las partidas con la clave guardada en el secreto `PLAYGROUP_API_KEY`, calcula el panel y lo publica en GitHub Pages. También se puede lanzar a mano desde la pestaña *Actions*.
- `scripts/fetch.py` descarga partidas, miembros y mazos. Esos datos en bruto **no se publican**.
- `scripts/build.py` los resume en `site/data/panel.json`: las partidas quedan solo con el día (sin hora) y las notas de diversión y salt solo como media de cada partida.
- `site/` es la web: `index.html`, `app.js` y `style.css`. Todo se calcula en el navegador a partir de `panel.json`.

## Cambiar de playgroup (2027)
Crea una variable del repositorio llamada `PLAYGROUP_ID` con el número del nuevo grupo (Settings → Secrets and variables → Actions → Variables). Sin ella se usa 34729.

## Antes y después de un cambio de mazo
Añade una línea a `cambios.json` con el número del mazo en Playgroup, la fecha y una nota:
```json
[{"mazo": 123456, "fecha": "2027-02-01", "nota": "Más respuestas baratas"}]
```

Datos de [Playgroup.gg](https://playgroup.gg). Las estadísticas de comandantes se publican bajo CC BY 4.0.
