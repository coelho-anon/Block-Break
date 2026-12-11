(function (root) {
  "use strict";

  // Filtro conservador para apelidos: compara palavras completas, nunca substrings
  // arbitrárias. Isso evita falsos positivos como "computador" e "disputa".
  const BLOCKED_RAW = [
    "arrombado", "arrombada", "arrombados", "arrombadas",
    "buceta", "bucetao", "bucetinha", "bucetuda",
    "caralho", "carai", "krl", "krlh", "cacete", "caceteiro",
    "corno", "cornos", "cornuda", "cornudo",
    "desgraca", "desgracado", "desgracada",
    "fdp", "filhadaputa", "filhodaputa", "filhadaputa",
    "foda", "fodase", "foder", "fode", "foderam", "fodendo",
    "fodido", "fodida", "fodidos", "fodidas", "fudido", "fudida",
    "merda", "merdas", "merdinha", "merdeiro",
    "piranha", "piranho", "porra", "porrada", "porras",
    "puta", "puto", "putas", "putos", "putaria", "putaria",
    "putasso", "putassa", "putinha", "putona",
    "retardado", "retardada", "retardados", "retardadas",
    "bundao", "bondao", "bunduda", "bundudo",
    "viado", "viada", "viadinho", "vagabundo", "vagabunda",
    "bosta", "bostao", "bostinha", "cu", "cuzao", "cuzinho", "macaco", "macaca", "macacos", "macacas",
    "pqp", "vsf", "tnc", "bct", "bcta", "bcta",
    "bitch", "fuck", "fucker", "fucking", "motherfucker",
    "shit", "bullshit", "asshole", "bastard", "slut", "whore",
    "nigger", "nigga"
  ];

  const CONFUSABLES = {
    "а":"a", "А":"a", "е":"e", "Е":"e", "о":"o", "О":"o",
    "р":"p", "Р":"p", "с":"c", "С":"c", "х":"x", "Х":"x",
    "у":"y", "У":"y", "і":"i", "І":"i", "ј":"j", "Ј":"j",
    "к":"k", "К":"k", "м":"m", "М":"m", "т":"t", "Т":"t",
    "в":"b", "В":"b", "н":"h", "Н":"h",
    "α":"a", "Α":"a", "β":"b", "Β":"b", "ε":"e", "Ε":"e",
    "ι":"i", "Ι":"i", "κ":"k", "Κ":"k", "ο":"o", "Ο":"o",
    "ρ":"p", "Ρ":"p", "τ":"t", "Τ":"t", "υ":"y", "Υ":"y",
    "χ":"x", "Χ":"x"
  };
  const LEET = {
    "0":"o", "1":"i", "3":"e", "4":"a", "5":"s",
    "7":"t", "8":"b", "9":"g", "@":"a", "$":"s",
    "!":"i", "|":"i"
  };
  const ZERO_WIDTH = /[\u00ad\u034f\u061c\u115f\u1160\u17b4\u17b5\u180e\u200b-\u200f\u202a-\u202e\u2060-\u206f\ufeff]/g;

  function normalize(value) {
    let text = String(value == null ? "" : value)
      .normalize("NFKD")
      .replace(ZERO_WIDTH, "")
      .replace(/[\u0300-\u036f]/g, "");
    text = Array.from(text, (char) => CONFUSABLES[char] || LEET[char] || char).join("");
    text = text.toLowerCase().replace(/[^a-z0-9]+/g, " ");
    // Reduz repetição artificial (fuuuuuck -> fuck); o dicionário passa
    // pela mesma normalização para manter a comparação consistente.
    text = text.replace(/([a-z0-9])\1+/g, "$1");
    return text.trim().replace(/\s+/g, " ");
  }

  const BLOCKED = new Set(BLOCKED_RAW.map(normalize));

  function getTokens(normalized) {
    return normalized ? normalized.split(" ").filter(Boolean) : [];
  }

  function isOffensive(value) {
    const raw = String(value == null ? "" : value).trim();
    if (!raw) return false;

    // "FODA" é uma sigla legítima em contextos como "análise FODA".
    if (/\ban[aá]lise\s+foda\b/i.test(raw)) {
      const withoutSafePhrase = raw.replace(/\ban[aá]lise\s+foda\b/ig, " ");
      if (!withoutSafePhrase.trim()) return false;
      return isOffensive(withoutSafePhrase);
    }

    const normalized = normalize(raw);
    const tokens = getTokens(normalized);
    if (!tokens.length) return false;

    // Termos explícitos e siglas: somente palavra inteira.
    if (tokens.some((token) => BLOCKED.has(token))) return true;

    // Captura palavras digitadas letra a letra (b.u.n.d.ã.o / b_u_n_d_a_o),
    // sem procurar palavrões escondidos dentro de palavras legítimas.
    if (tokens.length > 1 && tokens.every((token) => token.length === 1)) {
      return BLOCKED.has(tokens.join(""));
    }

    // Captura a mesma evasão no final de um apelido composto, por exemplo
    // "player b u n d a o", sem concatenar palavras normais entre si.
    for (let start = 0; start < tokens.length; start++) {
      for (let end = start + 2; end <= tokens.length; end++) {
        const group = tokens.slice(start, end);
        if (!group.every((token) => token.length === 1)) break;
        if (BLOCKED.has(group.join(""))) return true;
      }
    }
    return false;
  }

  const api = Object.freeze({ normalize, isOffensive });
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  if (root) root.ImpactNicknameFilter = api;
})(typeof window !== "undefined" ? window : globalThis);
