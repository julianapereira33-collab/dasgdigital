import { useEffect, useRef, useState } from 'react';
import { BtnPrimary, BtnSecondary, Aviso } from './ui.jsx';

// Leitura de cor pela câmera (ou por uma foto) + sugestão das cores mais próximas de uma paleta.
// A sugestão é só um ponto de partida: quem cadastra escolhe manualmente a cor mais fiel à peça na mão.
// paleta: [{ id, nome, hex, familia? }]. onEscolher(cor, hexLido).

export function hexParaRgb(hex) {
  const h = (hex || '').replace('#', '');
  const v = h.length === 3 ? h.split('').map(c => c + c).join('') : h;
  return [0, 2, 4].map(i => parseInt(v.slice(i, i + 2), 16) || 0);
}
export const rgbParaHex = ([r, g, b]) => '#' + [r, g, b].map(x => Math.round(x).toString(16).padStart(2, '0')).join('');

// sRGB -> CIE Lab (D65)
function rgbParaLab([r, g, b]) {
  const lin = (c) => { c /= 255; return c <= 0.04045 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4); };
  const [R, G, B] = [lin(r), lin(g), lin(b)];
  const X = (R * 0.4124 + G * 0.3576 + B * 0.1805) / 0.95047;
  const Y = (R * 0.2126 + G * 0.7152 + B * 0.0722);
  const Z = (R * 0.0193 + G * 0.1192 + B * 0.9505) / 1.08883;
  const f = (t) => t > 0.008856 ? Math.cbrt(t) : 7.787 * t + 16 / 116;
  return [116 * f(Y) - 16, 500 * (f(X) - f(Y)), 200 * (f(Y) - f(Z))];
}
export function distanciaCor(hexA, hexB) {
  const a = rgbParaLab(hexParaRgb(hexA)), b = rgbParaLab(hexParaRgb(hexB));
  return Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]); // ΔE76
}
export function maisProximas(hex, paleta, n = 3) {
  return paleta.filter(c => c.hex).map(c => ({ ...c, dist: distanciaCor(hex, c.hex) })).sort((x, y) => x.dist - y.dist).slice(0, n);
}

// Média do quadrado central (30% da imagem), ignorando pixels muito estourados ou escuros (reflexo/sombra)
function corMediaCentro(canvas) {
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  const w = canvas.width, h = canvas.height, lado = Math.floor(Math.min(w, h) * 0.3);
  const { data } = ctx.getImageData(Math.floor((w - lado) / 2), Math.floor((h - lado) / 2), lado, lado);
  let r = 0, g = 0, b = 0, k = 0;
  for (let i = 0; i < data.length; i += 16) {
    const lum = 0.299 * data[i] + 0.587 * data[i + 1] + 0.114 * data[i + 2];
    if (lum > 250 || lum < 4) continue;
    r += data[i]; g += data[i + 1]; b += data[i + 2]; k++;
  }
  if (!k) return null;
  return rgbParaHex([r / k, g / k, b / k]);
}

export default function LeitorCor({ paleta = [], valor, onEscolher }) {
  const video = useRef(null);
  const canvas = useRef(null);
  const [stream, setStream] = useState(null);
  const [lido, setLido] = useState('');
  const [erro, setErro] = useState('');
  const [busca, setBusca] = useState('');
  const sugestoes = lido ? maisProximas(lido, paleta, 3) : [];

  useEffect(() => () => stream?.getTracks().forEach(t => t.stop()), [stream]);

  async function abrirCamera() {
    setErro('');
    try {
      const s = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment' }, audio: false });
      setStream(s);
      setTimeout(() => { if (video.current) { video.current.srcObject = s; video.current.play(); } }, 0);
    } catch (e) { setErro('Não consegui abrir a câmera (' + e.message + '). Use "Escolher foto".'); }
  }
  function fechar() { stream?.getTracks().forEach(t => t.stop()); setStream(null); }
  function capturar() {
    const v = video.current, c = canvas.current; if (!v || !c) return;
    c.width = v.videoWidth; c.height = v.videoHeight; c.getContext('2d').drawImage(v, 0, 0);
    const hex = corMediaCentro(c); if (hex) setLido(hex); else setErro('Imagem muito escura ou estourada. Tente com luz natural.');
  }
  function lerArquivo(file) {
    const img = new Image();
    img.onload = () => { const c = canvas.current; c.width = img.width; c.height = img.height; c.getContext('2d').drawImage(img, 0, 0); const hex = corMediaCentro(c); if (hex) setLido(hex); URL.revokeObjectURL(img.src); };
    img.src = URL.createObjectURL(file);
  }

  const lista = paleta.filter(c => !busca || (c.nome || '').toLowerCase().includes(busca.toLowerCase()) || (c.familia || '').toLowerCase().includes(busca.toLowerCase()));
  const Amostra = ({ c, destaque }) => (
    <button type="button" onClick={() => onEscolher?.(c, lido || null)} title={`${c.nome} ${c.hex}`}
      style={{ display: 'flex', alignItems: 'center', gap: 6, padding: 4, border: (valor && valor === c.id) ? '2px solid #c4a45a' : '1px solid #e5e7eb', borderRadius: 6, background: destaque ? '#fffdf7' : '#fff', cursor: 'pointer', fontSize: 12, textAlign: 'left' }}>
      <span style={{ width: 22, height: 22, borderRadius: 4, background: c.hex, border: '1px solid #0002', flexShrink: 0 }} />
      <span>{c.nome}{c.dist != null ? <span style={{ color: '#9ca3af' }}> · {c.dist < 5 ? 'muito próxima' : c.dist < 12 ? 'próxima' : 'aproximada'}</span> : null}</span>
    </button>);

  return (
    <div style={{ border: '1px solid #e5e7eb', borderRadius: 8, padding: 12, marginBottom: 14 }}>
      <div style={{ fontSize: 11, fontWeight: 600, color: '#6b7280', textTransform: 'uppercase', marginBottom: 8 }}>Cor da peça</div>
      {erro && <Aviso tipo="atencao">{erro}</Aviso>}
      <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginBottom: 8 }}>
        {!stream ? <BtnSecondary small onClick={abrirCamera}>📷 Ler pela câmera</BtnSecondary> : <><BtnPrimary small onClick={capturar}>Ler cor agora</BtnPrimary><BtnSecondary small onClick={fechar}>Fechar câmera</BtnSecondary></>}
        <label style={{ fontSize: 13, display: 'inline-flex', alignItems: 'center', gap: 6, cursor: 'pointer', border: '1px solid #d1d5db', borderRadius: 6, padding: '5px 12px' }}>
          🖼 Escolher foto<input type="file" accept="image/*" capture="environment" style={{ display: 'none' }} onChange={e => e.target.files?.[0] && lerArquivo(e.target.files[0])} />
        </label>
      </div>
      {stream && (
        <div style={{ position: 'relative', maxWidth: 320, marginBottom: 8 }}>
          <video ref={video} playsInline muted style={{ width: '100%', borderRadius: 6 }} />
          <div style={{ position: 'absolute', left: '35%', top: '35%', width: '30%', height: '30%', border: '2px dashed #fff', boxShadow: '0 0 0 9999px #0003', pointerEvents: 'none' }} />
          <div style={{ fontSize: 11, color: '#6b7280' }}>Encoste o tecido no quadrado, com luz natural e sem flash.</div>
        </div>)}
      <canvas ref={canvas} style={{ display: 'none' }} />
      {lido && (
        <div style={{ marginBottom: 8 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 13, marginBottom: 6 }}>
            <span style={{ width: 28, height: 28, borderRadius: 4, background: lido, border: '1px solid #0002' }} /> Cor lida <code>{lido}</code>. Sugestões da paleta (escolha a mais fiel):
          </div>
          <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>{sugestoes.map(c => <Amostra key={c.id || c.hex} c={c} destaque />)}</div>
          {paleta.length === 0 && <div style={{ fontSize: 12, color: '#9ca3af' }}>Paleta ainda não carregada.</div>}
        </div>)}
      <details>
        <summary style={{ fontSize: 13, cursor: 'pointer', color: '#6b7280' }}>Ver paleta completa ({paleta.length})</summary>
        <input value={busca} onChange={e => setBusca(e.target.value)} placeholder="Buscar cor ou família..." style={{ width: '100%', margin: '8px 0', padding: '6px 8px', border: '1px solid #d1d5db', borderRadius: 6, boxSizing: 'border-box' }} />
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(140px, 1fr))', gap: 6, maxHeight: 240, overflowY: 'auto' }}>{lista.map(c => <Amostra key={c.id || c.hex} c={c} />)}</div>
      </details>
    </div>
  );
}
