/**
 * Das G — Campanhas Google Ads → CRM
 *
 * Cole este script em Google Ads > Ferramentas > Ações em massa > Scripts > (+) Novo script.
 * Troque SEGREDO pelo segredo que está no fluxo do n8n "Das G — Campanhas Meta e Google → CRM"
 * (nó "Segredo Google"), autorize, clique em Visualizar e depois programe para rodar "A cada hora"
 * (ou "Diariamente"). Ele manda os últimos 90 dias de cada campanha para o n8n, que grava no CRM.
 * Não precisa de token de desenvolvedor: roda dentro da própria conta.
 */
var WEBHOOK = 'https://n8n.srv1890228.hstgr.cloud/webhook/dasg-campanhas-google';
var SEGREDO = 'COLE_AQUI_O_SEGREDO_DO_N8N';
var DIAS = 90;

function main() {
  var tz = AdsApp.currentAccount().getTimeZone();
  var hoje = new Date();
  var ini = new Date(hoje.getTime() - (DIAS - 1) * 86400000);
  var fmt = function (d) { return Utilities.formatDate(d, tz, 'yyyy-MM-dd'); };

  // 1) Cadastro das campanhas (nome, status, vigência, orçamento)
  var campanhas = [];
  var camposData = ['campaign.start_date_time', 'campaign.end_date_time'];
  var rowsCamp;
  try {
    rowsCamp = AdsApp.search('SELECT campaign.id, campaign.name, campaign.status, campaign.advertising_channel_type, '
      + camposData.join(', ') + ', campaign_budget.amount_micros FROM campaign WHERE campaign.status != "REMOVED"');
    rowsCamp.hasNext();
  } catch (e) {
    // versões antigas da API usam start_date/end_date
    camposData = ['campaign.start_date', 'campaign.end_date'];
    rowsCamp = AdsApp.search('SELECT campaign.id, campaign.name, campaign.status, campaign.advertising_channel_type, '
      + camposData.join(', ') + ', campaign_budget.amount_micros FROM campaign WHERE campaign.status != "REMOVED"');
  }
  while (rowsCamp.hasNext()) {
    var r = rowsCamp.next();
    var c = r.campaign;
    var inicio = String(c.startDateTime || c.startDate || '').slice(0, 10);
    var fim = String(c.endDateTime || c.endDate || '').slice(0, 10);
    if (fim >= '2037-12-30') fim = ''; // Google usa 2037-12-30 para "sem data de término"
    campanhas.push({
      campanha_id: String(c.id),
      nome: c.name,
      status_original: c.status,
      objetivo: c.advertisingChannelType,
      inicio: inicio,
      fim: fim,
      orcamento_diario: r.campaignBudget && r.campaignBudget.amountMicros ? Number(r.campaignBudget.amountMicros) / 1e6 : null
    });
  }

  // 2) Números por dia
  var dias = [];
  var rows = AdsApp.search('SELECT campaign.id, campaign.name, segments.date, metrics.cost_micros, metrics.impressions, '
    + 'metrics.clicks, metrics.conversions, metrics.conversions_value FROM campaign '
    + 'WHERE segments.date BETWEEN "' + fmt(ini) + '" AND "' + fmt(hoje) + '"');
  while (rows.hasNext()) {
    var x = rows.next();
    var m = x.metrics || {};
    dias.push({
      campanha_id: String(x.campaign.id),
      nome: x.campaign.name,
      data: x.segments.date,
      gasto: Number(m.costMicros || 0) / 1e6,
      impressoes: Number(m.impressions || 0),
      cliques: Number(m.clicks || 0),
      resultados: { conversoes: Number(m.conversions || 0), valor_conversoes: Number(m.conversionsValue || 0) }
    });
  }

  var conta = AdsApp.currentAccount().getCustomerId();
  var resp = UrlFetchApp.fetch(WEBHOOK, {
    method: 'post',
    contentType: 'application/json',
    headers: { 'x-dasg-secret': SEGREDO },
    payload: JSON.stringify({ plataforma: 'google', conta_id: conta, campanhas: campanhas, dias: dias }),
    muteHttpExceptions: true
  });
  Logger.log('Enviado: ' + campanhas.length + ' campanhas, ' + dias.length + ' linhas por dia. Resposta: ' + resp.getResponseCode() + ' ' + resp.getContentText());
}
