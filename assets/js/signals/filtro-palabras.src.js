/* assets/js/signals/filtro-palabras.js — Filtro interno de lenguaje ofensivo para lo que escriben los traders
   (titulo y explicacion de una señal). Español (España, Cuba, Colombia, México, Caribe...) e inglés.
   Normaliza acentos, mayúsculas, letras repetidas y sustituciones típicas (0 por o, 1 por i, 3 por e, @ por a,
   $ por s) y busca por palabra completa o raíz. Devuelve las coincidencias; vacío = texto limpio. */

const RAICES = [
  // español (insultos, sexuales, escatológicos; raíces que cubren variantes de género y número)
  'puta', 'puto', 'putas', 'putos', 'putita', 'putito', 'puteria', 'hijueputa', 'hijoeputa', 'hijodeputa', 'hijadeputa', 'hdp', 'hp',
  'mierda', 'mierdero', 'mierdas', 'cojon', 'cojones', 'cojona', 'cojonudo', 'coño', 'cono', 'coñazo', 'carajo', 'carajito',
  'pinga', 'pingon', 'pingu', 'singar', 'singao', 'singado', 'singa', 'singada', 'singon', 'resingar', 'resingao', 'resingado',
  'comemierda', 'comepinga', 'comebolas', 'chupapinga', 'chupamedia', 'mamabicho', 'mamaguevo', 'mamahuevo', 'mamawebo',
  'bollo', 'bollo', 'crica', 'chocha', 'chocho', 'panocha', 'conchatumadre', 'conchetumadre', 'ctm',
  'verga', 'vergon', 'vergazo', 'valeverga', 'vergota', 'huevon', 'guevon', 'webon', 'huevona', 'guevona', 'webona',
  'pendejo', 'pendeja', 'pendejada', 'pendejos', 'pendejas', 'pendejito', 'pendejita', 'pendejismo',
  'cabron', 'cabrona', 'cabrones', 'cabronas', 'cabroncito', 'cabronada',
  'gonorrea', 'gonorreas', 'malparido', 'malparida', 'malparidos', 'malparidas', 'careverga', 'carechimba', 'chimba', 'chimbo', 'chimbada',
  'marica', 'maricon', 'maricona', 'maricones', 'mariconazo', 'mariquita', 'maricada', 'maricadas', 'bugarron',
  'culo', 'culos', 'culero', 'culera', 'culiao', 'culiado', 'culiada', 'culicagado', 'culicagada', 'culon', 'culona', 'ojete', 'orto',
  'joder', 'jodido', 'jodida', 'jodete', 'jodanse', 'jodan', 'jodio', 'jodia',
  'chingar', 'chinga', 'chingado', 'chingada', 'chingon', 'chingona', 'chingadera', 'chingaderas', 'chingatumadre', 'chingue', 'chinguen',
  'mamar', 'mamon', 'mamona', 'mamones', 'mamada', 'mamadas', 'mamalon', 'mamerto',
  'pajero', 'pajera', 'pajuo', 'pajua', 'pajearse', 'pajilla', 'pajillero',
  'cagar', 'cagada', 'cagado', 'cagon', 'cagona', 'cagate', 'cagarse', 'cague', 'caguen',
  'zorra', 'zorras', 'perra', 'perras', 'golfa', 'golfas', 'guarra', 'guarras', 'ramera', 'furcia',
  'gilipollas', 'gilipolla', 'gili', 'capullo', 'capulla', 'capullos', 'soplapollas', 'polla', 'pollas', 'pollon',
  'follar', 'follada', 'follado', 'follon', 'folla', 'follen', 'fornicar',
  'imbecil', 'imbeciles', 'idiota', 'idiotas', 'estupido', 'estupida', 'estupidos', 'estupidas', 'subnormal', 'retrasado', 'retrasada', 'mongolico', 'mongolica', 'tarado', 'tarada',
  'bastardo', 'bastarda',
  'nalga', 'nalgas', 'teta', 'tetas', 'tetona', 'tetas',
  'culear', 'culiar',
  'cipote', 'cipotazo', 'ñema', 'nema',
  'negrata', 'sudaca',
  'cachonda', 'cachondo', 'arrecho', 'arrecha', 'arrechera',
  'maldito', 'maldita', 'malditos', 'malditas', 'desgraciado', 'desgraciada',
  'degenerado', 'degenerada', 'pervertido', 'pervertida', 'violador',
  'bareto',
  'matarlos',
  // inglés
  'fuck', 'fucks', 'fucked', 'fucking', 'fucker', 'fuckers', 'fuk', 'fuking', 'fck', 'fcking', 'motherfucker', 'motherfucking', 'mofo', 'wtf', 'stfu',
  'shit', 'shits', 'shitty', 'shite', 'bullshit', 'dipshit', 'shithead', 'shitface',
  'ass', 'asses', 'asshole', 'assholes', 'arse', 'arsehole', 'dumbass', 'jackass', 'asswipe', 'asshat',
  'bitch', 'bitches', 'bitchy', 'biatch', 'bastard', 'bastards', 'bollocks', 'bugger', 'wanker', 'wankers', 'tosser', 'twat', 'twats',
  'cunt', 'cunts', 'dick', 'dicks', 'dickhead', 'dickheads', 'cock', 'cocks', 'cocksucker', 'prick', 'pricks', 'pussy', 'pussies', 'cum', 'cumshot', 'jizz',
  'whore', 'whores', 'slut', 'sluts', 'slutty', 'hoe', 'hoes', 'skank',
  'nigger', 'niggers', 'nigga', 'niggas', 'spic', 'spics', 'wetback', 'wetbacks', 'chink', 'chinks', 'gook', 'kike', 'beaner', 'beaners', 'retard', 'retards', 'retarded',
  'fag', 'fags', 'faggot', 'faggots', 'dyke', 'dykes', 'tranny', 'trannies',
  'goddamn', 'goddamned', 'piss', 'pissed', 'pissing', 'douche', 'douchebag', 'scumbag', 'moron', 'morons', 'idiot', 'idiots', 'stupid',
  'boobs', 'tits', 'titties', 'porn', 'porno', 'blowjob', 'handjob', 'dildo',
  'killyou', 'rape', 'rapist',
  'cocaine'
];
const SET = new Set(RAICES);
/* raices que se buscan tambien como prefijo (p. ej. "putisima", "fuckin", "shittiest") */
const PREFIJOS = ['puta', 'puto', 'mierd', 'cojon', 'caraj', 'comemierd', 'verg', 'pendej', 'cabron', 'gonorre', 'malparid', 'maric', 'culia', 'culer', 'jod', 'ching', 'mamon', 'mamad', 'pajer', 'cagad', 'gilipoll', 'capull', 'foll', 'imbecil', 'estupid', 'subnormal', 'retrasad', 'fuck', 'fuk', 'shit', 'asshol', 'bitch', 'bastard', 'wanker', 'cunt', 'dickhead', 'cocksuck', 'whore', 'slut', 'nigg', 'faggot', 'retard', 'motherf'];

const MAPA = { '0': 'o', '1': 'i', '3': 'e', '4': 'a', '5': 's', '7': 't', '@': 'a', '$': 's', '€': 'e', '¢': 'c', '!': 'i', '|': 'l' };
export function normalizar(t) {
  let x = String(t || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
  x = x.replace(/ñ/g, 'n');
  x = x.replace(/[0134578@$€¢!|]/g, (c) => MAPA[c] || c);
  x = x.replace(/(.)\1{2,}/g, '$1$1');                    // "puuuuta" -> "puuta" (se compara tambien sin dobles)
  return x;
}
const sinDobles = (w) => w.replace(/(.)\1+/g, '$1');
/* Lista de palabras del texto que son ofensivas (tal como las escribio el usuario, para marcarlas). */
export function malasPalabras(texto) {
  const orig = String(texto || '');
  const salida = [];
  // palabras: letras, numeros y simbolos de sustitucion; tambien tokens pegados con puntos/guiones (h.d.p, p-u-t-a)
  const tokens = orig.split(/[\s,;:()"'“”«»¿?¡\[\]{}<>/\\]+/).filter(Boolean);
  for (const tok of tokens) {
    const limpio = tok.replace(/[.\-_*+~^·]/g, '');
    const n = normalizar(limpio); if (!n) continue;
    const cands = [n, sinDobles(n), n.replace(/[^a-z]/g, ''), sinDobles(n.replace(/[^a-z]/g, ''))];
    let mala = false;
    for (const c of cands) { if (SET.has(c)) { mala = true; break; } }
    if (!mala) for (const c of cands) { if (c.length >= 4 && PREFIJOS.some((p) => c.startsWith(p) && c.length <= p.length + 6)) { mala = true; break; } }
    if (mala) salida.push(tok);
  }
  // frases pegadas sin espacios ("hijodeputa", "comemierda" ya estan; "mecagoen...", "tumadre")
  const pegado = normalizar(orig).replace(/[^a-z]/g, '');
  for (const f of ['mecagoen', 'tumadre', 'lamadrequete', 'puta', 'hijodeputa', 'hijueputa', 'motherfuck', 'fuckyou', 'fuckoff', 'fuck', 'sonofabitch']) { if (pegado.includes(f) && !salida.length) { salida.push(f); break; } }
  return salida;
}
export const tieneMalasPalabras = (texto) => malasPalabras(texto).length > 0;
