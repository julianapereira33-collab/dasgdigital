// Departamentos cadastrados no CRM entram nas listas fixas (Central de Tarefas e Agenda) sem recompilar.
// Os setores "de fábrica" (que já existem no código) ficam sempre; os criados pela Juliana aparecem
// enquanto estiverem cadastrados e ativos, e somem das listas quando excluídos ou desativados.
const baseDe = new WeakMap();

export function aplicarDepartamentos(rows, listas) {
  const ativos = (rows || []).filter(r => r.ativo !== false);
  listas.forEach(l => {
    if (!baseDe.has(l)) baseDe.set(l, new Set(Object.keys(l)));
    const base = baseDe.get(l);
    Object.keys(l).forEach(k => { if (!base.has(k) && !ativos.some(r => r.chave === k)) delete l[k]; });
    ativos.forEach(r => {
      const atual = l[r.chave] || {};
      l[r.chave] = { ...atual, label: r.nome, curto: r.curto || r.nome, cor: r.cor || atual.cor || '#6b7280' };
    });
  });
}
