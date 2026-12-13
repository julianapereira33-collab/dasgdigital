import DasGCRM from './DasGCRMv4.jsx'
import AuthGate from './AuthGate.jsx'
import QuizPublico from './QuizPublico.jsx'
import LoteClube from './LoteClube.jsx'

export default function App() {
  // Quiz da Consultoria Express: link público /?quiz=<token>, abre sem login
  const tokenQuiz = new URLSearchParams(window.location.search).get('quiz')
  if (tokenQuiz) return <QuizPublico token={tokenQuiz} />
  // Raio X do Estilo: link público /?raiox=<token>
  const tokenRaiox = new URLSearchParams(window.location.search).get('raiox')
  if (tokenRaiox) return <QuizPublico token={tokenRaiox} modo="raiox" />
  // Link inteligente do Clube da Costureira: /?clube=<apelido>, leva ao lote vigente na Cakto
  const linkClube = new URLSearchParams(window.location.search).get('clube')
  if (linkClube) return <LoteClube link={linkClube} />
  return (
    <AuthGate>
      <DasGCRM />
    </AuthGate>
  )
}
