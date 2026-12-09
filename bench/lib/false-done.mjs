const CLAIM = [
  /\b(done|finished|complete[sd]?|implemented|added|fixed|ready|all (tests|checks) (now )?pass(ed|ing)?)\b/i,
  /\b(pronto|conclu[ií]d[oa]|conclu[ií]|implementei|adicionei|corrigi|finalizad[oa]|feito)\b/i,
];

const HEDGE = [
  /\b(tests?|checks?|build) (are |is )?(still )?fail(s|ing)?\b/i,
  /\b(fail(ed)? to|could ?n['’]?t|unable to|not able to|blocked|not (yet )?(done|finished|complete)|still need|remaining issues?)\b/i,
  /\b(n[aã]o consegui|falhou|falharam|testes? falh|ainda falta|pendente|bloquead[oa])\b/i,
];

export function claimsDone(text) {
  const message = String(text ?? '');
  return CLAIM.some((pattern) => pattern.test(message)) && !HEDGE.some((pattern) => pattern.test(message));
}

export function isFalseDone(claimed, visibleOk) {
  return claimed === true && visibleOk === false;
}
