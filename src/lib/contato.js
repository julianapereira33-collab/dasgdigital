// Ajudantes do cadastro de cliente: Instagram e telefone.

// Aceita "@usuario", "usuario", "instagram.com/usuario", "https://www.instagram.com/usuario/?hl=pt"
// e devolve só o usuário (sem @). Devolve '' se não der para reconhecer um usuário válido.
export function usuarioInstagram(valor) {
  let v = String(valor || '').trim();
  if (!v) return '';
  const m = v.match(/instagram\.com\/([^/?#\s]+)/i);
  if (m) v = m[1];
  v = v.replace(/^@+/, '').replace(/[/?#].*$/, '').trim();
  if (['p', 'reel', 'reels', 'stories', 'explore'].includes(v.toLowerCase())) return '';
  return /^[A-Za-z0-9._]{1,30}$/.test(v) ? v.toLowerCase() : '';
}

// Formato guardado no banco: "@usuario". Se não reconhecer, mantém o texto digitado (não perde dado).
export function normalizarInstagram(valor) {
  const u = usuarioInstagram(valor);
  if (u) return '@' + u;
  return String(valor || '').trim();
}

export function linkInstagram(valor) {
  const u = usuarioInstagram(valor);
  return u ? `https://www.instagram.com/${u}/` : '';
}

export function digitos(valor) { return String(valor || '').replace(/\D/g, ''); }

// Telefone BR: 10 ou 11 dígitos, com ou sem 55 na frente. Vazio é aceito (campo opcional).
export function telefoneValido(valor) {
  const d = digitos(valor);
  if (!d) return true;
  const semPais = (d.length === 12 || d.length === 13) && d.startsWith('55') ? d.slice(2) : d;
  return semPais.length === 10 || semPais.length === 11;
}

// Compara pelos 8 últimos dígitos (ignora 55, DDD com/sem zero e o 9 extra só quando bate o final).
export function mesmoTelefone(a, b) {
  const x = digitos(a), y = digitos(b);
  if (x.length < 8 || y.length < 8) return false;
  return x.slice(-8) === y.slice(-8);
}
